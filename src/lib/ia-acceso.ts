/** Puerta común de las rutas de IA: sesión, rol médico, ser tratante y autorización de datos del paciente. */
import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSesion } from "./auth";
import { puede } from "./permisos";
import { accesoHC } from "./hc";
import { tieneAutorizacionDatos } from "./consentimientos";
import { ErrorIA, exigirCupo } from "./ia";

const error = (mensaje: string, status: number) => ({ error: Response.json({ error: mensaje }, { status }) });

/** Las rutas POST propias sólo aceptan peticiones de la misma página (además de la cookie SameSite). */
export function mismoOrigen(req: Request) {
  const origen = req.headers.get("origin");
  if (!origen) return true; // no viene de un navegador en otra página
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origen).host === host;
  } catch {
    return false;
  }
}

export async function accesoIA(pacienteId: number, req?: Request) {
  if (req && !mismoOrigen(req)) return error("Petición no permitida.", 403);
  const u = await getSesion();
  if (!u) return error("Sesión vencida. Ingresa de nuevo.", 401);
  if (!puede(u.rol, "consultar")) return error("Sólo el profesional clínico puede usar la IA en la consulta.", 403);
  if (!Number.isInteger(pacienteId) || pacienteId <= 0) return error("Paciente inválido.", 400);
  const [paciente] = await db.select().from(schema.pacientes).where(eq(schema.pacientes.id, pacienteId));
  if (!paciente) return error("Paciente no encontrado.", 404);
  if (!(await accesoHC(u, pacienteId)).ok) return error("No eres profesional tratante de este paciente.", 403);
  if (!(await tieneAutorizacionDatos(pacienteId))) return error("Falta la autorización de tratamiento de datos del paciente.", 409);
  try {
    await exigirCupo();
  } catch (e) {
    if (e instanceof ErrorIA) return error(e.message, 503);
    throw e;
  }
  return { error: undefined, u, paciente };
}

export function respuestaError(e: unknown) {
  if (e instanceof ErrorIA) return Response.json({ error: e.message }, { status: 502 });
  console.error("IA:", e instanceof Error ? e.name : "error");
  return Response.json({ error: "No se pudo completar. Intenta de nuevo." }, { status: 500 });
}