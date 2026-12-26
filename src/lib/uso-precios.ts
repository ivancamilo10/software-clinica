/**
 * Costos estimados en USD de los servicios externos. Son estimaciones para control interno: la factura real la emite cada proveedor.
 * Ajustables con variables de entorno cuando cambien las tarifas. Sin dependencias del servidor: se prueba en e2e/logica.spec.ts.
 */
const n = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d);

export const preciosUso = (env: Record<string, string | undefined> = process.env) => ({
  minutoVoz: n(env.COSTO_VOZ_MINUTO_USD, 0.0045),
  millonEntrada: n(env.COSTO_IA_ENTRADA_USD, 0.1),
  millonSalida: n(env.COSTO_IA_SALIDA_USD, 0.5),
  mensajeWhatsapp: n(env.COSTO_WHATSAPP_MENSAJE_USD, 0), // dentro de la ventana de 24 h
  plantillaWhatsapp: n(env.COSTO_WHATSAPP_PLANTILLA_USD, 0.0008), // mensaje iniciado por la consulta (utilidad)
  documentoFactus: n(env.COSTO_FACTUS_DOCUMENTO_USD, 0.03),
});

export type Consumo = { tokensEntrada?: number; tokensSalida?: number; segundos?: number; plantilla?: boolean; cantidad?: number };

export function costoUsd(servicio: "llm" | "stt" | "whatsapp" | "factus" | "voz", c: Consumo, p = preciosUso()) {
  switch (servicio) {
    case "llm":
      return ((c.tokensEntrada ?? 0) * p.millonEntrada + (c.tokensSalida ?? 0) * p.millonSalida) / 1e6;
    case "voz":
      return 0; // va incluida en el plan mensual de ElevenLabs; queda anotado cuántas letras se leyeron
    case "stt":
      return ((c.segundos ?? 0) / 60) * p.minutoVoz;
    case "whatsapp":
      return (c.cantidad ?? 1) * (c.plantilla ? p.plantillaWhatsapp : p.mensajeWhatsapp);
    case "factus":
      return (c.cantidad ?? 1) * p.documentoFactus;
  }
}
