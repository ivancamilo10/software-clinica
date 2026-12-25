import "server-only";
import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { filas } from "./facturacion";

export type Suceso = { tipo: "cita" | "atencion" | "nota" | "consentimiento" | "factura" | "chat" | "foto" | "aplicacion"; fecha: Date; titulo: string; detalle: string | null; href: string | null };

/** Historial unificado del paciente. Lo clínico sólo se incluye si quien mira tiene acceso a la historia. */
export async function getLineaTiempo(pacienteId: number, ver: { clinico: boolean; facturas: boolean; chat: boolean; consentimientos: boolean }, limite = 40): Promise<Suceso[]> {
  await connection();
  const partes = [
    sql`select 'cita' as tipo, t.inicio as fecha, coalesce(s.nombre, t.motivo, 'Cita') as titulo, p.nombre || ', ' || replace(t.estado::text, '_', ' ') as detalle, null as href
      from turnos t join profesionales p on p.id = t.profesional_id left join servicios s on s.id = t.servicio_id where t.paciente_id = ${pacienteId}`,
    ver.clinico && sql`select 'atencion', c.fecha, 'Consulta: ' || c.motivo, coalesce(c.codigo_cie10 || ' ', '') || coalesce(c.diagnostico, 'sin diagnóstico registrado'), '#consulta-' || c.id from consultas c where c.paciente_id = ${pacienteId}`,
    ver.clinico && sql`select 'nota', e.fecha, 'Nota aclaratoria: ' || e.motivo, e.autor_nombre, '#consulta-' || c.id from enmiendas e join consultas c on c.id = e.consulta_id where c.paciente_id = ${pacienteId}`,
    ver.clinico && sql`select 'aplicacion', a.fecha, 'Aplicación facial', a.autor_nombre || case when exists (select 1 from aplicacion_anulaciones n where n.aplicacion_id = a.id) then ', anulada' else '' end, '/pacientes/' || a.paciente_id || '/mapa-facial#aplicacion-' || a.id from aplicaciones_faciales a where a.paciente_id = ${pacienteId}`,
    ver.clinico && sql`select 'nota', coalesce(g.respondido_en, g.escrito_en), case when g.dia = 1 then 'Seguimiento al día siguiente' else 'Seguimiento a los ' || g.dia || ' días' end, case g.estado when 'escrito' then 'Se le escribió, sin respuesta aún' when 'bien' then 'Está bien' when 'molestias' then 'Molestias que se le explicaron' when 'revisar' then 'Para revisión del profesional' else 'No respondió' end || coalesce('. ' || g.nota, '') || coalesce('. ' || g.revisado_por || ': ' || g.revision, ''), null from seguimientos g where g.paciente_id = ${pacienteId}`,
    ver.consentimientos && sql`select 'consentimiento', f.fecha, f.titulo, case when f.decision = 'acepta' then 'aceptado' else 'no aceptado' end || case when f.medio = 'enlace' then ' por enlace' else ' en la consulta' end, '/pacientes/' || f.paciente_id || '/consentimiento/' || f.id from consentimientos_firmados f where f.paciente_id = ${pacienteId}`,
    ver.facturas && sql`select 'factura', e.creado_en, 'Factura ' || coalesce(e.numero, '#' || e.id), e.estado || ', $' || to_char(e.total, 'FM999G999G999'), '/factura-electronica/' || e.id from facturas_electronicas e where e.paciente_id = ${pacienteId}`,
    ver.chat && sql`select 'chat', v.fecha, case v.tipo when 'inicio' then 'Escribió por WhatsApp' when 'cita_agendada' then 'Agendó por WhatsApp' when 'cita_reprogramada' then 'Reprogramó por WhatsApp' when 'cita_cancelada' then 'Canceló por WhatsApp' when 'cita_confirmada' then 'Confirmó por WhatsApp' when 'escalada' then 'Pasó a una asesora' else 'Conversación de WhatsApp' end, v.detalle, '/chat/' || v.conversacion_id
      from wa_eventos v join wa_conversaciones c on c.id = v.conversacion_id where c.paciente_id = ${pacienteId} and v.tipo <> 'intencion_cita'`,
  ].filter((x) => !!x);
  const r = filas<Omit<Suceso, "fecha"> & { fecha: string | Date }>(await db.execute(sql`select * from (${sql.join(partes, sql` union all `)}) h order by fecha desc limit ${limite}`));
  return r.map((x) => ({ ...x, fecha: new Date(x.fecha) }));
}
