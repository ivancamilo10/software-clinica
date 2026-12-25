import "server-only";
import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { encolar } from "./cola";
import { filas } from "./facturacion";
import { horaHHMM } from "./fechas";
import { modo } from "./modos";
import { contactoQueToca, DIAS_POR_DEFECTO, leerDias } from "./seguimiento-reglas";
import { normalizarCelular } from "./telefono";
import { whatsappListo } from "./puente";

/** Sin nombrar el tratamiento: otra persona puede leer la pantalla del celular. */
export const mensajeSeguimiento = (nombre: string) =>
  `Hola ${nombre.split(" ")[0]}, te escribimos del consultorio de la Dra. Angélica Gnecco. ¿Cómo te has sentido desde tu última cita? Cuéntanos por aquí; si tienes ampollas, fiebre, dolor fuerte o algo que te preocupe, llámanos de inmediato.`;

export type PorContactar = { turnoId: number; pacienteId: number; paciente: string; telefono: string | null; canal: string | null; servicio: string; fecha: string; dia: number };

/** A quién toca escribirle hoy, según los días de cada servicio. */
export async function getPorContactar(): Promise<PorContactar[]> {
  await connection();
  const lista = filas<Omit<PorContactar, "dia"> & { dias: string; van: number; hechos: number[] | null }>(
    await db.execute(sql`
      select t.id as "turnoId", p.id as "pacienteId", p.nombres || ' ' || p.apellidos as paciente, coalesce(p.telefono_whatsapp, p.telefono) as telefono, p.canal_recordatorio::text as canal, s.nombre as servicio, t.inicio as fecha,
        coalesce(s.seguimiento_dias, ${DIAS_POR_DEFECTO}) as dias,
        ((now() at time zone 'America/Bogota')::date - (t.inicio at time zone 'America/Bogota')::date)::int as van,
        (select array_agg(g.dia) from seguimientos g where g.turno_id = t.id) as hechos
      from turnos t join pacientes p on p.id = t.paciente_id join servicios s on s.id = t.servicio_id
      where t.estado = 'atendido' and t.inicio > now() - interval '190 days' and t.inicio < now() and p.archivado_en is null and not p.es_prueba
        and (nullif(s.seguimiento_dias, '') is not null or (s.seguimiento_dias is null and s.plantilla_consentimiento_id is not null))
        and not exists (select 1 from seguimientos u where u.paciente_id = p.id and u.escrito_en > now() - interval '3 days')
      order by t.inicio desc`),
  );
  const vistos = new Set<number>(); // una persona sale una vez: por su procedimiento más reciente
  return lista
    .map(({ dias, van, hechos, ...x }) => {
      const dia = contactoQueToca(leerDias(dias) ?? [], van);
      return dia && !hechos?.some((h) => h >= dia) ? { ...x, dia } : null;
    })
    .filter((x) => x != null)
    .filter((x) => !vistos.has(x.pacienteId) && !!vistos.add(x.pacienteId));
}

export type Contacto = { id: number; pacienteId: number; profesionalId: number; paciente: string; telefono: string | null; servicio: string | null; fecha: string; dia: number; estado: string; nota: string | null; escritoEn: string; respondidoEn: string | null; revision: string | null; revisadoPor: string | null };

const contactos = async (cond: ReturnType<typeof sql>, limite = 60) => {
  await connection();
  return filas<Contacto>(
    await db.execute(sql`
      select g.id, p.id as "pacienteId", t.profesional_id as "profesionalId", p.nombres || ' ' || p.apellidos as paciente, coalesce(p.telefono_whatsapp, p.telefono) as telefono, s.nombre as servicio, t.inicio as fecha, g.dia, g.estado, g.nota, g.escrito_en as "escritoEn", g.respondido_en as "respondidoEn", g.revision, g.revisado_por as "revisadoPor"
      from seguimientos g join turnos t on t.id = g.turno_id join pacientes p on p.id = g.paciente_id left join servicios s on s.id = t.servicio_id
      where ${cond} order by coalesce(g.respondido_en, g.escrito_en) desc limit ${limite}`),
  );
};

/** Ya se les escribió y falta anotar qué contestaron. */
export const getEsperandoRespuesta = () => contactos(sql`g.estado = 'escrito' and g.escrito_en > now() - interval '30 days'`);
/** Marcados para la doctora y sin cerrar. No caducan: siguen aquí hasta que alguien los atienda. */
export const getPorRevisar = () => contactos(sql`g.estado = 'revisar' and g.revisado_en is null`, 200);
export const getContactosRecientes = () => contactos(sql`g.estado <> 'escrito' and (g.estado <> 'revisar' or g.revisado_en is not null) and g.respondido_en > now() - interval '30 days'`, 40);

/**
 * Con la línea de WhatsApp conectada, los manda solo de 8 a. m. a 6 p. m. a quien aceptó mensajes por WhatsApp.
 * Los demás quedan en la pantalla para escribirles o llamarlos.
 */
export async function mandarSeguimientos(limite = 20) {
  const hora = Number(horaHHMM(new Date()).slice(0, 2));
  if (hora < 8 || hora >= 18 || modo("whatsapp") !== "real" || !(await whatsappListo())) return 0;
  let n = 0;
  for (const c of await getPorContactar()) {
    if (n >= limite) break;
    const telefono = normalizarCelular(c.telefono);
    if (!telefono || c.canal !== "whatsapp") continue;
    await encolar(`seguimiento-${c.turnoId}-${c.dia}`, { tipo: "wa_texto", telefono, pacienteId: c.pacienteId, texto: mensajeSeguimiento(c.paciente), modulo: "recordatorios" });
    await db.insert(schema.seguimientos).values({ turnoId: c.turnoId, pacienteId: c.pacienteId, dia: c.dia, estado: "escrito" }).onConflictDoNothing();
    n++;
  }
  return n;
}

