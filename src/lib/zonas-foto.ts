/** Zonas que se ofrecen con un toque al tomar fotos. Una foto «después» se compara con la «antes» de la misma zona. */
export const ZONAS_FOTO = ["Rostro", "Frente", "Contorno de ojos", "Labios", "Mejillas", "Cuello", "Escote", "Manos", "Abdomen", "Espalda", "Piernas"];

export type FotoClinica = { id: number; tipo: string; zona: string | null; fecha: string };

export const claveZona = (z: string | null) => (z ?? "").trim().toLowerCase();

/** Agrupa por zona, con la más reciente primero, sin distinguir mayúsculas. */
export function porZona<T extends { zona: string | null }>(fotos: T[]) {
  const grupos = new Map<string, { zona: string; fotos: T[] }>();
  for (const f of fotos) {
    const g = grupos.get(claveZona(f.zona));
    if (g) g.fotos.push(f);
    else grupos.set(claveZona(f.zona), { zona: f.zona?.trim() || "Sin zona", fotos: [f] });
  }
  return [...grupos.values()];
}
