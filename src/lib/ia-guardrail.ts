/**
 * Regla clínica innegociable: la IA no diagnostica ni decide. Estas funciones se aplican a TODO lo que devuelve el modelo,
 * diga lo que diga. Sin dependencias del servidor: se prueban en e2e/logica.spec.ts.
 */
const normal = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const palabras = (s: string) => normal(s).split(/[^a-z0-9]+/).filter((p) => p.length > 3);

/** ¿Lo dijo de verdad el profesional? Cada palabra significativa debe estar en lo dictado. */
export function estaDictado(texto: string, dictado: string) {
  const dichas = new Set(palabras(dictado));
  const pedidas = palabras(texto);
  return pedidas.length > 0 && pedidas.every((p) => dichas.has(p));
}

/** Secciones con decisiones clínicas: si la IA agregó algo que no se dictó, esa línea se descarta. */
const DECISIONES = ["diagnostico", "tratamiento", "receta", "ordenes"] as const;

export function filtrarBorrador(campos: Record<string, unknown>, dictado: string, permitidos: readonly string[]) {
  const limpio: Record<string, string> = {};
  const descartado: string[] = [];
  for (const k of permitidos) {
    const v = campos[k];
    if (typeof v !== "string" || !v.trim()) continue;
    if ((DECISIONES as readonly string[]).includes(k)) {
      const lineas = v.split("\n").filter((l) => l.trim());
      const dichas = lineas.filter((l) => estaDictado(l, dictado));
      if (dichas.length < lineas.length) descartado.push(k);
      if (dichas.length) limpio[k] = dichas.join("\n");
    } else limpio[k] = v.trim();
  }
  return { campos: limpio, descartado };
}

/** Frases con las que un asistente estaría diagnosticando o recetando a un paciente por chat. */
const CLINICO = /\b(tienes|tiene|padeces|padece|se trata de|es probable que (tengas|tenga)|diagnostico es|te recomiendo (tomar|aplicar|usar)|toma(r|te)? \d|aplica(r|te)? \d|dosis de|\d+ ?mg|cada \d+ horas)\b/;
export const pareceConsejoMedico = (texto: string) => CLINICO.test(normal(texto));
