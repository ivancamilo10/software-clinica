import "server-only";
import { and, eq, gt } from "drizzle-orm";
import { db, schema } from "@/db";
import { leerDocumento } from "./almacen";
import { fmtFechaHora } from "./fechas";
import { agregarFotosPdf, consentimientoFotos, getFotosPaciente } from "./fotos";
import { Documento, unirPdf } from "./pdf";
import { pdfConsentimiento } from "./solicitudes";
import { claveZona, paresAntesDespues, porZona } from "./zonas-foto";

const { consentimientosFirmados, consentimientoZonas } = schema;

type Consentimiento = { id: number; pacienteId: number; tipo: string; fecha: Date; decision: string };
const DIA = 86_400_000;
/** Las fotos sin zona se eligen como «Sin zona», igual que se ven. */
const clave = (f: { zona: string | null }) => claveZona(f.zona) || "sin zona";

/**
 * Fotos de antes y después que acompañan a un consentimiento. Se buscan al abrirlo y nunca cambian lo firmado:
 * - Registro fotográfico: las que se tomaron con esa autorización.
 * - Procedimiento: las de las zonas elegidas; «antes» hasta el día de la firma y «después» desde la firma hasta el
 *   siguiente procedimiento en la misma zona.
 * Sin autorización fotográfica vigente no se muestra ninguna.
 */
export async function fotosDeConsentimiento(c: Consentimiento) {
  if (c.decision !== "acepta" || (c.tipo !== "procedimiento" && c.tipo !== "imagenes")) return null;
  const [permiso, todas, [eleccion]] = await Promise.all([
    consentimientoFotos(c.pacienteId),
    getFotosPaciente(c.pacienteId),
    db.select({ zonas: consentimientoZonas.zonas }).from(consentimientoZonas).where(eq(consentimientoZonas.consentimientoId, c.id)),
  ]);
  if (!permiso) return { autorizado: false, zonas: [], elegidas: [], grupos: [] };
  if (c.tipo === "imagenes") return { autorizado: true, zonas: [], elegidas: [], grupos: agrupar(todas.filter((f) => f.consentimientoId === c.id)) };

  const zonas = porZona(todas.filter((f) => f.tipo !== "otra")).map((g) => g.zona);
  // Con una sola zona fotografiada no hay nada que elegir.
  const elegidas = eleccion?.zonas ?? (zonas.length === 1 ? [claveZona(zonas[0])] : []);
  const siguientes = await db
    .select({ fecha: consentimientosFirmados.fecha, zonas: consentimientoZonas.zonas })
    .from(consentimientosFirmados)
    .leftJoin(consentimientoZonas, eq(consentimientoZonas.consentimientoId, consentimientosFirmados.id))
    .where(and(eq(consentimientosFirmados.pacienteId, c.pacienteId), eq(consentimientosFirmados.tipo, "procedimiento"), eq(consentimientosFirmados.decision, "acepta"), gt(consentimientosFirmados.fecha, c.fecha)));
  const propias = todas.filter((f) => {
    const z = clave(f);
    if (!elegidas.includes(z)) return false;
    if (f.tipo === "antes") return f.fecha.getTime() <= c.fecha.getTime() + DIA;
    if (f.tipo !== "despues" || f.fecha <= c.fecha) return false;
    return !siguientes.some((s) => (s.zonas ?? (zonas.length === 1 ? elegidas : [])).includes(z) && s.fecha <= f.fecha);
  });
  // De las «antes» sirve la más cercana al procedimiento, no una de hace años.
  const ultimaAntes = new Map<string, number>();
  for (const f of propias) if (f.tipo === "antes" && !ultimaAntes.has(clave(f))) ultimaAntes.set(clave(f), f.id);
  return { autorizado: true, zonas, elegidas, grupos: agrupar(propias.filter((f) => f.tipo !== "antes" || ultimaAntes.get(clave(f)) === f.id)) };
}

const agrupar = <T extends { tipo: string; zona: string | null }>(fotos: T[]) =>
  porZona(fotos)
    .map((g) => ({ zona: g.zona, antes: g.fotos.filter((f) => f.tipo === "antes").reverse(), despues: g.fotos.filter((f) => f.tipo === "despues") }))
    .filter((g) => g.antes.length || g.despues.length);

/** El PDF firmado, idéntico, seguido de un anexo con las fotos. El original se conserva aparte y es el que tiene la huella. */
export async function pdfConsentimientoConFotos(c: Consentimiento & { titulo: string; huella: string }, usuario: { id: number; nombre: string }) {
  const [fotos, docId] = await Promise.all([fotosDeConsentimiento(c), pdfConsentimiento(c.id, usuario.id)]);
  if (!fotos?.grupos.length || !docId) return null;
  const [doc, [org]] = await Promise.all([leerDocumento(docId), db.select().from(schema.organizacion).limit(1)]);
  if (!doc) return null;
  const d = await Documento.crear({
    titulo: "Anexo fotográfico: antes y después",
    subtitulo: `Acompaña el documento n.º ${c.id}, ${c.titulo}, firmado el ${fmtFechaHora(c.fecha)}`,
    encabezado: [org?.nombre, org?.nit && `NIT ${org.nit}`, org?.direccion, org?.telefono],
  });
  await agregarFotosPdf(d, paresAntesDespues(fotos.grupos.flatMap((g) => [...g.despues, ...g.antes.toReversed()])));
  d.separador().nota(`Anexo generado el ${fmtFechaHora(new Date())} por ${usuario.nombre}. No modifica el documento firmado, cuya huella SHA-256 es ${c.huella}.`);
  return unirPdf(doc.datos, await d.terminar(`Anexo del consentimiento n.º ${c.id}. Documento reservado (Ley 1581 de 2012).`));
}
