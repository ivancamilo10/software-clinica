/** Zonas del mapa corporal. Coordenadas en un lienzo de 200 x 420, una vista por cara del cuerpo. */
export type Zona = { k: string; l: string; vista: "frente" | "espalda" | "ambas"; cx: number; cy: number; rx: number; ry: number };

export const ZONAS: Zona[] = [
  { k: "cara", l: "Cara", vista: "frente", cx: 100, cy: 32, rx: 20, ry: 24 },
  { k: "cuero_cabelludo", l: "Cuero cabelludo / nuca", vista: "espalda", cx: 100, cy: 32, rx: 20, ry: 24 },
  { k: "cuello", l: "Cuello", vista: "ambas", cx: 100, cy: 64, rx: 10, ry: 8 },
  { k: "torax", l: "Tórax", vista: "frente", cx: 100, cy: 105, rx: 32, ry: 24 },
  { k: "abdomen", l: "Abdomen", vista: "frente", cx: 100, cy: 160, rx: 28, ry: 26 },
  { k: "espalda_alta", l: "Espalda alta", vista: "espalda", cx: 100, cy: 105, rx: 32, ry: 24 },
  { k: "espalda_baja", l: "Espalda baja", vista: "espalda", cx: 100, cy: 160, rx: 28, ry: 26 },
  { k: "gluteos", l: "Glúteos", vista: "espalda", cx: 100, cy: 208, rx: 30, ry: 16 },
  { k: "brazo_der", l: "Brazo derecho", vista: "ambas", cx: 58, cy: 115, rx: 11, ry: 34 },
  { k: "brazo_izq", l: "Brazo izquierdo", vista: "ambas", cx: 142, cy: 115, rx: 11, ry: 34 },
  { k: "antebrazo_der", l: "Antebrazo derecho", vista: "ambas", cx: 46, cy: 178, rx: 9, ry: 28 },
  { k: "antebrazo_izq", l: "Antebrazo izquierdo", vista: "ambas", cx: 154, cy: 178, rx: 9, ry: 28 },
  { k: "mano_der", l: "Mano derecha", vista: "ambas", cx: 38, cy: 230, rx: 9, ry: 14 },
  { k: "mano_izq", l: "Mano izquierda", vista: "ambas", cx: 162, cy: 230, rx: 9, ry: 14 },
  { k: "muslo_der", l: "Muslo derecho", vista: "ambas", cx: 83, cy: 262, rx: 15, ry: 38 },
  { k: "muslo_izq", l: "Muslo izquierdo", vista: "ambas", cx: 117, cy: 262, rx: 15, ry: 38 },
  { k: "pierna_der", l: "Pierna derecha", vista: "ambas", cx: 82, cy: 335, rx: 12, ry: 34 },
  { k: "pierna_izq", l: "Pierna izquierda", vista: "ambas", cx: 118, cy: 335, rx: 12, ry: 34 },
  { k: "pie_der", l: "Pie derecho", vista: "ambas", cx: 80, cy: 395, rx: 12, ry: 12 },
  { k: "pie_izq", l: "Pie izquierdo", vista: "ambas", cx: 120, cy: 395, rx: 12, ry: 12 },
  // Zonas pequeñas: van al final para quedar encima de las grandes.
  { k: "boca", l: "Labios y boca", vista: "frente", cx: 100, cy: 44, rx: 8, ry: 4 },
  { k: "oreja_der", l: "Oreja derecha", vista: "frente", cx: 76, cy: 32, rx: 4, ry: 8 },
  { k: "oreja_izq", l: "Oreja izquierda", vista: "frente", cx: 124, cy: 32, rx: 4, ry: 8 },
  { k: "axila_der", l: "Axila derecha", vista: "frente", cx: 72, cy: 98, rx: 6, ry: 9 },
  { k: "axila_izq", l: "Axila izquierda", vista: "frente", cx: 128, cy: 98, rx: 6, ry: 9 },
  { k: "genital", l: "Zona genital e ingle", vista: "frente", cx: 100, cy: 206, rx: 16, ry: 14 },
  { k: "unas_mano_der", l: "Uñas, mano derecha", vista: "ambas", cx: 38, cy: 249, rx: 9, ry: 5 },
  { k: "unas_mano_izq", l: "Uñas, mano izquierda", vista: "ambas", cx: 162, cy: 249, rx: 9, ry: 5 },
  { k: "unas_pie_der", l: "Uñas, pie derecho", vista: "frente", cx: 80, cy: 412, rx: 10, ry: 5 },
  { k: "unas_pie_izq", l: "Uñas, pie izquierdo", vista: "frente", cx: 120, cy: 412, rx: 10, ry: 5 },
];

export const nombreZona = (k: string) => ZONAS.find((z) => z.k === k)?.l ?? k;

export const TIPOS_LESION = ["Mácula", "Pápula", "Placa", "Nódulo", "Vesícula / ampolla", "Úlcera", "Tumor", "Cicatriz", "Otra"] as const;
export const TECNICAS_BIOPSIA = { punch: "Punch", afeitado: "Afeitado (shave)", escision: "Escisión", incisional: "Incisional" } as const;
export const ESTADOS_LESION = { vigilancia: "En vigilancia", tratada: "Tratada", resuelta: "Resuelta" } as const;
