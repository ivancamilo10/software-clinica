import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { encolarYEnviar } from "./cola";
import { leerConfig } from "./configuracion";
import { modo } from "./modos";
import { normalizarCelular } from "./telefono";

const { turnos, servicios, pacientes } = schema;

/** Envía los cuidados posteriores del servicio al paciente. `automatico`: respeta la configuración y la autorización de mensajes. */
export async function enviarIndicaciones(turnoId: number, automatico = false): Promise<{ error: string | null }> {
  const [t] = await db
    .select({ nombres: pacientes.nombres, pacienteId: pacientes.id, canal: pacientes.canalRecordatorio, telefono: sql<string | null>`coalesce(${pacientes.telefonoWhatsapp}, ${pacientes.telefono})`, servicio: servicios.nombre, indicaciones: servicios.indicaciones })
    .from(turnos)
    .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
    .leftJoin(servicios, eq(turnos.servicioId, servicios.id))
    .where(eq(turnos.id, turnoId));
  if (!t?.indicaciones) return { error: "El servicio de esta cita no tiene indicaciones. Agrégalas en Salas y servicios." };
  if (automatico && (t.canal !== "whatsapp" || modo("whatsapp") === "sin_configurar" || !(await leerConfig("recordatorios")).indicacionesAlAtender)) return { error: null };
  const telefono = normalizarCelular(t.telefono);
  if (!telefono) return { error: "El paciente no tiene un celular colombiano válido para WhatsApp." };
  const r = await encolarYEnviar(`indicaciones-${turnoId}${automatico ? "" : `-${Date.now()}`}`, {
    tipo: "wa_texto",
    telefono,
    pacienteId: t.pacienteId,
    modulo: "whatsapp",
    texto: `Hola ${t.nombres.split(" ")[0]}, estos son los cuidados después de ${t.servicio}:\n${t.indicaciones}\n\nSi notas algo fuera de lo normal, escríbenos por aquí.`,
  });
  return { error: r.error };
}
