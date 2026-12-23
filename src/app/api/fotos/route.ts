/**
 * Subida de fotos clínicas desde la cámara. Exige sesión con permiso "fotos", un consentimiento fotográfico
 * aceptado y una imagen JPEG válida. La imagen y su miniatura se guardan en base64 con una huella SHA-256.
 */
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSesion } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { ipActual } from "@/lib/hc";
import { consentimientoFotos, huellaFoto, MAX_FOTO_BYTES } from "@/lib/fotos";

const esJpeg = (b: Buffer) => b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

export async function POST(req: Request) {
  const u = await getSesion();
  if (!u) return Response.json({ error: "Sesión vencida. Ingresa de nuevo." }, { status: 401 });
  if (!puede(u.rol, "fotos")) return Response.json({ error: "Tu rol no puede subir fotos." }, { status: 403 });

  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return Response.json({ error: "Envío inválido." }, { status: 400 });
  }
  const pacienteId = Number(fd.get("pacienteId"));
  const tipo = String(fd.get("tipo") ?? "");
  const zona = String(fd.get("zona") ?? "").trim().slice(0, 120) || null;
  const nota = String(fd.get("nota") ?? "").trim().slice(0, 1000) || null;
  const foto = fd.get("foto");
  const mini = fd.get("miniatura");

  if (!Number.isInteger(pacienteId) || pacienteId <= 0) return Response.json({ error: "Elige el paciente al que pertenece la foto." }, { status: 400 });
  if (!["antes", "despues", "otra"].includes(tipo)) return Response.json({ error: "Indica si la foto es de antes, después u otra." }, { status: 400 });
  if (!(foto instanceof File) || !(mini instanceof File)) return Response.json({ error: "Falta la foto." }, { status: 400 });
  if (foto.size > MAX_FOTO_BYTES || mini.size > 300_000) return Response.json({ error: "La foto es demasiado pesada." }, { status: 413 });

  const bufFoto = Buffer.from(await foto.arrayBuffer());
  const bufMini = Buffer.from(await mini.arrayBuffer());
  if (!esJpeg(bufFoto) || !esJpeg(bufMini)) return Response.json({ error: "Formato de imagen no válido." }, { status: 400 });

  const [[p], consentimiento] = await Promise.all([
    db.select({ id: schema.pacientes.id }).from(schema.pacientes).where(eq(schema.pacientes.id, pacienteId)),
    consentimientoFotos(pacienteId),
  ]);
  if (!p) return Response.json({ error: "Paciente no encontrado." }, { status: 404 });
  if (!consentimiento) {
    return Response.json({ error: "Este paciente no tiene firmado el consentimiento fotográfico. Fírmalo primero desde su ficha.", sinConsentimiento: true }, { status: 409 });
  }

  const datos = bufFoto.toString("base64");
  // Si la red se cortó después de guardar, el reintento trae la misma imagen: no se duplica.
  const f = schema.fotosPaciente;
  const [repetida] = await db.select({ id: f.id }).from(f).where(and(eq(f.pacienteId, pacienteId), eq(f.bytes, bufFoto.length), eq(f.datos, datos), eq(f.tipo, tipo)));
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
      miniatura: bufMini.toString("base64"),
      bytes: bufFoto.length,
      consentimientoId: consentimiento.id,
      tomadaPor: u.id,
      fecha,
      ip: await ipActual(),
      huella: huellaFoto(pacienteId, datos, fecha),
    })
    .returning({ id: schema.fotosPaciente.id });
  return Response.json({ ok: true, id: nueva.id });
}
