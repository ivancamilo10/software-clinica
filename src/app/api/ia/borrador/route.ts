/** Pasar al formulario las respuestas del cuestionario previo, o descartar lo sugerido por la IA. */
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSesion } from "@/lib/auth";
import { borradorDeAnamnesis } from "@/lib/asistente-nlu";
import { descartarBorradores, guardarBorrador } from "@/lib/borradores";
import { accesoHC } from "@/lib/hc";
import { mismoOrigen } from "@/lib/ia-acceso";
import { puede } from "@/lib/permisos";

export async function POST(req: Request) {
  if (!mismoOrigen(req)) return Response.json({ error: "Petición no permitida." }, { status: 403 });
  const u = await getSesion();
  if (!u) return Response.json({ error: "Sesión vencida. Ingresa de nuevo." }, { status: 401 });
  const c = (await req.json().catch(() => null)) as { pacienteId?: unknown; accion?: unknown } | null;
  const pacienteId = Number(c?.pacienteId);
  if (!Number.isInteger(pacienteId) || pacienteId <= 0) return Response.json({ error: "Paciente inválido." }, { status: 400 });
  if (!puede(u.rol, "consultar") || !(await accesoHC(u, pacienteId)).ok) return Response.json({ error: "Sin permiso." }, { status: 403 });
  if (c?.accion === "descartar") {
    await descartarBorradores(pacienteId, u.id);
    return Response.json({ ok: true });
  }
  const a = schema.anamnesisPrevias;
  const [previa] = await db.select().from(a).where(and(eq(a.pacienteId, pacienteId), eq(a.estado, "completa"))).orderBy(desc(a.id)).limit(1);
  if (!previa) return Response.json({ error: "El paciente no ha completado el cuestionario." }, { status: 404 });
  const campos = borradorDeAnamnesis(JSON.parse(previa.respuestas) as Record<string, string>);
  await guardarBorrador({ tipo: "anamnesis_previa", pacienteId, turnoId: previa.turnoId, usuarioId: u.id, contenido: campos, modelo: "paciente" });
  return Response.json({ campos });
}
