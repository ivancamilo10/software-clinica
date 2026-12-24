/** Lee una lista de precios escrita como sea: «láser manchas 650 mil», «Botox - $1.200.000 (45 min)». Sin base ni red. */
export type FilaServicio = { nombre: string; precio: number | null; minutos: number | null };
export const MAX_SERVICIOS = 60;
export const MAX_LETRAS = 6000;

const CIFRA = /\$?\s*(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d{1,2})?)\s*(?:(millon(?:es)?|millón)(?:\s+(?:y\s+)?(\d{1,3})\s*mil\b)?|(mil|k)\b)?(?:\s*(?:pesos|cop)\b)?/gi;
const DURACION = /\(?\b(?:(\d{1,3})\s*(?:min(?:utos?)?\b\.?|')|(una hora y media|1 hora y media|hora y media)|(\d|una|dos)\s*h(?:oras?|r)?\b)\s*\)?/i;

function valor(m: RegExpExecArray | RegExpMatchArray) {
  const enMiles = /^\d{1,3}([.,]\d{3})+$/.test(m[1]);
  const n = enMiles ? Number(m[1].replace(/[.,]/g, "")) : Number(m[1].replace(",", "."));
  if (m[2]) return Math.round(n * 1e6) + Number(m[3] ?? 0) * 1000;
  // «650» a secas no se interpreta: puede ser 650 mil o un dato que no es precio.
  return m[4] ? Math.round(n * 1000) : Math.round(n);
}
const sinDuracion = (t: string) => t.replace(new RegExp(DURACION.source, "gi"), " ");
const enRango = (n: number) => n >= 1000 && n <= 100_000_000;

/** Todas las cifras del texto que pueden ser un precio. Sirve para comprobar que la IA no se inventó ninguna. */
export const preciosDe = (texto: string) => [...sinDuracion(texto).matchAll(CIFRA)].map(valor).filter(enRango);

export function minutosDe(texto: string): number | null {
  const m = DURACION.exec(texto);
  if (!m) return null;
  const n = m[1] ? Number(m[1]) : m[2] ? 90 : ({ una: 1, dos: 2 }[m[3].toLowerCase()] ?? Number(m[3])) * 60;
  return n >= 5 && n <= 480 ? n : null;
}

function renglones(texto: string) {
  return texto.split(/[\n;]+/).flatMap((l) => {
    // «láser 650 mil, botox 1.200.000»: se parte por comas sólo si cada parte trae su precio.
    const partes = l.split(/,\s+/);
    return partes.length > 1 && partes.every((p) => preciosDe(p).length) ? partes : [l];
  });
}

export function leerLista(texto: string): FilaServicio[] {
  return renglones(texto)
    .map((l) => {
      const limpio = sinDuracion(l);
      const cifras = [...limpio.matchAll(CIFRA)].filter((m) => enRango(valor(m)));
      const c = cifras.at(-1);
      const nombre = (c ? limpio.slice(0, c.index) + " " + limpio.slice(c.index + c[0].length) : limpio)
        .replace(/^\s*(?:[-*•·]+|\d+\s*[.)-])\s*/, "")
        .replace(/[\t|]+/g, " ")
        .replace(/\s+/g, " ")
        .replace(/^[\s:=.,–—-]+|[\s:=.,–—$-]+$/g, "")
        .slice(0, 160);
      return { nombre: nombre.charAt(0).toLocaleUpperCase("es") + nombre.slice(1), precio: c ? valor(c) : null, minutos: minutosDe(l) };
    })
    .filter((f) => f.nombre.length >= 3 && /\p{L}/u.test(f.nombre))
    .slice(0, MAX_SERVICIOS);
}

/** Lo que dijo la IA, sin confiar en ella: un precio que no está escrito en la lista se borra para que lo ponga una persona. */
export function comprobar(filas: { nombre?: unknown; precio?: unknown; minutos?: unknown }[], texto: string): FilaServicio[] {
  const escritos = new Set(preciosDe(texto));
  return filas
    .map((f) => {
      const precio = Math.round(Number(f.precio));
      const min = Math.round(Number(f.minutos));
      return { nombre: String(f.nombre ?? "").trim().slice(0, 160), precio: escritos.has(precio) ? precio : null, minutos: min >= 5 && min <= 480 ? min : null };
    })
    .filter((f) => f.nombre.length >= 3)
    .slice(0, MAX_SERVICIOS);
}
