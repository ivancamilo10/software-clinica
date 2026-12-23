/** Calidad de atención: comparativa del período en CSV, o un resumen guardado en PDF (?resumen=id). */
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requerir } from "@/lib/auth";
import { getSupervision, type ContenidoResumen } from "@/lib/calidad";
import { csv, descarga } from "@/lib/csv";
import { Documento } from "@/lib/pdf";
import { leerRango } from "@/lib/rango";

export async function GET(req: Request) {
  const u = await requerir("supervision");
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  if (sp.resumen) {
    const [r] = await db.select().from(schema.resumenesCalidad).where(eq(schema.resumenesCalidad.id, Number(sp.resumen) || 0));
    if (!r) return new Response("Resumen no encontrado", { status: 404 });
    const c = JSON.parse(r.contenido) as ContenidoResumen;
    const d = await Documento.crear({ titulo: `Calidad de atención, resumen ${r.periodo}`, subtitulo: r.desde === r.hasta ? r.desde : `Del ${r.desde} al ${r.hasta}`, encabezado: ["Dra. Angélica Gnecco"] });
    for (const [t, xs] of [["Hallazgos", c.hallazgos], ["Cuellos de botella", c.cuellos], ["Acciones sugeridas", c.acciones]] as const) {
      d.seccion(t);
      for (const x of xs) d.escribir(`• ${x}`);
    }
    return descarga(new Uint8Array(await d.terminar(`Descargado por ${u.nombre}`)), `calidad-${r.periodo}-${r.desde}.pdf`, "application/pdf");
  }
  const rango = leerRango(sp);
  const s = await getSupervision(rango);
  const n = (x: number | null) => (x == null ? "" : x.toFixed(1).replace(".", ","));
  return descarga(
    csv([
      ["Quién", "Conversaciones", "Mensajes", "Primera respuesta (min)", "Respuesta promedio (min)", "Cortesía", "Claridad", "Exactitud", "Puntaje", "Con molestia"],
      ...s.porAsesora.map((a) => [a.nombre, a.conversaciones, a.mensajes, n(a.primera), n(a.promedio), n(a.cortesia), n(a.claridad), n(a.exactitud), n(a.puntaje), a.molestias]),
      [],
      ["Chats iniciados", "Con intención de cita", "Agendados", "Confirmados o atendidos", "Pasaron a asesora"],
      [s.embudo.chats, s.embudo.intencion, s.embudo.agendadas, s.embudo.cumplidas, s.embudo.escaladas],
    ]),
    `calidad-${rango.desde}-a-${rango.hasta}.csv`,
    "text/csv; charset=utf-8",
  );
}
