import "server-only";
import { db, schema } from "@/db";
import { getAplicaciones } from "./aplicaciones";
import { fmtFechaDocumento, fmtFechaHoraDocumento } from "./fechas";
import { sinAlergias } from "./hc-legal";
import { enVistas, fmtCantidad, tipoDe, totales } from "./mapa-facial";
import { Documento } from "./pdf";
import { getPaciente } from "./queries";
import { ROSTRO_PDF } from "./rostro-pdf";

/**
 * Lo que el paciente lleva consigo: qué producto se le aplicó, de qué lote, dónde y cuándo. Sirve si lo atiende otro
 * médico o si un fabricante retira un lote. Sale de las aplicaciones firmadas; las anuladas no se incluyen.
 */
export async function pdfPasaporte(pacienteId: number) {
  const [data, todas, [org]] = await Promise.all([getPaciente(pacienteId), getAplicaciones(pacienteId), db.select().from(schema.organizacion).limit(1)]);
  const lista = todas.filter((f) => !f.anulacion && f.integra);
  if (!data || !lista.length) return null;
  const p = data.paciente;
  const d = await Documento.crear({
    titulo: "Pasaporte estético",
    subtitulo: `Productos aplicados hasta el ${fmtFechaHoraDocumento(new Date())}`,
    logo: true,
    identidad: [`${p.nombres} ${p.apellidos}`, `${p.tipoDocumento} ${p.documento}`],
    encabezado: [org?.nombre, org?.nit && `NIT ${org.nit}`, org?.direccion, org?.telefono],
  });
  if (p.esPrueba) d.aviso("Documento de ejemplo: la persona y sus datos son ficticios.");
  d.escribir("Guárdalo en tu celular y muéstralo si te atiende otro médico: dice qué producto tienes, dónde y de qué lote.");
  if (p.alergias && !sinAlergias(p.alergias)) d.aviso(`Alergias: ${p.alergias}`);
  for (const f of lista) {
    const t = totales(f.contenido);
    d.junto(330).seccion(fmtFechaDocumento(f.a.fecha));
    await d.rostros(enVistas(f.contenido.puntos).map((v) => ({ rotulo: v.l, jpeg: ROSTRO_PDF[v.k], puntos: v.puntos.map(({ q, u, v: y }) => ({ u, v: y, color: t[q.p].color, texto: q.c.toLocaleString("es-CO") })) })));
    d.tabla(
      ["Producto", "Lote", "Vence", "Zonas", "Cantidad"],
      t.map((g) => [`${tipoDe(g.producto.tipo).l}: ${g.producto.nombre}`, g.producto.lote, g.producto.venceEn ? fmtFechaDocumento(new Date(`${g.producto.venceEn}T12:00:00Z`)) : "Sin dato", g.zonas.map((z) => z.zona).join(", "), fmtCantidad(g.total, g.producto.tipo)]),
      [2.6, 1.3, 1.5, 3.4, 1.1],
      [4],
    );
    d.nota(`Aplicado por ${f.a.autorNombre}, registro médico ${f.a.autorRegistro}. Aplicación n.º ${f.a.id}.`);
  }
  return { pdf: await d.terminar(`${org?.nombre ?? "Consulta"}. Este documento informa lo aplicado; no reemplaza la historia clínica.`), paciente: p };
}
