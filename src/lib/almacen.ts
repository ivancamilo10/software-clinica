import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { ErrorServicio } from "./modos";

const { documentos } = schema;

/**
 * Dónde viven los archivos generados (PDF, XML). Adaptadores:
 * - "bd" (por defecto): en la base, dentro de las copias de seguridad.
 * - "disco": en ALMACEN_DIR (volumen de Docker); en la base queda la ruta y la huella.
 * Nunca hay URL pública: se leen por /documentos/[id], con sesión y permiso.
 */
interface Almacen {
  guardar(datos: Uint8Array, extension: string): Promise<{ contenido: string | null; ruta: string | null }>;
  leer(d: { contenido: string | null; ruta: string | null }): Promise<Buffer>;
}

const carpeta = () => path.resolve(/* turbopackIgnore: true */ process.env.ALMACEN_DIR ?? "./.data/documentos");

const bd: Almacen = {
  guardar: async (datos) => ({ contenido: Buffer.from(datos).toString("base64"), ruta: null }),
  leer: async (d) => Buffer.from(d.contenido ?? "", "base64"),
};
const disco: Almacen = {
  guardar: async (datos, extension) => {
    const ruta = `${new Date().toISOString().slice(0, 7)}/${randomUUID()}.${extension}`;
    const destino = path.join(carpeta(), ruta);
    await mkdir(path.dirname(destino), { recursive: true });
    await writeFile(destino, datos, { flag: "wx" }); // wx: nunca sobrescribe
    return { contenido: null, ruta };
  },
  leer: async (d) => {
    const base = carpeta();
    const destino = path.resolve(base, d.ruta ?? "");
    if (!destino.startsWith(base + path.sep)) throw new ErrorServicio("Ruta de documento inválida.");
    return readFile(destino);
  },
};

export type TipoDocumento = "consentimiento" | "factura_pdf" | "factura_xml" | "indicaciones" | "historia" | "adjunto_chat" | "pasaporte";

export async function guardarDocumento(d: { tipo: TipoDocumento; nombre: string; mime: string; datos: Uint8Array; pacienteId?: number | null; referenciaId?: number | null; creadoPor?: number | null }) {
  const { datos, ...resto } = d;
  const almacen = process.env.ALMACEN === "disco" ? disco : bd;
  const donde = await almacen.guardar(datos, d.mime.includes("pdf") ? "pdf" : d.mime.includes("xml") ? "xml" : "bin");
  const [fila] = await db
    .insert(documentos)
    .values({ ...resto, ...donde, bytes: datos.byteLength, huella: createHash("sha256").update(datos).digest("hex") })
    .returning({ id: documentos.id });
  return fila.id;
}

/** Devuelve el archivo y comprueba su huella: si alguien lo alteró por fuera, no se entrega como bueno. */
export async function leerDocumento(id: number) {
  const [d] = await db.select().from(documentos).where(eq(documentos.id, id));
  if (!d) return null;
  const datos = await (d.ruta ? disco : bd).leer(d);
  if (createHash("sha256").update(datos).digest("hex") !== d.huella) throw new ErrorServicio(`El documento ${d.nombre} no coincide con su huella: fue alterado.`);
  return { ...d, contenido: undefined, datos };
}
