import "server-only";
import { createHash } from "node:crypto";
import { DOC_DIAN, PAGO_DIAN, preciosFactus } from "./fe-calculo";
import { ErrorServicio, exigirServicio } from "./modos";
import type { FacturaElectronica, FeItem } from "@/db/schema";

/**
 * Adaptador de la API v2 de Factus (https://developers.factus.com.co): OAuth2 con contraseña, emisión en /v2/bills/validate
 * y descarga de PDF y XML. FACTUS_ENTORNO=production usa la API real de la DIAN; cualquier otro valor, el sandbox de Factus.
 * Con FACTUS_MODO=sandbox no se llama a nadie: se simula localmente con las mismas reglas básicas de validación.
 */
export type RangoFactus = { factusId: number; prefijo: string; resolucion: string | null; desde: number; hasta: number; siguiente: number; vigenteDesde: string | null; vigenteHasta: string | null; activo: boolean };
export type Emision = { numero: string; cufe: string; qr: string; total: number | null; simulada: boolean; pdf: Uint8Array | null; xml: Uint8Array | null };

/** La DIAN (o Factus) rechazó los datos: hay que corregir, reintentar no sirve. */
export class RechazoFactus extends ErrorServicio {
  constructor(readonly reglas: string[]) {
    super(`La factura fue rechazada: ${reglas.join(" | ")}`);
  }
}

const produccion = () => process.env.FACTUS_ENTORNO === "production";
const base = () => process.env.FACTUS_URL || (produccion() ? "https://api.factus.com.co" : "https://api-sandbox.factus.com.co");
let sesion: { token: string; expira: number } | null = null;

async function token() {
  if (sesion && sesion.expira > Date.now()) return sesion.token;
  const r = await pedir("/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "password",
      client_id: process.env.FACTUS_CLIENT_ID!,
      client_secret: process.env.FACTUS_CLIENT_SECRET!,
      username: process.env.FACTUS_USERNAME!,
      password: process.env.FACTUS_PASSWORD!,
    }),
  });
  if (!r.ok) throw new ErrorServicio(r.status >= 500 ? "Factus no está disponible en este momento." : "Factus rechazó las credenciales: revisa FACTUS_CLIENT_ID, FACTUS_CLIENT_SECRET, FACTUS_USERNAME y FACTUS_PASSWORD.", r.status >= 500);
  const j = (await r.json()) as { access_token: string; expires_in: number };
  sesion = { token: j.access_token, expira: Date.now() + (j.expires_in - 60) * 1000 };
  return j.access_token;
}

async function pedir(ruta: string, init: RequestInit) {
  try {
    return await fetch(base() + ruta, { ...init, signal: AbortSignal.timeout(45_000) });
  } catch {
    throw new ErrorServicio("No hubo conexión con Factus. Se reintentará.", true);
  }
}

type ErrorFactus = { message?: string; errors?: { message?: string }[] | Record<string, string[]>; data?: { message?: string; errors?: Record<string, string> | string[] } };

/** Junta en una lista legible las reglas incumplidas, venga como venga la respuesta. */
function reglasDe(j: ErrorFactus | null, estado: number) {
  const planas = (x: unknown): string[] => (typeof x === "string" ? [x] : Array.isArray(x) ? x.flatMap(planas) : x && typeof x === "object" ? Object.entries(x).flatMap(([k, v]) => planas(v).map((m) => (k === "message" || /^\d+$/.test(k) || m.includes(k) ? m : `${k}: ${m}`))) : []);
  const r = [...planas(j?.data?.errors), ...planas(j?.errors)];
  return r.length ? [...new Set(r)] : [j?.data?.message ?? j?.message ?? `Factus respondió ${estado}`];
}

async function api<T>(metodo: "GET" | "POST" | "DELETE", ruta: string, cuerpo?: unknown, reintento = false): Promise<T> {
  const r = await pedir(ruta, { method: metodo, headers: { Authorization: `Bearer ${await token()}`, Accept: "application/json", ...(cuerpo ? { "Content-Type": "application/json" } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  if (r.status === 401 && !reintento) {
    sesion = null;
    return api(metodo, ruta, cuerpo, true);
  }
  const j = (await r.json().catch(() => null)) as (T & ErrorFactus) | null;
  if (r.ok && j) return j;
  if (r.status === 429 || r.status >= 500) throw new ErrorServicio(`Factus no está disponible (${r.status}). Se reintentará.`, true);
  throw new RechazoFactus(reglasDe(j, r.status));
}

/** Lo que añade la factura del sector salud: quién presta, a quién y cuándo. */
export type SaludFactus = { prestador: string; dia: string; horaInicio: string; horaFin: string; paciente: { tipoDoc: string; documento: string; nombres: string; apellidos: string } };

/** Cuerpo de POST /v2/bills/validate. Exportado para probar que se arma bien sin llamar a la red. */
export function cuerpoFactus(f: FacturaElectronica, items: FeItem[], factusRangoId: number | null, enviarCorreo = false, salud: SaludFactus | null = null) {
  const juridica = f.clienteTipoDoc === "NIT";
  const { netos, ajuste } = preciosFactus(items.map((i) => ({ ...i, precioUnitario: Number(i.precioUnitario), descuentoPct: Number(i.descuentoPct) })), Number(f.total));
  return {
    reference_code: f.referencia,
    ...(factusRangoId ? { numbering_range_id: factusRangoId } : {}),
    ...(salud
      ? {
          operation_type: "SS-SinAporte",
          billing_period: { start_date: salud.dia, start_time: salud.horaInicio, end_date: salud.dia, end_time: salud.horaFin },
          // 04 pago por evento, 15 particular, 07 sin contrato por ser paciente particular
          health: { provider_code: salud.prestador, payment_method_code: "04", coverage_code: "15", without_contract_code: "07" },
          beneficiary: { identification_document_code: salud.paciente.tipoDoc, identification_number: salud.paciente.documento, names: salud.paciente.nombres, surnames: salud.paciente.apellidos },
        }
      : {}),
    observation: f.observacion ?? undefined,
    send_email: enviarCorreo && !!f.clienteEmail,
    payment_details: [
      { payment_form: f.venceEn ? "2" : "1", payment_method_code: PAGO_DIAN[f.metodoPago] ?? "1", amount: Number(f.total).toFixed(2), ...(f.venceEn ? { due_date: f.venceEn } : {}) },
    ],
    ...(ajuste ? { cash_rounding_amount: ajuste.toFixed(2) } : {}),
    customer: {
      identification_document_code: DOC_DIAN[f.clienteTipoDoc] ?? "13",
      identification: f.clienteDocumento,
      ...(f.clienteDv ? { dv: f.clienteDv } : {}),
      ...(juridica ? { company: f.clienteNombre } : { names: f.clienteNombre }),
      address: f.clienteDireccion ?? undefined,
      email: f.clienteEmail ?? undefined,
      phone: f.clienteTelefono ?? undefined,
      legal_organization_code: juridica ? "1" : "2",
      tribute_code: "ZZ",
      country_code: "CO",
      municipality_code: f.clienteMunicipio ?? undefined,
    },
    items: items.map((i, n) => ({
      code_reference: i.codigo,
      name: i.descripcion,
      quantity: i.cantidad,
      discount_rate: Number(i.descuentoPct).toFixed(2),
      price: netos[n].toFixed(2),
      unit_measure_code: "94", // unidad
      standard_code: "999", // código propio del contribuyente
      taxes: [{ code: "01", rate: i.excluido ? "0.00" : i.ivaPct.toFixed(2), ...(i.excluido ? { is_excluded: true } : {}) }],
    })),
  };
}

/**
 * El ambiente de pruebas de Factus es público: cualquiera con sus credenciales ve lo que se envía. Fuera de producción la
 * factura viaja con un cliente inventado, del mismo tipo de documento.
 */
export const sinDatosDelCliente = (f: FacturaElectronica): FacturaElectronica => ({
  ...f,
  observacion: null,
  clienteNombre: f.clienteTipoDoc === "NIT" ? "Empresa de prueba" : "Paciente de prueba",
  clienteDocumento: f.clienteTipoDoc === "NIT" ? "900123456" : "1234567890",
  clienteDv: f.clienteTipoDoc === "NIT" ? "8" : null,
  clienteDireccion: null,
  clienteEmail: null,
  clienteTelefono: null,
});

const PACIENTE_INVENTADO = { tipoDoc: "CC", documento: "1234567890", nombres: "Paciente", apellidos: "De Prueba" };

type FacturaV2 = { data: { number: string; cufe?: string; qr?: string; links?: { qr?: string }; is_validated?: boolean; errors?: unknown; totals?: Record<string, string> } };

const desdeBase64 = (s?: string) => (s ? new Uint8Array(Buffer.from(s, "base64")) : null);

export async function emitirEnFactus(f: FacturaElectronica, items: FeItem[], rango: { factusId: number | null; prefijo: string; siguiente: number }, salud: SaludFactus | null = null): Promise<Emision> {
  if (exigirServicio("factus") === "sandbox") return simular(f, items, rango, salud);
  const { data: d } = await api<FacturaV2>("POST", "/v2/bills/validate", cuerpoFactus(produccion() ? f : sinDatosDelCliente(f), items, rango.factusId, produccion(), salud && (produccion() ? salud : { ...salud, paciente: PACIENTE_INVENTADO })));
  if (d.is_validated === false) throw new RechazoFactus(reglasDe({ data: { errors: d.errors as string[] } }, 422));
  const archivos = await descargarArchivos(d.number).catch(() => ({ pdf: null, xml: null })); // la factura ya vale; los archivos se piden luego
  return { numero: d.number, cufe: d.cufe ?? "", qr: d.qr ?? d.links?.qr ?? "", total: Number(d.totals?.total ?? d.totals?.payable_amount) || null, simulada: !produccion(), ...archivos };
}

export async function descargarArchivos(numero: string) {
  exigirServicio("factus");
  const n = encodeURIComponent(numero);
  const [pdf, xml] = await Promise.all([
    api<{ data: { pdf_base_64_encoded?: string } }>("GET", `/v2/bills/${n}/download-pdf`),
    api<{ data: { xml_base_64_encoded?: string } }>("GET", `/v2/bills/${n}/download-xml`),
  ]);
  return { pdf: desdeBase64(pdf.data.pdf_base_64_encoded), xml: desdeBase64(xml.data.xml_base_64_encoded) };
}

export async function rangosFactus(): Promise<RangoFactus[]> {
  if (exigirServicio("factus") === "sandbox")
    return [{ factusId: 8, prefijo: "SETP", resolucion: "18760000001", desde: 990000000, hasta: 995000000, siguiente: 990000001, vigenteDesde: "2019-01-19", vigenteHasta: "2030-01-19", activo: true }];
  const r = await api<{ data: { data?: Crudo[] } | Crudo[] }>("GET", "/v2/numbering-ranges?per_page=100");
  type Crudo = { id: number; document?: string; document_name?: string; prefix: string; from: number; to: number; current: number; resolution_number: string | null; start_date: string | null; end_date: string | null; is_active: boolean | 0 | 1; is_expired?: boolean };
  const lista = Array.isArray(r.data) ? r.data : (r.data.data ?? []);
  // Sólo factura de venta: código 21 o su nombre (la API lo devuelve de las dos formas).
  return lista
    .filter((x) => x.document === "21" || /factura.*venta/i.test(`${x.document ?? ""} ${x.document_name ?? ""}`))
    .map((x) => ({ factusId: x.id, prefijo: x.prefix, resolucion: x.resolution_number, desde: x.from, hasta: x.to, siguiente: x.current, vigenteDesde: x.start_date?.slice(0, 10) ?? null, vigenteHasta: x.end_date?.slice(0, 10) ?? null, activo: !!x.is_active && !x.is_expired }));
}

/* ───────────── Sandbox local ───────────── */

const xmlSeguro = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);

/** Documento que siempre se rechaza en sandbox, para practicar la corrección. */
export const DOC_RECHAZO = "999999999";

function simular(f: FacturaElectronica, items: FeItem[], rango: { prefijo: string; siguiente: number }, salud: SaludFactus | null): Emision {
  const reglas: string[] = [];
  if (f.clienteDocumento === DOC_RECHAZO) reglas.push("FAK21: el documento del adquiriente no existe en el registro (rechazo de prueba)");
  if (f.clienteTipoDoc === "NIT" && !f.clienteDv) reglas.push("FAK24: no está informado el DV del NIT");
  if (!items.length) reglas.push("FAX01: la factura no tiene líneas");
  if (Number(f.total) <= 0) reglas.push("FAU14: el valor total debe ser mayor que cero");
  if (reglas.length) throw new RechazoFactus(reglas);
  const numero = `${rango.prefijo}${rango.siguiente}`;
  const cufe = createHash("sha384").update([numero, f.total, f.iva, f.clienteDocumento, f.referencia].join("|")).digest("hex");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<!-- SIMULACIÓN LOCAL: sin validez fiscal -->\n<Invoice>${salud ? `<CustomizationID>SS-SinAporte</CustomizationID><CODIGO_PRESTADOR>${salud.prestador}</CODIGO_PRESTADOR>` : ""}<ID>${numero}</ID><UUID schemeName="CUFE-SHA384">${cufe}</UUID><Customer><ID>${xmlSeguro(f.clienteDocumento)}</ID><Name>${xmlSeguro(f.clienteNombre)}</Name></Customer>${items
    .map((i, n) => `<InvoiceLine><ID>${n + 1}</ID><Description>${xmlSeguro(i.descripcion)}</Description><Quantity>${i.cantidad}</Quantity><Amount>${i.total}</Amount></InvoiceLine>`)
    .join("")}<TaxAmount>${f.iva}</TaxAmount><PayableAmount currencyID="COP">${f.total}</PayableAmount></Invoice>`;
  return { numero, cufe, qr: `https://catalogo-vpfe-hab.dian.gov.co/document/searchqr?documentkey=${cufe}`, total: Number(f.total), simulada: true, pdf: null, xml: new TextEncoder().encode(xml) };
}

/**
 * ¿Esta referencia ya se emitió? Se consulta antes de reintentar: si la red se cayó después de que Factus aceptó,
 * volver a emitir duplicaría la factura.
 */
export async function buscarEmitida(referencia: string): Promise<Emision | null> {
  if (exigirServicio("factus") === "sandbox") return null;
  const r = await api<{ data: { data?: { number: string; reference_code: string | null; is_validated?: boolean }[] } }>("GET", `/v2/bills?filter[reference_code]=${encodeURIComponent(referencia)}`);
  const hallada = r.data.data?.find((x) => x.reference_code === referencia);
  if (!hallada) return null;
  if (hallada.is_validated === false) {
    // Quedó sin validar: se elimina para poder emitirla corregida con la misma referencia.
    await api("DELETE", `/v2/bills/destroy/reference/${encodeURIComponent(referencia)}`);
    return null;
  }
  const { data: d } = await api<FacturaV2>("GET", `/v2/bills/${encodeURIComponent(hallada.number)}`);
  const archivos = await descargarArchivos(d.number).catch(() => ({ pdf: null, xml: null }));
  return { numero: d.number, cufe: d.cufe ?? "", qr: d.qr ?? d.links?.qr ?? "", total: Number(d.totals?.total) || null, simulada: !produccion(), ...archivos };
}
