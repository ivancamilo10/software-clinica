/** Cálculo de facturas electrónicas. Todo en centavos enteros para que la suma de líneas sea exactamente el total. */
export type LineaFactura = { codigo: string; descripcion: string; cantidad: number; precioUnitario: number; descuentoPct?: number; ivaPct: number; excluido: boolean };

const cent = (n: number) => Math.round(n * 100);
const pesos = (c: number) => c / 100;

/** El precio de cada línea ya incluye el IVA (así se muestra al público en Colombia). */
export function calcularLinea(l: LineaFactura) {
  const bruto = cent(l.precioUnitario) * l.cantidad;
  const conDescuento = Math.round(bruto * (1 - (l.descuentoPct ?? 0) / 100));
  const iva = l.excluido || !l.ivaPct ? 0 : conDescuento - Math.round(conDescuento / (1 + l.ivaPct / 100));
  return { descuento: pesos(bruto - conDescuento), subtotal: pesos(conDescuento - iva), iva: pesos(iva), total: pesos(conDescuento) };
}

export function calcularFactura(lineas: LineaFactura[]) {
  const items = lineas.map((l) => ({ ...l, ...calcularLinea(l) }));
  const suma = (k: "descuento" | "subtotal" | "iva" | "total") => pesos(items.reduce((a, x) => a + cent(x[k]), 0));
  return { items, descuento: suma("descuento"), subtotal: suma("subtotal"), iva: suma("iva"), total: suma("total") };
}

/**
 * Lo que pide Factus: precio unitario SIN IVA. Aquí los precios lo llevan incluido, y al quitarlo pueden sobrar centavos;
 * `ajuste` es lo que falta para que la factura dé exactamente lo que pagó el cliente.
 */
export function preciosFactus(lineas: Pick<LineaFactura, "cantidad" | "precioUnitario" | "descuentoPct" | "ivaPct" | "excluido">[], total: number) {
  let suma = 0;
  const netos = lineas.map((l) => {
    const pct = l.excluido ? 0 : l.ivaPct;
    const neto = Math.round(cent(l.precioUnitario) / (1 + pct / 100));
    const bruto = neto * l.cantidad;
    const base = bruto - Math.round((bruto * (l.descuentoPct ?? 0)) / 100);
    suma += base + Math.round((base * pct) / 100);
    return pesos(neto);
  });
  return { netos, ajuste: pesos(cent(total) - suma) };
}

/** Dígito de verificación de un NIT (módulo 11, Orden Administrativa 4 de 1989 de la DIAN). */
export function digitoVerificacion(nit: string) {
  const pesosNit = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  const d = nit.replace(/\D/g, "").split("").reverse().map(Number);
  if (!d.length || d.length > pesosNit.length) return null;
  const r = d.reduce((a, x, i) => a + x * pesosNit[i], 0) % 11;
  return String(r > 1 ? 11 - r : r);
}

/** Códigos DIAN que pide Factus (API v2). */
export const DOC_DIAN: Record<string, string> = { RC: "11", TI: "12", CC: "13", CE: "22", NIT: "31", PA: "41", PE: "47", PT: "48" };
/** Factus recibe la habilitación de 10 dígitos; el código REPS completo (12) añade la sede y va en los RIPS. */
export const prestadorFactura = (codigo: string | null | undefined) => {
  const d = (codigo ?? "").replace(/\D/g, "");
  return d.length === 10 || d.length === 12 ? d.slice(0, 10) : null;
};
export const PAGO_DIAN: Record<string, string> = { efectivo: "10", tarjeta: "48", transferencia: "47", seguro: "1" };
export const CONSUMIDOR_FINAL = { tipoDoc: "CC", documento: "222222222222", nombre: "Consumidor final" };
