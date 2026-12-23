import "server-only";

export const MAX_FOTO_BYTES = 3_500_000;

const esJpeg = (b: Buffer) => b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const error = (mensaje: string, status: number) => ({ error: Response.json({ error: mensaje }, { status }) });

/** Lee y valida lo que manda la cámara: lo usan las fotos clínicas y las de práctica. */
export async function recibirFoto(req: Request) {
  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return error("Envío inválido.", 400);
  }
  const tipo = String(fd.get("tipo") ?? "");
  const zona = String(fd.get("zona") ?? "").trim().slice(0, 120) || null;
  const nota = String(fd.get("nota") ?? "").trim().slice(0, 1000) || null;
  const foto = fd.get("foto");
  const mini = fd.get("miniatura");
  if (!["antes", "despues", "otra"].includes(tipo)) return error("Indica si la foto es de antes, después u otra.", 400);
  if (!(foto instanceof File) || !(mini instanceof File)) return error("Falta la foto.", 400);
  if (foto.size > MAX_FOTO_BYTES || mini.size > 300_000) return error("La foto es demasiado pesada.", 413);
  const [bufFoto, bufMini] = await Promise.all([foto, mini].map(async (x) => Buffer.from(await x.arrayBuffer())));
  if (!esJpeg(bufFoto) || !esJpeg(bufMini)) return error("Formato de imagen no válido.", 400);
  return { pacienteId: Number(fd.get("pacienteId")), tipo, zona, nota, datos: bufFoto.toString("base64"), miniatura: bufMini.toString("base64"), bytes: bufFoto.length };
}
