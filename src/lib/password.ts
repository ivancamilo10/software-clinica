import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

/**
 * Contraseñas con scrypt (algoritmo lento a propósito) y sal aleatoria por usuario.
 * Formato guardado: scrypt$<sal base64>$<hash base64>. Nunca se guarda la contraseña.
 */
const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, keylen: number) => Promise<Buffer>;

export async function hashPassword(password: string) {
  const sal = randomBytes(16);
  const hash = await scryptAsync(password, sal, 64);
  return `scrypt$${sal.toString("base64")}$${hash.toString("base64")}`;
}

export async function verificarPassword(password: string, guardado: string) {
  const [alg, salB64, hashB64] = guardado.split("$");
  if (alg !== "scrypt" || !salB64 || !hashB64) return false;
  const esperado = Buffer.from(hashB64, "base64");
  const calculado = await scryptAsync(password, Buffer.from(salB64, "base64"), esperado.length);
  return timingSafeEqual(esperado, calculado); // comparación en tiempo constante
}

/** Política mínima de contraseñas. */
export const PASSWORD_MIN = 10;
