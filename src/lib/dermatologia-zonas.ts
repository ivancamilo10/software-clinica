/** Zonas del cuerpo. El modelo 3D (public/modelos/cuerpo-1.bin) guarda la posición de cada una en esta lista: no cambiar el orden. */
export type Zona = { k: string; l: string };

export const ZONAS: Zona[] = [
  { k: "cara", l: "Cara" },
  { k: "cuero_cabelludo", l: "Cuero cabelludo / nuca" },
  { k: "cuello", l: "Cuello" },
  { k: "torax", l: "Tórax" },
  { k: "abdomen", l: "Abdomen" },
  { k: "espalda_alta", l: "Espalda alta" },
  { k: "espalda_baja", l: "Espalda baja" },
  { k: "gluteos", l: "Glúteos" },
  { k: "brazo_der", l: "Brazo derecho" },
  { k: "brazo_izq", l: "Brazo izquierdo" },
  { k: "antebrazo_der", l: "Antebrazo derecho" },
  { k: "antebrazo_izq", l: "Antebrazo izquierdo" },
  { k: "mano_der", l: "Mano derecha" },
  { k: "mano_izq", l: "Mano izquierda" },
  { k: "muslo_der", l: "Muslo derecho" },
  { k: "muslo_izq", l: "Muslo izquierdo" },
  { k: "pierna_der", l: "Pierna derecha" },
  { k: "pierna_izq", l: "Pierna izquierda" },
  { k: "pie_der", l: "Pie derecho" },
  { k: "pie_izq", l: "Pie izquierdo" },
  { k: "boca", l: "Labios y boca" },
  { k: "oreja_der", l: "Oreja derecha" },
  { k: "oreja_izq", l: "Oreja izquierda" },
  { k: "axila_der", l: "Axila derecha" },
  { k: "axila_izq", l: "Axila izquierda" },
  { k: "genital", l: "Zona genital e ingle" },
  { k: "unas_mano_der", l: "Uñas, mano derecha" },
  { k: "unas_mano_izq", l: "Uñas, mano izquierda" },
  { k: "unas_pie_der", l: "Uñas, pie derecho" },
  { k: "unas_pie_izq", l: "Uñas, pie izquierdo" },
];

export const nombreZona = (k: string) => ZONAS.find((z) => z.k === k)?.l ?? k;

export const TIPOS_LESION = ["Mácula", "Pápula", "Placa", "Nódulo", "Vesícula / ampolla", "Úlcera", "Tumor", "Cicatriz", "Otra"] as const;
export const TECNICAS_BIOPSIA = { punch: "Punch", afeitado: "Afeitado (shave)", escision: "Escisión", incisional: "Incisional" } as const;
export const ESTADOS_LESION = { vigilancia: "En vigilancia", tratada: "Tratada", resuelta: "Resuelta" } as const;
