/** Las que se cruzan (varios profesionales a la vez) se reparten el ancho del aro en carriles. */
export function repartir<T extends { ini: number; fin: number }>(citas: T[]): (T & { carril: number; carriles: number })[] {
  const salida: (T & { carril: number; carriles: number })[] = [];
  let grupo: (T & { carril: number })[] = [];
  let libres: number[] = []; // cuándo se desocupa cada carril
  const cerrar = () => {
    salida.push(...grupo.map((c) => ({ ...c, carriles: libres.length })));
    grupo = [];
    libres = [];
  };
  for (const c of [...citas].sort((a, b) => a.ini - b.ini)) {
    if (libres.length && libres.every((f) => f <= c.ini)) cerrar();
    const hueco = libres.findIndex((f) => f <= c.ini);
    const carril = hueco < 0 ? libres.length : hueco;
    libres[carril] = c.fin;
    grupo.push({ ...c, carril });
  }
  cerrar();
  return salida;
}
