import "server-only";
import { connection } from "next/server";
import { sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { horaDeEscribir, MENSAJES, type Automatico } from "./automatizaciones-reglas";
import { encolar } from "./cola";
import { leerConfig } from "./configuracion";
import { quiereMensajes } from "./despues-cita";
import { filas } from "./facturacion";
import { hoyISO, sumarDias } from "./fechas";
import { modo } from "./modos";
import { whatsappListo } from "./puente";
import { normalizarCelular } from "./telefono";

type Candidato = { ref: string; paciente_id: number; nombre: string; telefono: string | null; fecha: string | null };

const sinCita = sql`not exists (select 1 from turnos f where f.paciente_id = p.id and f.inicio > now() and f.estado not in ('cancelado', 'reprogramado', 'ausente'))`;

/** A quién le corresponde cada mensaje hoy. */
const ORIGEN: Record<Automatico, (hoy: string) => { de: SQL; ref: SQL; fecha?: SQL; si: SQL }> = {
  // No vino: se le ofrece otra fecha al día siguiente, no en caliente.
  inasistencias: (hoy) => ({
    de: sql`turnos t join pacientes p on p.id = t.paciente_id`,
    ref: sql`t.id::text`,
    si: sql`t.estado = 'ausente' and (t.inicio at time zone 'America/Bogota')::date between ${sumarDias(hoy, -4)}::date and ${sumarDias(hoy, -1)}::date and ${sinCita}`,
  }),
  paquetes: (hoy) => ({
    de: sql`packs_vendidos v join pacientes p on p.id = v.paciente_id`,
    ref: sql`v.id::text`,
    fecha: sql`v.vence_en::text`,
    si: sql`not v.anulado and v.vence_en between ${hoy}::date and ${sumarDias(hoy, 20)}::date and ${sinCita}
      and v.sesiones > (select count(*) from turnos t where t.pack_vendido_id = v.id and t.estado in ('atendido', 'ausente'))`,
  }),
  presupuestos: (hoy) => ({
    de: sql`presupuestos b join pacientes p on p.id = b.paciente_id`,
    ref: sql`b.id::text`,
    si: sql`b.estado = 'enviado' and (b.creado_en at time zone 'America/Bogota')::date between ${sumarDias(hoy, -30)}::date and ${sumarDias(hoy, -4)}::date and (b.vence_en is null or b.vence_en >= ${hoy}::date)`,
  }),
  // Una vez al mes, y sólo presupuestos aceptados hace más de 30 días a los que nadie abonó en ese tiempo.
  saldos: (hoy) => ({
    de: sql`presupuestos b join pacientes p on p.id = b.paciente_id`,
    ref: sql`b.id::text || '-' || ${hoy.slice(0, 7)}`,
    si: sql`b.estado = 'aceptado' and b.aceptado_en < now() - interval '30 days'
      and not exists (select 1 from presupuesto_abonos a join pagos g on g.id = a.pago_id where a.presupuesto_id = b.id and g.estado = 'pagado' and g.fecha > now() - interval '30 days')
      and coalesce((select sum(i.cantidad * i.precio_unitario) from presupuesto_items i where i.presupuesto_id = b.id), 0) - b.descuento
        - coalesce((select sum(g.monto) from presupuesto_abonos a join pagos g on g.id = a.pago_id where a.presupuesto_id = b.id and g.estado = 'pagado'), 0) > 0`,
  }),
  cumpleanos: (hoy) => {
    const bisiesto = new Date(Date.UTC(Number(hoy.slice(0, 4)), 1, 29)).getUTCMonth() === 1;
    const dias = hoy.endsWith("-02-28") && !bisiesto ? ["02-28", "02-29"] : [hoy.slice(5)];
    return { de: sql`pacientes p`, ref: sql`p.id::text || '-' || ${hoy.slice(0, 4)}`, si: sql`to_char(p.fecha_nacimiento, 'MM-DD') in (${sql.join(dias.map((d) => sql`${d}`), sql`, `)})` };
  },
};

/** Sólo quien autorizó WhatsApp y no pidió silencio; nadie recibe dos invitaciones en la misma semana. */
async function candidatos(tipo: Automatico, limite: number) {
  const o = ORIGEN[tipo](hoyISO());
  const descanso =
    tipo === "cumpleanos"
      ? sql``
      : sql`and not exists (select 1 from avisos_paciente a where a.paciente_id = p.id and a.tipo <> 'cumpleanos' and a.enviado_en > now() - interval '7 days')
            and not exists (select 1 from avisos_cita a where a.paciente_id = p.id and a.enviado_en > now() - interval '7 days')`;
  const lista = filas<Candidato>(
    await db.execute(sql`
      select distinct on (p.id) ${o.ref} as ref, p.id as paciente_id, p.nombres as nombre, coalesce(p.telefono_whatsapp, p.telefono) as telefono, ${o.fecha ?? sql`null::text`} as fecha
      from ${o.de}
      where ${o.si} and p.canal_recordatorio = 'whatsapp' and p.archivado_en is null and not p.es_prueba and ${quiereMensajes}
        and not exists (select 1 from avisos_paciente a where a.tipo = ${tipo} and a.referencia = ${o.ref}) ${descanso}
      order by p.id limit ${limite}`),
  );
  return lista.flatMap((c) => {
    const telefono = normalizarCelular(c.telefono);
    return telefono ? [{ ...c, telefono }] : [];
  });
}

/** Del más útil para el paciente al menos urgente: si a alguien le corresponden dos, sale el primero. */
export const AUTOMATICOS: Automatico[] = ["inasistencias", "paquetes", "presupuestos", "saldos", "cumpleanos"];

export async function enviarAutomaticos(limite = 20, ahora = new Date()) {
  const c = await leerConfig("automatizaciones");
  if (!AUTOMATICOS.some((t) => c[t]) || !horaDeEscribir(ahora) || modo("whatsapp") === "sin_configurar" || !(await whatsappListo())) return 0;
  let n = 0;
  for (const tipo of AUTOMATICOS) {
    if (!c[tipo] || n >= limite) continue;
    for (const x of await candidatos(tipo, limite - n)) {
      // Primero se anota: si dos corridas coinciden, sólo una lo envía.
      const [mio] = await db
        .insert(schema.avisosPaciente)
        .values({ pacienteId: x.paciente_id, tipo, referencia: x.ref, simulado: modo("whatsapp") === "sandbox" })
        .onConflictDoNothing()
        .returning({ id: schema.avisosPaciente.id });
      if (!mio) continue;
      await encolar(`auto-${tipo}-${x.ref}`, { tipo: "wa_texto", telefono: x.telefono, pacienteId: x.paciente_id, texto: MENSAJES[tipo](x.nombre, x.fecha ?? undefined), modulo: "recordatorios" });
      n++;
    }
  }
  return n;
}

/** Para el tablero: cuántos saldrían hoy y cuántos salieron en los últimos 30 días. */
export async function getAutomatizaciones() {
  await connection();
  const [porSalir, [hechos]] = await Promise.all([
    Promise.all(AUTOMATICOS.map(async (t) => [t, (await candidatos(t, 200)).length] as const)),
    db
      .execute(
        sql`select
          (select count(*)::int from recordatorios where estado = 'enviado' and not simulado and enviado_en > now() - interval '30 days') as recordatorios,
          (select count(*)::int from retoques where avisado_en > now() - interval '30 days' and not simulado) as retoques,
          (select count(*)::int from seguimientos where estado <> 'pendiente' and escrito_en > now() - interval '30 days') as seguimientos,
          (select count(*)::int from avisos_cita where tipo = 'volver' and not simulado and enviado_en > now() - interval '30 days') as volver,
          (select count(*)::int from avisos_cita where tipo = 'opinion' and not simulado and enviado_en > now() - interval '30 days') as opinion,
          (select count(*)::int from servicios where volver_dias is not null) as "serviciosVolver",
          ${sql.join(AUTOMATICOS.map((t) => sql`(select count(*)::int from avisos_paciente where tipo = ${t} and not simulado and enviado_en > now() - interval '30 days') as ${sql.raw(t)}`), sql`, `)}`,
      )
      .then((r) => filas<Record<Automatico | "recordatorios" | "retoques" | "seguimientos" | "volver" | "opinion" | "serviciosVolver", number>>(r)),
  ]);
  return { porSalir: Object.fromEntries(porSalir) as Record<Automatico, number>, hechos };
}
