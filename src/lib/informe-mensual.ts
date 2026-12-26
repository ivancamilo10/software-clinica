import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { enviarCorreo } from "./correo";
import { leerConfig } from "./configuracion";
import { filas } from "./facturacion";
import { fmtFechaHora, fmtMoneda, hoyISO } from "./fechas";
import { getIndicadores } from "./indicadores";
import { ErrorServicio } from "./modos";
import { Documento } from "./pdf";
import { finDeMes, getFinanzas, moverMes, nombreMes } from "./tablero";

const { informesMensuales } = schema;
const MAX_INTENTOS = 5;

export const METODOS: Record<string, string> = { efectivo: "Efectivo", tarjeta: "Tarjeta", transferencia: "Transferencia", seguro: "Aseguradora" };

/** Cifras de un mes en todas las sedes. Sólo totales: por correo no viaja ningún nombre de paciente ni dato clínico. */
export async function getInforme(mes: string) {
  const hoy = hoyISO();
  const enCurso = mes === hoy.slice(0, 7);
  const rango = (m: string) => ({ desde: `${m}-01`, hasta: finDeMes(m) });
  const [a, finanzas, [org]] = await Promise.all([getIndicadores(rango(mes)), getFinanzas(mes, 6), db.select({ nombre: schema.organizacion.nombre }).from(schema.organizacion).limit(1)]);
  const actual = finanzas.meses.at(-1)!;
  const anterior = finanzas.meses.at(-2)!;
  return {
    mes,
    enCurso,
    titulo: `Informe de ${nombreMes(mes)}${enCurso ? `, hasta el día ${Number(hoy.slice(8))}` : ""}`,
    clinica: org?.nombre ?? "Consulta",
    ingresos: actual.ingresos,
    ingresosAntes: anterior.ingresos,
    gastos: actual.gastos,
    resultado: actual.ingresos - actual.gastos,
    productos: a.actual.productos,
    atendidas: actual.atendidas,
    atendidasAntes: anterior.atendidas,
    nuevos: a.actual.nuevos,
    recurrentes: a.actual.recurrentes,
    ausentes: actual.ausentes,
    canceladas: actual.canceladas,
    inasistencia: actual.atendidas + actual.ausentes ? (actual.ausentes / (actual.atendidas + actual.ausentes)) * 100 : 0,
    whatsapp: a.actual.whatsapp,
    ...finanzas,
  };
}
export type Informe = Awaited<ReturnType<typeof getInforme>>;

/** «12 % más que en noviembre». */
export function comparar(a: number, b: number, mes: string) {
  const antes = nombreMes(moverMes(mes, -1)).split(" ")[0];
  if (!b) return `sin datos de ${antes} para comparar`;
  const p = Math.round(((a - b) / b) * 100);
  return p === 0 ? `igual que en ${antes}` : `${Math.abs(p)} % ${p > 0 ? "más" : "menos"} que en ${antes}`;
}

/** Un mes sin terminar no se compara en porcentaje con uno completo: siempre parecería una caída. */
const frente = (i: Informe, a: number, b: number, valor: (n: number) => string) =>
  i.enCurso && b ? `en todo ${nombreMes(moverMes(i.mes, -1)).split(" ")[0]}: ${valor(b)}` : comparar(a, b, i.mes);

const filasInforme = (i: Informe): [string, string][] => [
  ["Ingresos cobrados", fmtMoneda(i.ingresos)],
  ["De ellos, en productos", fmtMoneda(i.productos)],
  ["Gastos registrados", fmtMoneda(i.gastos)],
  ["Resultado (ingresos menos gastos)", fmtMoneda(i.resultado)],
  ["Citas atendidas", String(i.atendidas)],
  ["Pacientes nuevos", String(i.nuevos)],
  ["Pacientes que volvieron", String(i.recurrentes)],
  ["No asistieron", `${i.ausentes} (${i.inasistencia.toFixed(1).replace(".", ",")} %)`],
  ["Citas canceladas", String(i.canceladas)],
  ["Citas agendadas por WhatsApp", String(i.whatsapp)],
];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Correo en HTML con tablas y estilos en línea: es lo que muestran igual Gmail, Outlook y el celular. */
export function htmlInforme(i: Informe) {
  const tope = Math.max(...i.meses.map((m) => m.ingresos), 1);
  const topeS = Math.max(...i.servicios.map((s) => s.v), 1);
  const barra = (pct: number, color: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td width="${Math.max(1, Math.round(pct))}%" style="background:${color};height:12px;border-radius:0 4px 4px 0;font-size:0">&nbsp;</td><td style="font-size:0">&nbsp;</td></tr></table>`;
  const fila = (nombre: string, valor: string, pct: number, color: string) =>
    `<tr><td style="padding:6px 12px 6px 0;width:34%;color:#475569;font-size:14px">${esc(nombre)}</td><td style="padding:6px 0">${barra(pct, color)}</td><td align="right" style="padding:6px 0 6px 12px;width:26%;font-size:14px;font-weight:600;white-space:nowrap">${esc(valor)}</td></tr>`;
  const h2 = (t: string) => `<h2 style="margin:28px 0 8px;font-size:17px;color:#0f172a">${esc(t)}</h2>`;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(i.titulo)}</title></head>
<body style="margin:0;background:#f8fafc;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px">
<tr><td style="padding:28px 28px 32px">
<p style="margin:0;color:#475569;font-size:14px">${esc(i.clinica)}</p>
<h1 style="margin:4px 0 20px;font-size:24px">${esc(i.titulo)}</h1>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="50%" valign="top" style="padding-right:12px"><p style="margin:0;color:#475569;font-size:14px">Se generó</p><p style="margin:2px 0;font-size:28px;font-weight:700;color:#0f62fe">${fmtMoneda(i.ingresos)}</p><p style="margin:0;color:#475569;font-size:13px">${esc(frente(i, i.ingresos, i.ingresosAntes, fmtMoneda))}</p></td>
<td width="50%" valign="top" style="padding-left:12px"><p style="margin:0;color:#475569;font-size:14px">Citas atendidas</p><p style="margin:2px 0;font-size:28px;font-weight:700;color:#0f766e">${i.atendidas}</p><p style="margin:0;color:#475569;font-size:13px">${esc(frente(i, i.atendidas, i.atendidasAntes, String))}</p></td>
</tr></table>
${h2("Ingresos mes a mes")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${i.meses.map((m) => fila(nombreMes(m.mes).split(" ")[0], fmtMoneda(m.ingresos), (m.ingresos / tope) * 100, m.mes === i.mes ? "#0f62fe" : "#a9caff")).join("")}</table>
${i.servicios.length ? `${h2("Lo que más generó")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${i.servicios.map((s) => fila(s.nombre, fmtMoneda(s.v), (s.v / topeS) * 100, "#0d9488")).join("")}</table>` : ""}
${h2("El mes en cifras")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${filasInforme(i).map(([k, v]) => `<tr><td style="padding:8px 0;border-top:1px solid #e2e8f0;color:#475569;font-size:14px">${esc(k)}</td><td align="right" style="padding:8px 0;border-top:1px solid #e2e8f0;font-size:14px;font-weight:600">${esc(v)}</td></tr>`).join("")}</table>
<p style="margin:24px 0 0;color:#475569;font-size:13px">Ingresos es lo cobrado en el mes; lo que deben las aseguradoras se suma cuando pagan. El PDF adjunto trae el mismo informe para archivar. Este correo no incluye datos de pacientes.</p>
</td></tr></table></td></tr></table></body></html>`;
}

export async function pdfInforme(i: Informe) {
  const d = await Documento.crear({ titulo: i.titulo, subtitulo: `Todas las sedes. Generado el ${fmtFechaHora(new Date())}`, encabezado: [i.clinica] });
  d.seccion("El mes en cifras").tabla(["Dato", "Valor"], filasInforme(i), [65, 35], [1]);
  d.seccion("Mes a mes").tabla(["Mes", "Ingresos", "Gastos", "Atendidas", "No asistieron"], i.meses.map((m) => [nombreMes(m.mes), fmtMoneda(m.ingresos), fmtMoneda(m.gastos), m.atendidas, m.ausentes]), [30, 22, 22, 13, 13], [1, 2, 3, 4]);
  if (i.servicios.length) d.seccion("Lo que más generó").tabla(["Servicio", "Atenciones", "Cobrado"], i.servicios.map((s) => [s.nombre, s.n || "", fmtMoneda(s.v)]), [55, 20, 25], [1, 2]);
  if (i.metodos.length) d.seccion("Cómo pagaron").tabla(["Medio", "Valor"], i.metodos.map((m) => [METODOS[m.metodo] ?? m.metodo, fmtMoneda(m.v)]), [65, 35], [1]);
  return d.terminar("Informe confidencial de la administración. No contiene datos de pacientes.");
}

async function despachar(id: number, mes: string, correos: string[], intento: number) {
  try {
    const i = await getInforme(mes);
    const pdf = await pdfInforme(i);
    const texto = [`${i.titulo}, ${i.clinica}`, "", ...filasInforme(i).map(([k, v]) => `${k}: ${v}`)].join("\n");
    const { simulado } = await enviarCorreo({ para: correos, asunto: `${i.titulo}: ${fmtMoneda(i.ingresos)} y ${i.atendidas} citas atendidas`, texto, html: htmlInforme(i), adjuntos: [{ nombre: `informe-${mes}.pdf`, datos: pdf }], clave: `informe-${id}` });
    await db.update(informesMensuales).set({ estado: "enviado", simulado, error: null, fecha: new Date() }).where(eq(informesMensuales.id, id));
    return { ok: true as const, simulado };
  } catch (e) {
    const error = e instanceof ErrorServicio ? e.message : "No se pudo armar el informe.";
    if (!(e instanceof ErrorServicio)) console.error("Informe mensual", e);
    await db.update(informesMensuales).set({ estado: "fallido", error, intentos: intento, fecha: new Date() }).where(eq(informesMensuales.id, id));
    return { ok: false as const, error };
  }
}

export async function enviarInforme(mes: string, correos: string[], usuarioId: number) {
  const [f] = await db.insert(informesMensuales).values({ mes, correos, enviadoPor: usuarioId }).returning({ id: informesMensuales.id });
  return despachar(f.id, mes, correos, 1);
}

/**
 * Tarea programada: desde el día elegido envía el informe del mes anterior. La fila del mes se reserva antes de enviar,
 * así dos corridas a la vez no mandan dos correos. Si falla, reintenta cada hora, hasta cinco veces.
 */
export async function informeAutomatico() {
  const c = await leerConfig("informeMensual");
  const hoy = hoyISO();
  if (!c.activo || !c.correos.length || Number(hoy.slice(8)) < c.dia) return "no_toca";
  const mes = moverMes(hoy.slice(0, 7), -1);
  const [nueva] = await db.insert(informesMensuales).values({ mes, correos: c.correos, automatico: true }).onConflictDoNothing().returning({ id: informesMensuales.id });
  if (nueva) return (await despachar(nueva.id, mes, c.correos, 1)).ok ? "enviado" : "fallido";
  const [otra] = filas<{ id: number; intentos: number }>(
    await db.execute(sql`update informes_mensuales set estado = 'enviando', intentos = intentos + 1, fecha = now()
      where mes = ${mes} and automatico and estado <> 'enviado' and intentos < ${MAX_INTENTOS} and fecha < now() - interval '1 hour' returning id, intentos`),
  );
  if (!otra) return "al_dia";
  await db.update(informesMensuales).set({ correos: c.correos }).where(eq(informesMensuales.id, otra.id));
  return (await despachar(otra.id, mes, c.correos, otra.intentos)).ok ? "enviado" : "fallido";
}

export const historialInformes = () => db.select().from(informesMensuales).orderBy(desc(informesMensuales.fecha)).limit(12);
