import "server-only";
import { connection } from "next/server";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { encolar } from "./cola";
import { filas } from "./facturacion";
import { fmtDiaISO, fmtFecha, fmtFechaHora, fmtFechaHoraDocumento, horaHHMM, hoyISO, sumarDias } from "./fechas";
import { huellaAplicacion } from "./huellas";
import { enVistas, fmtCantidad, tipoDe, totales, type Contenido } from "./mapa-facial";
import { modo } from "./modos";
import type { Documento } from "./pdf";
import { whatsappListo } from "./puente";
import { ROSTRO_PDF } from "./rostro-pdf";
import { normalizarCelular } from "./telefono";

const { aplicacionesFaciales: a, aplicacionAnulaciones: x, retoques: r, productos, movimientosInventario: m, pacientes } = schema;

export async function getAplicaciones(pacienteId: number) {
  await connection();
  const lista = await db
    .select({ a, anulacion: x, retoque: r })
    .from(a)
    .leftJoin(x, eq(x.aplicacionId, a.id))
    .leftJoin(r, eq(r.aplicacionId, a.id))
    .where(eq(a.pacienteId, pacienteId))
    .orderBy(desc(a.fecha), desc(a.id));
  return lista.map((f) => ({ ...f, contenido: JSON.parse(f.a.contenido) as Contenido, integra: huellaAplicacion(f.a) === f.a.huella }));
}
export type Aplicacion = Awaited<ReturnType<typeof getAplicaciones>>[number];

/** Insumos del inventario con los lotes que quedan en la sede, para no escribirlos a mano. */
export async function insumosConLotes(sedeId: number) {
  await connection();
  const [lista, lotes] = await Promise.all([
    db.select({ id: productos.id, nombre: productos.nombre }).from(productos).where(and(eq(productos.tipo, "insumo"), eq(productos.activo, true))).orderBy(asc(productos.nombre)),
    db
      .select({ productoId: m.productoId, lote: sql<string>`${m.lote}`, venceEn: sql<string | null>`max(${m.venceEn})::text` })
      .from(m)
      .where(and(eq(m.sedeId, sedeId), sql`${m.lote} is not null`))
      .groupBy(m.productoId, m.lote)
      .having(sql`sum(${m.cantidad}) > 0`),
  ]);
  return lista.map((p) => ({ nombre: p.nombre, lotes: lotes.filter((l) => l.productoId === p.id).map((l) => ({ lote: l.lote, venceEn: l.venceEn })) }));
}
export type Insumo = Awaited<ReturnType<typeof insumosConLotes>>[number];

/* ───────────── Retoques ───────────── */

export const DIAS_AVISO_RETOQUE = 7;

/** Un retoque sigue abierto mientras el paciente no tenga cita futura ni otra aplicación cerca de esa fecha. */
const abierto = sql`not exists (select 1 from turnos t where t.paciente_id = r.paciente_id and t.inicio > now() and t.estado not in ('cancelado', 'reprogramado', 'ausente'))
  and not exists (select 1 from aplicaciones_faciales o where o.paciente_id = r.paciente_id and o.id > r.aplicacion_id and o.fecha > r.fecha::timestamptz - interval '30 days'
    and not exists (select 1 from aplicacion_anulaciones n where n.aplicacion_id = o.id))`;

/** Para llamar o escribir: desde dos semanas antes hasta dos meses después. Sin detalles clínicos. */
export async function retoquesPorAgendar() {
  await connection();
  const hoy = hoyISO();
  return filas<{ id: number; paciente_id: number; paciente: string; telefono: string | null; fecha: string; avisado: boolean }>(
    await db.execute(sql`
      select r.id, r.paciente_id, p.nombres || ' ' || p.apellidos as paciente, coalesce(p.telefono_whatsapp, p.telefono) as telefono, r.fecha::text as fecha, r.estado = 'avisado' and not r.simulado as avisado
      from retoques r join pacientes p on p.id = r.paciente_id
      where r.estado <> 'cancelado' and r.fecha between ${sumarDias(hoy, -60)}::date and ${sumarDias(hoy, 14)}::date and ${abierto}
      order by r.fecha limit 40`),
  );
}

/**
 * Avisa por WhatsApp una semana antes, de 8 a. m. a 6 p. m., sólo a quien aceptó recordatorios por WhatsApp y aún no tiene cita.
 * El mensaje no nombra el tratamiento: el celular lo puede ver otra persona.
 */
export async function avisarRetoques(limite = 20) {
  const hora = Number(horaHHMM(new Date()).slice(0, 2));
  if (hora < 8 || hora >= 18 || modo("whatsapp") === "sin_configurar" || !(await whatsappListo())) return 0;
  const hoy = hoyISO();
  const lista = filas<{ id: number; fecha: string; paciente_id: number; nombre: string; telefono: string | null; profesional: string }>(
    await db.execute(sql`
      select r.id, r.fecha::text as fecha, r.paciente_id, p.nombres as nombre, coalesce(p.telefono_whatsapp, p.telefono) as telefono, ap.autor_nombre as profesional
      from retoques r join pacientes p on p.id = r.paciente_id join aplicaciones_faciales ap on ap.id = r.aplicacion_id
      where r.estado = 'pendiente' and p.canal_recordatorio = 'whatsapp' and r.fecha between ${sumarDias(hoy, -7)}::date and ${sumarDias(hoy, DIAS_AVISO_RETOQUE)}::date and ${abierto}
      order by r.fecha limit ${limite}`),
  );
  let avisados = 0;
  for (const f of lista) {
    const telefono = normalizarCelular(f.telefono);
    if (!telefono) continue;
    const texto = `Hola ${f.nombre.split(" ")[0]}, se acerca la fecha de tu control con ${f.profesional}, hacia el ${fmtDiaISO(f.fecha)}. ¿Te apartamos un espacio? Responde *agendar* y lo hacemos por aquí.`;
    await encolar(`retoque-${f.id}-${f.fecha}`, { tipo: "wa_texto", telefono, pacienteId: f.paciente_id, texto, modulo: "recordatorios" });
    await db.update(r).set({ estado: "avisado", avisadoEn: new Date(), simulado: modo("whatsapp") === "sandbox" }).where(and(eq(r.id, f.id), eq(r.estado, "pendiente")));
    avisados++;
  }
  return avisados;
}

/** Con quién se puede avisar solo. */
export async function recibeWhatsapp(pacienteId: number) {
  const [p] = await db.select({ canal: pacientes.canalRecordatorio, tel: sql<string | null>`coalesce(${pacientes.telefonoWhatsapp}, ${pacientes.telefono})` }).from(pacientes).where(eq(pacientes.id, pacienteId));
  return p?.canal === "whatsapp" && !!normalizarCelular(p.tel);
}

/* ───────────── PDF ───────────── */

export async function agregarAplicacionesPdf(d: Documento, lista: Aplicacion[]) {
  if (!lista.length) return;
  d.salto().seccion("Aplicaciones faciales");
  for (const f of lista.toReversed()) {
    const t = totales(f.contenido);
    d.escribir(`Aplicación n.º ${f.a.id}, ${fmtFechaHoraDocumento(f.a.fecha)}`, { tam: 11, fuerte: true });
    if (f.anulacion) d.aviso(`ANULADA el ${fmtFechaHora(f.anulacion.fecha)} por ${f.anulacion.autor}. Motivo: ${f.anulacion.motivo}`);
    if (!f.integra) d.aviso("ATENCIÓN: el contenido no coincide con su huella de firma.");
    await d.rostros(
      enVistas(f.contenido.puntos).map((v) => ({
        rotulo: v.l,
        jpeg: ROSTRO_PDF[v.k],
        puntos: v.puntos.map(({ q, u, v: y }) => ({ u, v: y, color: t[q.p].color, texto: q.c.toLocaleString("es-CO") })),
      })),
    );
    d.tabla(
      ["Producto", "Lote y vencimiento", "Zona", "Puntos", "Cantidad"],
      t.flatMap((g) => g.zonas.map((z) => [`${tipoDe(g.producto.tipo).l}: ${g.producto.nombre}`, `${g.producto.lote}${g.producto.venceEn ? `, vence ${fmtFecha(new Date(`${g.producto.venceEn}T12:00:00Z`))}` : ""}`, z.zona, z.puntos, fmtCantidad(z.total, g.producto.tipo)])),
      [3, 2.6, 2.4, 0.9, 1.2],
      [3, 4],
    );
    d.escribir(`Total: ${t.map((g) => `${g.producto.nombre} ${fmtCantidad(g.total, g.producto.tipo)}`).join(", ")}`, { tam: 10, fuerte: true });
    d.dato("Nota", f.contenido.nota);
    await d.firma({ nombre: f.a.autorNombre, detalle: `Registro médico ${f.a.autorRegistro}`, fecha: `Firmada electrónicamente el ${fmtFechaHoraDocumento(f.a.fecha)}` });
    d.separador();
  }
}
