/** Zonas que se ofrecen con un toque al tomar fotos. Una foto «después» se compara con la «antes» de la misma zona. */
export const ZONAS_FOTO = ["Rostro", "Frente", "Contorno de ojos", "Labios", "Mejillas", "Cuero cabelludo", "Cuello", "Escote", "Axilas", "Brazos", "Manos", "Uñas", "Abdomen", "Espalda", "Glúteos", "Piernas", "Pies"];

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

/** Cuánto tiempo hay entre las dos fotos, como se dice hablando. */
export function tiempoEntre(antes: string | Date, despues: string | Date) {
  const dias = Math.max(0, Math.round((new Date(despues).getTime() - new Date(antes).getTime()) / 86_400_000));
  const [n, uno, varios] = dias < 14 ? [dias, "día", "días"] : dias < 60 ? [Math.round(dias / 7), "semana", "semanas"] : dias < 700 ? [Math.round(dias / 30.4), "mes", "meses"] : [Math.round(dias / 365), "año", "años"];
  return dias === 0 ? "El mismo día" : `${n} ${n === 1 ? uno : varios}`;
}

/** Por cada zona: la primera «antes» y la última «después», que es donde se ve todo el cambio. Entra de la más nueva a la más vieja. */
export function paresAntesDespues<T extends { tipo: string; zona: string | null }>(fotos: T[]) {
  return porZona(fotos)
    .map((g) => ({ zona: g.zona, antes: g.fotos.filter((f) => f.tipo === "antes").at(-1) ?? null, despues: g.fotos.find((f) => f.tipo === "despues") ?? null }))
    .filter((g) => g.antes || g.despues);
}
