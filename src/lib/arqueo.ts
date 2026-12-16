/** Billetes y monedas de pesos colombianos que se cuentan en el arqueo (de mayor a menor). */
export const DENOMINACIONES = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50] as const;

export type Conteo = Partial<Record<(typeof DENOMINACIONES)[number], number>>;

export const totalConteo = (c: Conteo) => DENOMINACIONES.reduce((a, d) => a + d * (c[d] ?? 0), 0);

export const CATEGORIAS_EGRESO = {
  insumos: "Insumos",
  servicios: "Servicios públicos",
  arriendo: "Arriendo",
  nomina: "Nómina",
  honorarios: "Honorarios",
  mantenimiento: "Mantenimiento",
  impuestos: "Impuestos",
  otros: "Otros",
} as const;
