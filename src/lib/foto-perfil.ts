import "server-only";

export const FOTO_PERFIL_MAX_BYTES = 700 * 1024;
export type MimeFotoPerfil = "image/jpeg" | "image/png" | "image/webp";

export function identificarMimeFotoPerfil(datos: Uint8Array): MimeFotoPerfil | null {
  const b = Buffer.from(datos);
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

export function leerFotoPerfil(contenido: string) {
  const coincidencia = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(contenido);
  if (!coincidencia || coincidencia[2].length > Math.ceil(FOTO_PERFIL_MAX_BYTES / 3) * 4) return null;
  const datos = Buffer.from(coincidencia[2], "base64");
  if (!datos.length || datos.length > FOTO_PERFIL_MAX_BYTES || identificarMimeFotoPerfil(datos) !== coincidencia[1]) return null;
  return { datos, mime: coincidencia[1] as MimeFotoPerfil };
}
