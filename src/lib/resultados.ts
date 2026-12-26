import "server-only";
import { connection } from "next/server";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { filas } from "./facturacion";
import { fmtFecha, fmtFechaHora, rangoDia } from "./fechas";
import { agregarFotosPdf } from "./fotos";
import { Documento } from "./pdf";
import { finDeMes, nombreMes } from "./tablero";
import { paresAntesDespues, tiempoEntre } from "./zonas-foto";

type Foto = { id: number; pacienteId: number; paciente: string; documento: string; tipo: string; zona: string | null; fecha: Date };
export type Resultado = { pacienteId: number; paciente: string; documento: string; pares: { zona: string; antes: Foto; despues: Foto; tiempo: string }[] };

/** Fotos por paciente, de la más nueva a la más vieja. Sin las de archivados ni las de quien revocó el permiso de fotos. */
async function fotosPorPaciente(filtro: SQL, profesionalId: number | null) {
  await connection();
  const fotos = filas<Omit<Foto, "fecha"> & { fecha: string }>(
    await db.execute(sql`
      select f.id, f.tipo, f.zona, f.fecha, p.id as "pacienteId", p.nombres || ' ' || p.apellidos as paciente, p.documento
      from fotos_paciente f join pacientes p on p.id = f.paciente_id
      join lateral (select c.id, c.decision from consentimientos_firmados c where c.paciente_id = p.id and c.tipo = 'imagenes' order by c.fecha desc, c.id desc limit 1) aut
        on aut.decision = 'acepta' and not exists (select 1 from consentimiento_revocatorias v where v.consentimiento_id = aut.id)
      where f.tipo in ('antes', 'despues') and p.archivado_en is null and ${filtro}
        ${profesionalId ? sql`and exists (select 1 from turnos t where t.paciente_id = p.id and t.profesional_id = ${profesionalId})` : sql``}
      order by p.nombres, p.apellidos, p.id, f.fecha desc, f.id desc`),
  ).map((f): Foto => ({ ...f, fecha: new Date(f.fecha) }));

  const porPaciente = new Map<number, Foto[]>();
  for (const f of fotos) porPaciente.set(f.pacienteId, [...(porPaciente.get(f.pacienteId) ?? []), f]);
  return [...porPaciente.values()];
}

const par = (x: { zona: string; antes: Foto | null; despues: Foto | null }) => (x.antes && x.despues && x.antes.fecha <= x.despues.fecha ? [{ zona: x.zona, antes: x.antes, despues: x.despues, tiempo: tiempoEntre(x.antes.fecha, x.despues.fecha) }] : []);

/**
 * El antes y después de cada paciente con una foto de «después» tomada en el mes.
 * `profesionalId`: sólo los pacientes que ha atendido.
 */
export async function getResultados(mes: string, profesionalId: number | null) {
  const desde = rangoDia(`${mes}-01`).inicio;
  const hasta = rangoDia(finDeMes(mes)).fin;
  const pacientes = await fotosPorPaciente(
    sql`f.fecha < ${hasta.toISOString()} and exists (select 1 from fotos_paciente n where n.paciente_id = p.id and n.tipo = 'despues' and n.fecha >= ${desde.toISOString()} and n.fecha < ${hasta.toISOString()})`,
    profesionalId,
  );
  const lista: Resultado[] = [];
  let sinAntes = 0;
  for (const suyas of pacientes) {
    const delMes = paresAntesDespues(suyas).filter((x) => x.despues && x.despues.fecha >= desde);
    const pares = delMes.flatMap(par);
    sinAntes += delMes.length - pares.length;
    if (pares.length) lista.push({ pacienteId: suyas[0].pacienteId, paciente: suyas[0].paciente, documento: suyas[0].documento, pares });
  }
  return { lista, comparaciones: lista.reduce((n, x) => n + x.pares.length, 0), sinAntes };
}

/** El antes y después de todos los pacientes, primero el control más reciente. */
export async function getGaleria(profesionalId: number | null) {
  const pacientes = await fotosPorPaciente(sql`exists (select 1 from fotos_paciente n where n.paciente_id = p.id and n.tipo = 'despues')`, profesionalId);
  return pacientes
    .flatMap((suyas) => paresAntesDespues(suyas).flatMap(par))
    .sort((a, b) => b.despues.fecha.getTime() - a.despues.fecha.getTime() || b.despues.id - a.despues.id);
}

/** Pacientes por archivo: cada par pesa cerca de medio mega. */
export const POR_PARTE = 20;

export async function pdfResultados(o: { mes: string; lista: Resultado[]; nombres: boolean; parte: number; partes: number; generadoPor: string; clinica: string }) {
  const d = await Documento.crear({
    titulo: `Resultados de ${nombreMes(o.mes)}${o.partes > 1 ? `, parte ${o.parte} de ${o.partes}` : ""}`,
    subtitulo: `Antes y después de los pacientes con control en el mes. Generado el ${fmtFechaHora(new Date())} por ${o.generadoPor}`,
    encabezado: [o.clinica],
    logo: true,
  });
  const numero = (i: number) => (o.parte - 1) * POR_PARTE + i + 1;
  const quien = (r: Resultado, i: number) => (o.nombres ? r.paciente : `Paciente ${numero(i)}`);
  d.tabla(["Paciente", "Zona", "Antes", "Después", "Tiempo"], o.lista.flatMap((r, i) => r.pares.map((p) => [quien(r, i), p.zona, fmtFecha(p.antes.fecha), fmtFecha(p.despues.fecha), p.tiempo])), [3, 2, 1.5, 1.5, 1.4]);
  for (const [i, r] of o.lista.entries()) {
    d.junto(310).seccion(quien(r, i));
    if (o.nombres) d.nota(`Historia clínica n.º ${r.documento}`);
    await agregarFotosPdf(d, r.pares.map((p) => ({ ...p, zona: `${p.zona}. ${p.tiempo === "El mismo día" ? "El mismo día" : `${p.tiempo} después`}` })));
  }
  return d.terminar(o.nombres ? "Confidencial: contiene fotos y datos de pacientes. No lo publiques ni lo reenvíes." : "Sin nombres, pero el rostro identifica. Para publicar una foto se necesita la autorización de ese paciente.");
}
