/**
 * Subida de fotos clínicas desde la cámara. Exige sesión con permiso "fotos", un consentimiento fotográfico
 * aceptado y una imagen JPEG válida. La imagen y su miniatura se guardan en base64 con una huella SHA-256.
 */
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSesion, getUsuarioActual } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { ipActual } from "@/lib/hc";
import { consentimientoFotos, huellaFoto } from "@/lib/fotos";
import { datosFotos } from "@/lib/fotos-actions";
import { recibirFoto } from "@/lib/recibir-foto";

/** Fotos que ya tiene el paciente: el computador la consulta mientras otra persona las toma con el celular. */
export async function GET(req: Request) {
  await getUsuarioActual();
  return Response.json(await datosFotos(Number(new URL(req.url).searchParams.get("paciente"))), { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: Request) {
  const u = await getSesion();
  if (!u) return Response.json({ error: "Sesión vencida. Ingresa de nuevo." }, { status: 401 });
  if (!puede(u.rol, "fotos")) return Response.json({ error: "Tu rol no puede subir fotos." }, { status: 403 });

  const r = await recibirFoto(req);
  if ("error" in r) return r.error;
  const { pacienteId, tipo, zona, nota, datos, miniatura, bytes } = r;
  if (!Number.isInteger(pacienteId) || pacienteId <= 0) return Response.json({ error: "Elige el paciente al que pertenece la foto." }, { status: 400 });

  const [[p], consentimiento] = await Promise.all([
    db.select({ id: schema.pacientes.id }).from(schema.pacientes).where(eq(schema.pacientes.id, pacienteId)),
    consentimientoFotos(pacienteId),
  ]);
  if (!p) return Response.json({ error: "Paciente no encontrado." }, { status: 404 });
  if (!consentimiento) {
    return Response.json({ error: "Este paciente no tiene firmado el consentimiento fotográfico. Fírmalo primero desde su ficha.", sinConsentimiento: true }, { status: 409 });
  }

  // Si la red se cortó después de guardar, el reintento trae la misma imagen: no se duplica.
  const f = schema.fotosPaciente;
  const [repetida] = await db.select({ id: f.id }).from(f).where(and(eq(f.pacienteId, pacienteId), eq(f.bytes, bytes), eq(f.datos, datos), eq(f.tipo, tipo)));
  if (repetida) return Response.json({ ok: true, id: repetida.id });
  const fecha = new Date();
  const [nueva] = await db
    .insert(schema.fotosPaciente)
    .values({
      pacienteId,
      tipo,
      zona,
      nota,
      mime: "image/jpeg",
      datos,
      miniatura,
      bytes,
      consentimientoId: consentimiento.id,
      tomadaPor: u.id,
      fecha,
      ip: await ipActual(),
      huella: huellaFoto(pacienteId, datos, fecha),
    })
    .returning({ id: schema.fotosPaciente.id });
  return Response.json({ ok: true, id: nueva.id });
}
