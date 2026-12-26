import "server-only";
import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { filas } from "./facturacion";
import { paresAntesDespues } from "./zonas-foto";

export type CasoVitrina = { id: number; pacienteId: number; titulo: string; antesId: number; despuesId: number; antesFecha: string; despuesFecha: string; ejemplo: boolean };

/** Casos que hoy se pueden mostrar. Si el paciente revoca la autorización de difusión, el suyo sale solo. */
export async function getVitrina(pacienteId?: number): Promise<CasoVitrina[]> {
  await connection();
  const r = filas<CasoVitrina>(
    await db.execute(sql`
      select c.id, c.paciente_id as "pacienteId", c.titulo, c.antes_id as "antesId", c.despues_id as "despuesId", a.fecha as "antesFecha", d.fecha as "despuesFecha", p.es_prueba as "ejemplo"
      from casos_vitrina c
      join fotos_paciente a on a.id = c.antes_id
      join fotos_paciente d on d.id = c.despues_id
      join lateral (
        select f.id, f.decision from consentimientos_firmados f where f.paciente_id = c.paciente_id and f.tipo = 'difusion' order by f.fecha desc, f.id desc limit 1
      ) aut on aut.decision = 'acepta' and not exists (select 1 from consentimiento_revocatorias v where v.consentimiento_id = aut.id)
      join pacientes p on p.id = c.paciente_id
      where c.retirado_en is null ${pacienteId ? sql`and c.paciente_id = ${pacienteId}` : sql``}
      order by c.creado_en desc limit 200`),
  );
  // La ilustración de ejemplo se guarda en cuanto hay casos de pacientes.
  const reales = r.filter((x) => !x.ejemplo);
  return (reales.length ? reales : r).map((x) => ({ ...x, antesFecha: new Date(x.antesFecha).toISOString(), despuesFecha: new Date(x.despuesFecha).toISOString() }));
}

export type CandidatoVitrina = { pacienteId: number; paciente: string; zona: string; antes: { id: number; fecha: string }; despues: { id: number; fecha: string }; autorizado: boolean };

/** Antes y después de las galerías que aún no se han puesto en la vitrina. Los que ya se quitaron no se vuelven a ofrecer. */
export async function candidatosVitrina(): Promise<CandidatoVitrina[]> {
  await connection();
  type Fila = { id: number; pacienteId: number; paciente: string; tipo: string; zona: string | null; fecha: string; autorizado: boolean };
  const [fotos, usados] = await Promise.all([
    db.execute(sql`
      select f.id, f.paciente_id as "pacienteId", p.nombres || ' ' || p.apellidos as paciente, f.tipo, f.zona, f.fecha,
        coalesce((select c.decision = 'acepta' and not exists (select 1 from consentimiento_revocatorias v where v.consentimiento_id = c.id)
          from consentimientos_firmados c where c.paciente_id = p.id and c.tipo = 'difusion' order by c.fecha desc, c.id desc limit 1), false) as autorizado
      from fotos_paciente f join pacientes p on p.id = f.paciente_id
      where f.tipo in ('antes', 'despues') and p.archivado_en is null
        and p.id in (select paciente_id from fotos_paciente where tipo = 'despues' group by paciente_id order by max(fecha) desc limit 60)
      order by f.fecha desc, f.id desc`),
    db.execute(sql`select antes_id as a, despues_id as d from casos_vitrina`),
  ]);
  const ya = new Set(filas<{ a: number; d: number }>(usados).map((x) => `${x.a}-${x.d}`));
  const porPaciente = new Map<number, Fila[]>();
  for (const f of filas<Fila>(fotos)) porPaciente.set(f.pacienteId, [...(porPaciente.get(f.pacienteId) ?? []), f]);
  const corta = (f: Fila) => ({ id: f.id, fecha: new Date(f.fecha).toISOString() });
  return [...porPaciente.values()]
    .flatMap((l) => paresAntesDespues(l).flatMap(({ zona, antes, despues }) => (antes && despues && !ya.has(`${antes.id}-${despues.id}`) ? [{ pacienteId: antes.pacienteId, paciente: antes.paciente, zona, antes: corta(antes), despues: corta(despues), autorizado: antes.autorizado }] : [])))
    .sort((a, b) => Number(b.autorizado) - Number(a.autorizado))
    .slice(0, 24);
}
