/** Planes comerciales y los módulos que habilita cada uno. Se elige con PLAN_ACTIVO (AVANZADO por defecto). */
export type Plan = "ESENCIAL" | "AVANZADO";

export const PLANES: Record<Plan, { nombre: string; mes: number; anio: number }> = {
  ESENCIAL: { nombre: "Esencial", mes: 299_000, anio: 2_990_000 },
  AVANZADO: { nombre: "Avanzado", mes: 490_000, anio: 4_900_000 },
};

export const MODULOS = {
  pacientes: { nombre: "Pacientes y usuarios", detalle: "Ficha única, perfiles de acceso y firma profesional", plan: "ESENCIAL" },
  agenda: { nombre: "Agenda", detalle: "Por profesional, servicio y sala, sin cruces", plan: "ESENCIAL" },
  historia: { nombre: "Historia clínica electrónica", detalle: "CIE-10, firma, notas aclaratorias, auditoría y 20 años de conservación", plan: "ESENCIAL" },
  consentimientos: { nombre: "Consentimientos digitales", detalle: "Plantillas por procedimiento, firma a distancia y PDF", plan: "ESENCIAL" },
  productos: { nombre: "Productos e inventario", detalle: "Kardex, lotes, existencias mínimas y venta", plan: "ESENCIAL" },
  facturacion: { nombre: "Facturación electrónica DIAN", detalle: "Emisión con Factus, CUFE, PDF y XML", plan: "ESENCIAL" },
  indicadores: { nombre: "Indicadores y reportes", detalle: "Citas, inasistencia, ingresos y consentimientos", plan: "ESENCIAL" },
  ia: { nombre: "Historia clínica con IA", detalle: "Dictado, cuestionario previo y resumen del historial", plan: "AVANZADO" },
  whatsapp: { nombre: "WhatsApp automático 24/7", detalle: "Preguntas frecuentes, citas, recordatorios y paso a una asesora", plan: "AVANZADO" },
  consumo: { nombre: "Consumo y cobro por uso", detalle: "Cuánto gasta cada servicio externo y alertas de presupuesto", plan: "AVANZADO" },
  supervision: { nombre: "Supervisión de calidad", detalle: "Evaluación de asesoras, alertas y resumen periódico", plan: "AVANZADO" },
} as const satisfies Record<string, { nombre: string; detalle: string; plan: Plan }>;

export type Modulo = keyof typeof MODULOS;

export const planDe = (valor: string | undefined): Plan => (valor?.trim().toUpperCase() === "ESENCIAL" ? "ESENCIAL" : "AVANZADO");
export const planActivo = (): Plan => planDe(process.env.PLAN_ACTIVO);
export const incluye = (plan: Plan, m: Modulo) => plan === "AVANZADO" || MODULOS[m].plan === "ESENCIAL";
export const moduloActivo = (m: Modulo) => incluye(planActivo(), m);
