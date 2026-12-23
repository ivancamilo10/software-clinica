/**
 * Bytes de un base64 en memoria propia. pdf-lib lee el JPEG desde el inicio del ArrayBuffer, y un Buffer puede compartir
 * ese espacio con otros (en Node 26 pasa también con imágenes grandes): sin esta copia falla con «SOI not found in JPEG».
 */
export const bytesDeBase64 = (b64: string) => new Uint8Array(Buffer.from(b64, "base64"));
