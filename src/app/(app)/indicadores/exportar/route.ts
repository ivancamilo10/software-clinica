/** Indicadores del período en CSV (Excel) o PDF, con los mismos filtros de la pantalla. */
import { requerir } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { csv, descarga } from "@/lib/csv";
import { fmtMoneda } from "@/lib/fechas";
import { auditar } from "@/lib/hc";
import { getIndicadores } from "@/lib/indicadores";
import { Documento } from "@/lib/pdf";
import { leerRango } from "@/lib/rango";
import { getSedeActual } from "@/lib/sede";

export async function GET(req: Request) {
  const u = await requerir("indicadores");
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const { desde, hasta } = leerRango(sp);
  const sede = await getSedeActual();
  const profesionalId = u.rol === "medico" ? (u.profesionalId ?? -1) : Number(sp.profesional) || undefined;
  const d = await getIndicadores({ desde, hasta, sedeId: sede?.id, profesionalId, servicioId: Number(sp.servicio) || undefined });
  const verIngresos = puede(u.rol, "verIngresos");
  const fila = (k: string, f: (x: typeof d.actual) => string | number) => [k, f(d.actual), f(d.previo)];
  const n = (x: number) => Math.round(x);
  const resumen = (dinero: (v: number) => string | number) => [
    fila("Citas agendadas", (x) => x.agendadas),
    fila("Citas confirmadas", (x) => x.confirmadas),
    fila("Citas atendidas", (x) => x.atendidas),
    fila("Citas canceladas", (x) => x.canceladas),
    fila("No asistieron", (x) => x.ausentes),
    fila("Tasa de inasistencia (%)", (x) => x.inasistencia.toFixed(1).replace(".", ",")),
    fila("Pacientes nuevos", (x) => x.nuevos),
    fila("Pacientes recurrentes", (x) => x.recurrentes),
    ...(verIngresos
      ? [fila("Ingresos por atenciones", (x) => dinero(x.ingresos)), fila("Ingresos por productos", (x) => dinero(x.productos)), fila("Facturación electrónica", (x) => dinero(x.facturado))]
      : []),
    fila("Consentimientos firmados", (x) => x.firmados),
    fila("Consentimientos pendientes", (x) => x.pendientes),
    fila("Agendadas por WhatsApp", (x) => x.whatsapp),
  ];
  await auditar(u, "exportar", { detalle: `Indicadores del ${desde} al ${hasta}` });
  const nombre = `indicadores-${desde}-a-${hasta}`;
  if (sp.formato === "pdf") {
    const doc = await Documento.crear({ titulo: "Indicadores de la consulta", subtitulo: `Del ${desde} al ${hasta}, comparado con los ${d.dias} días anteriores`, encabezado: ["Dra. Angélica Gnecco", sede?.nombre] });
    doc.seccion("Resumen").tabla(["Indicador", "Período", "Anterior"], resumen(fmtMoneda), [50, 25, 25], [1, 2]);
    doc.seccion("Servicios").tabla(["Servicio", "Atenciones", "Cobrado"], d.porServicio.map((s) => [s.nombre, s.n, verIngresos ? fmtMoneda(s.ingresos) : "Reservado"]), [55, 20, 25], [1, 2]);
    doc.seccion("Profesionales").tabla(["Profesional", "Atendidas", "No asistieron"], d.porProfesional.map((s) => [s.nombre, s.atendidas, s.ausentes]), [55, 20, 25], [1, 2]);
    if (d.inventario.length) doc.seccion("Productos por reponer").tabla(["Producto", "Hay", "Mínimo"], d.inventario.map((s) => [s.nombre, s.stock, s.minimo]), [60, 20, 20], [1, 2]);
    return descarga(new Uint8Array(await doc.terminar(`Generado por ${u.nombre}`)), `${nombre}.pdf`, "application/pdf");
  }
  const cuerpo = csv([
    ["Indicador", `${desde} a ${hasta}`, "Período anterior"],
    ...resumen(n),
    [],
    ["Servicio", "Atenciones", "Cobrado"],
    ...d.porServicio.map((s) => [s.nombre, s.n, verIngresos ? n(s.ingresos) : "Reservado"]),
    [],
    ["Profesional", "Atendidas", "No asistieron"],
    ...d.porProfesional.map((s) => [s.nombre, s.atendidas, s.ausentes]),
    [],
    ["Día", "Atendidas", "Por atender", "No asistieron"],
    ...d.serie.map((s) => [s.dia, s.atendidas, s.otras, s.ausentes]),
  ]);
  return descarga(cuerpo, `${nombre}.csv`, "text/csv; charset=utf-8");
}
