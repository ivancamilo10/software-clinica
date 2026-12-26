import "server-only";
import { randomBytes } from "node:crypto";
import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { encolar } from "./cola";
import { leerConfig } from "./configuracion";
import { mensajeOpinion, mensajeVolver } from "./despues-cita-reglas";
import { filas } from "./facturacion";
import { horaHHMM, hoyISO, sumarDias } from "./fechas";
import { modo } from "./modos";
import { whatsappListo } from "./puente";
import { urlBase } from "./recordatorios";
import { normalizarCelular } from "./telefono";

const { avisosCita, encuestas } = schema;

/** Pidió que no le escriban (se marca en «Por recuperar»). */
const quiereMensajes = sql`not coalesce((select c.tipo = 'no_escribir' from contactos_recuperacion c where c.paciente_id = p.id and c.tipo <> 'escrito' order by c.fecha desc, c.id desc limit 1), false)`;

export type PorVolver = { turnoId: number; pacienteId: number; paciente: string; telefono: string | null; canal: string | null; autoriza: boolean; servicio: string; fecha: string; avisado: boolean };

/**
 * A quién le toca volver, según los días de cada servicio. Sale quien no tiene otra cita, no ha repetido ese servicio
 * y no tiene ya una fecha de retoque puesta en el mapa facial (ese aviso va aparte).
 */
export async function getPorVolver(antes = 60, despues = 14): Promise<PorVolver[]> {
  await connection();
  const hoy = hoyISO();
  return filas<PorVolver>(
    await db.execute(sql`
      select * from (
        select distinct on (p.id) t.id as "turnoId", p.id as "pacienteId", p.nombres || ' ' || p.apellidos as paciente, coalesce(p.telefono_whatsapp, p.telefono) as telefono, p.canal_recordatorio::text as canal, p.canal_recordatorio is not null as autoriza, s.nombre as servicio,
          ((t.inicio at time zone 'America/Bogota')::date + s.volver_dias)::text as fecha,
          exists (select 1 from avisos_cita a where a.turno_id = t.id and a.tipo = 'volver' and not a.simulado) as avisado
        from turnos t join pacientes p on p.id = t.paciente_id join servicios s on s.id = t.servicio_id
        where t.estado = 'atendido' and s.volver_dias is not null and p.archivado_en is null and not p.es_prueba and ${quiereMensajes}
          and (t.inicio at time zone 'America/Bogota')::date + s.volver_dias between ${sumarDias(hoy, -antes)}::date and ${sumarDias(hoy, despues)}::date
          and not exists (select 1 from turnos f where f.paciente_id = p.id and f.inicio > now() and f.estado not in ('cancelado', 'reprogramado', 'ausente'))
          and not exists (select 1 from turnos o where o.paciente_id = p.id and o.servicio_id = t.servicio_id and o.estado = 'atendido' and o.inicio > t.inicio)
          and not exists (select 1 from retoques r where r.paciente_id = p.id and r.estado <> 'cancelado' and r.fecha > (t.inicio at time zone 'America/Bogota')::date)
        order by p.id, t.inicio desc) x
      order by x.fecha limit 200`),
  );
}

const enHorario = () => {
  const h = Number(horaHHMM(new Date()).slice(0, 2));
  return h >= 8 && h < 18;
};
const puedeSalir = async () => enHorario() && modo("whatsapp") !== "sin_configurar" && (await whatsappListo());

/** Una semana antes de la fecha, y hasta una semana después, a quien aceptó mensajes por WhatsApp. */
export async function invitarAVolver(limite = 20) {
  if (!(await puedeSalir())) return 0;
  let n = 0;
  for (const c of await getPorVolver(7, 7)) {
    if (n >= limite) break;
    const telefono = normalizarCelular(c.telefono);
    if (c.avisado || !telefono || c.canal !== "whatsapp") continue;
    const nuevo = await encolar(`volver-${c.turnoId}`, { tipo: "wa_texto", telefono, pacienteId: c.pacienteId, texto: mensajeVolver(c.paciente, c.fecha), modulo: "recordatorios" });
    await db.insert(avisosCita).values({ turnoId: c.turnoId, pacienteId: c.pacienteId, tipo: "volver", simulado: modo("whatsapp") === "sandbox" }).onConflictDoNothing();
    if (nuevo) n++;
  }
  return n;
}

/** Pide la opinión unas horas después de la cita. Una por persona cada dos meses, haya ido bien o mal. */
export async function pedirOpiniones(limite = 20) {
  const c = await leerConfig("opinion");
  if (!c.activo || !(await puedeSalir())) return 0;
  const lista = filas<{ id: number; paciente_id: number; profesional_id: number; nombre: string; telefono: string | null; token: string | null }>(
    await db.execute(sql`
      select distinct on (p.id) t.id, p.id as paciente_id, t.profesional_id, p.nombres as nombre, coalesce(p.telefono_whatsapp, p.telefono) as telefono, e.token
      from turnos t join pacientes p on p.id = t.paciente_id left join encuestas e on e.turno_id = t.id
      where t.estado = 'atendido' and p.canal_recordatorio = 'whatsapp' and p.archivado_en is null and not p.es_prueba and ${quiereMensajes}
        and t.inicio + make_interval(mins => t.duracion) between now() - interval '3 days' and now() - make_interval(hours => ${c.horas})
        and e.respondida_en is null
        and not exists (select 1 from avisos_cita a where a.paciente_id = p.id and a.tipo = 'opinion' and a.enviado_en > now() - interval '60 days')
      order by p.id, t.inicio desc limit ${limite}`),
  );
  const base = lista.length ? await urlBase() : "";
  let n = 0;
  for (const t of lista) {
    const telefono = normalizarCelular(t.telefono);
    if (!telefono) continue;
    let token = t.token;
    if (!token) {
      token = randomBytes(16).toString("hex");
      const [e] = await db.insert(encuestas).values({ turnoId: t.id, pacienteId: t.paciente_id, profesionalId: t.profesional_id, token }).onConflictDoNothing().returning({ id: encuestas.id });
      if (!e) continue; // otra corrida la creó a la vez: la envía ella
    }
    await encolar(`opinion-${t.id}`, { tipo: "wa_texto", telefono, pacienteId: t.paciente_id, texto: mensajeOpinion(t.nombre, `${base}/encuesta/${token}`), modulo: "recordatorios" });
    await db.insert(avisosCita).values({ turnoId: t.id, pacienteId: t.paciente_id, tipo: "opinion", simulado: modo("whatsapp") === "sandbox" }).onConflictDoNothing();
    n++;
  }
  return n;
}
