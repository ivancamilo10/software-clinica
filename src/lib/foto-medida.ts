/**
 * Comparación medida de dos fotos de la misma zona: las encuadra igual, empareja la luz y calcula cuánto se distingue
 * la mancha (o el enrojecimiento) de la piel de alrededor. Son cuentas sobre píxeles, sin IA: las fotos no salen del equipo.
 * Es un apoyo para comparar; no diagnostica ni reemplaza el examen.
 */

export type Imagen = { w: number; h: number; d: Uint8ClampedArray };
/** Dónde queda, en la foto de después, cada punto de la de antes. Desplazamientos como fracción del ancho del cuadro. */
export type Ajuste = { escala: number; giro: number; dx: number; dy: number };
/** Óvalo en fracciones del cuadro: centro y radios. */
export type Zona = { x: number; y: number; rx: number; ry: number };
export type Modo = "mancha" | "rojo";

export const MODOS: Record<Modo, { l: string; que: string }> = {
  mancha: { l: "Mancha", que: "Más oscuro que su piel" },
  rojo: { l: "Enrojecimiento", que: "Más rojo que su piel" },
};
export const SIN_AJUSTE: Ajuste = { escala: 1, giro: 0, dx: 0, dy: 0 };
/** Con menos parecido que éste no se puede asegurar que las dos fotos muestren lo mismo. */
export const PARECIDO_MINIMO = 0.3;
export const MAX_ZONAS = 4;
/** Un cambio menor puede deberse sólo a la foto. Medido con fotos de piel iguales entre sí, variando encuadre, giro y luz. */
export const MARGEN: Record<Modo, number> = { mancha: 15, rojo: 25 };
/** Contraste mínimo con la piel de alrededor para que haya algo que medir. */
const SENAL: Record<Modo, number> = { mancha: 0.6, rojo: 1.2 };

/** Cuadro con la forma de la foto de antes y el lado mayor en `lado` píxeles. */
export const cuadroDe = (a: Imagen, lado: number) => {
  const e = lado / Math.max(a.w, a.h);
  return { w: Math.max(8, Math.round(a.w * e)), h: Math.max(8, Math.round(a.h * e)) };
};

/** Función que lleva un punto del cuadro a la foto: primero el ajuste y después «cubrir», igual que se ve en pantalla. */
export function haciaFoto(f: { w: number; h: number }, w: number, h: number, t: Ajuste) {
  const e = Math.max(w / f.w, h / f.h);
  const [c, s] = [(Math.cos(t.giro) * t.escala) / e, (Math.sin(t.giro) * t.escala) / e];
  const [ox, oy] = [f.w / 2 + (t.dx * w) / e, f.h / 2 + (t.dy * w) / e];
  return { a: c, b: -s, c: s, d: c, ox: ox - (c * w) / 2 + (s * h) / 2, oy: oy - (s * w) / 2 - (c * h) / 2 };
}

/** Dibuja la foto en el cuadro, ya ajustada. Donde la foto no alcanza a cubrir, la opacidad queda en cero. */
export function dibujar(f: Imagen, w: number, h: number, t: Ajuste = SIN_AJUSTE): Imagen {
  const m = haciaFoto(f, w, h, t);
  // Al reducir se promedia: sin esto, los poros y el cabello ensucian la medida.
  const paso = Math.hypot(m.a, m.c);
  const n = Math.min(6, Math.max(1, Math.round(paso)));
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const suma = [0, 0, 0];
      let dentro = 0;
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const [px, py] = [x + (i + 0.5) / n, y + (j + 0.5) / n];
          const u = m.a * px + m.b * py + m.ox - 0.5;
          const v = m.c * px + m.d * py + m.oy - 0.5;
          if (u < -0.5 || v < -0.5 || u > f.w - 0.5 || v > f.h - 0.5) continue;
          const [x0, y0] = [Math.min(f.w - 1, Math.max(0, Math.floor(u))), Math.min(f.h - 1, Math.max(0, Math.floor(v)))];
          const [x1, y1] = [Math.min(f.w - 1, x0 + 1), Math.min(f.h - 1, y0 + 1)];
          const [fx, fy] = [Math.max(0, u - x0), Math.max(0, v - y0)];
          for (let k = 0; k < 3; k++) {
            const arriba = f.d[(y0 * f.w + x0) * 4 + k] * (1 - fx) + f.d[(y0 * f.w + x1) * 4 + k] * fx;
            const abajo = f.d[(y1 * f.w + x0) * 4 + k] * (1 - fx) + f.d[(y1 * f.w + x1) * 4 + k] * fx;
            suma[k] += arriba * (1 - fy) + abajo * fy;
          }
          dentro++;
        }
      if (dentro < (n * n) / 2) continue;
      const o = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) d[o + k] = suma[k] / dentro;
      d[o + 3] = 255;
    }
  return { w, h, d };
}

type Bordes = { w: number; h: number; gx: Float32Array; gy: Float32Array };

/** Hacia dónde cambia la luz en cada punto. Se comprime para que un borde muy fuerte (el cabello) no mande sobre los demás. */
function bordes(f: Imagen, w: number, h: number): Bordes {
  const p = dibujar(f, w, h);
  let g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = 0.3 * p.d[i * 4] + 0.59 * p.d[i * 4 + 1] + 0.11 * p.d[i * 4 + 2];
  const en = (t: Float32Array, x: number, y: number) => t[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let r = 0; r < 2; r++) {
    const s = new Float32Array(g.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) s[y * w + x] = (4 * en(g, x, y) + 2 * (en(g, x - 1, y) + en(g, x + 1, y) + en(g, x, y - 1) + en(g, x, y + 1)) + en(g, x - 1, y - 1) + en(g, x + 1, y - 1) + en(g, x - 1, y + 1) + en(g, x + 1, y + 1)) / 16;
    g = s;
  }
  const gx = new Float32Array(g.length);
  const gy = new Float32Array(g.length);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const [u, v] = [g[i + 1] - g[i - 1], g[i + w] - g[i - w]];
      const k = 1 / (Math.hypot(u, v) + 6);
      gx[i] = u * k;
      gy[i] = v * k;
    }
  return { w, h, gx, gy };
}

/** Parecido entre −1 y 1 de los bordes de las dos fotos con ese ajuste. */
function parecido(a: Bordes, b: Bordes, t: Ajuste, rapido = false) {
  const { w, h } = a;
  const [c, s] = [Math.cos(t.giro) * t.escala, Math.sin(t.giro) * t.escala];
  const [cg, sg] = [Math.cos(t.giro), Math.sin(t.giro)];
  let [ab, aa, bb, n] = [0, 0, 0, 0];
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const px = x - w / 2;
      const py = y - h / 2;
      const u = c * px - s * py + w / 2 + t.dx * w;
      const v = s * px + c * py + h / 2 + t.dy * w;
      if (u < 1 || v < 1 || u >= w - 2 || v >= h - 2) continue;
      const x0 = rapido ? (u + 0.5) | 0 : u | 0;
      const y0 = rapido ? (v + 0.5) | 0 : v | 0;
      const fx = u - x0;
      const fy = v - y0;
      const o = y0 * w + x0;
      let bx = b.gx[o];
      let by = b.gy[o];
      if (!rapido) {
        const [p, q, r, z] = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
        bx = b.gx[o] * p + b.gx[o + 1] * q + b.gx[o + w] * r + b.gx[o + w + 1] * z;
        by = b.gy[o] * p + b.gy[o + 1] * q + b.gy[o + w] * r + b.gy[o + w + 1] * z;
      }
      const i = y * w + x;
      // Los bordes de la otra foto se giran de vuelta para compararlos en la misma dirección.
      ab += a.gx[i] * (bx * cg + by * sg) + a.gy[i] * (by * cg - bx * sg);
      aa += a.gx[i] ** 2 + a.gy[i] ** 2;
      bb += bx * bx + by * by;
      n++;
    }
  const cubierto = n / ((w - 2) * (h - 2));
  if (cubierto < 0.45 || !aa || !bb) return -1;
  return (ab / Math.sqrt(aa * bb)) * Math.min(1, cubierto / 0.7);
}

/** Busca el encuadre que hace coincidir las dos fotos: primero a grandes rasgos y luego cada vez más fino. */
export function alinear(antes: Imagen, despues: Imagen): { ajuste: Ajuste; parecido: number } {
  const nivel = (lado: number) => {
    const { w, h } = cuadroDe(antes, lado);
    return [bordes(antes, w, h), bordes(despues, w, h)] as const;
  };
  const [a0, b0] = nivel(40);
  let mejores: { t: Ajuste; v: number }[] = [];
  for (const escala of [0.7, 0.78, 0.86, 0.93, 1, 1.08, 1.17, 1.28, 1.42])
    for (const giro of [-0.28, -0.14, 0, 0.14, 0.28])
      for (let dx = -0.28; dx <= 0.281; dx += 0.07)
        for (let dy = -0.28; dy <= 0.281; dy += 0.07) {
          const t = { escala, giro, dx, dy };
          mejores.push({ t, v: parecido(a0, b0, t, true) });
        }
  mejores.push({ t: SIN_AJUSTE, v: parecido(a0, b0, SIN_AJUSTE, true) });
  mejores = mejores.sort((p, q) => q.v - p.v).slice(0, 6);
  let paso = 0.04;
  for (const lado of [48, 96, 176]) {
    const [a, b] = nivel(lado);
    mejores = mejores.map(({ t }) => {
      let r = { t, v: parecido(a, b, t) };
      for (let p = paso; p > 0.3 / lado; p /= 2) {
        for (let sigue = true, n = 0; sigue && n < 8; n++) {
          sigue = false;
          for (const [k, q] of [["dx", p], ["dy", p], ["escala", 2 * p], ["giro", 2 * p]] as const)
            for (const signo of [1, -1]) {
              const u = { ...r.t, [k]: r.t[k] + signo * q };
              const v = parecido(a, b, u);
              if (v > r.v + 1e-5) {
                r = { t: u, v };
                sigue = true;
              }
            }
        }
      }
      return r;
    });
    mejores = mejores.sort((p, q) => q.v - p.v).slice(0, lado === 48 ? 2 : 1);
    paso = 3 / lado;
  }
  return { ajuste: mejores[0].t, parecido: Math.max(0, mejores[0].v) };
}

const lineal = Float32Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
const aByte = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const mediana = (v: number[]) => (v.length ? v.sort((a, b) => a - b)[v.length >> 1] : NaN);

/** Empareja la luz de la foto de después con la de antes. Mira la piel de alrededor de las zonas; sin zonas, toda la foto. */
export const emparejarLuz = (antes: Imagen, despues: Imagen, zonas: Zona[]): Imagen => ({ ...despues, d: aplicarLuz(new Uint8ClampedArray(despues.d), factoresLuz(antes, despues, zonas)) });

/** Multiplica la luz de cada color, sobre los mismos puntos que recibe. */
export function aplicarLuz(d: Uint8ClampedArray, factor: number[]) {
  const tabla = factor.map((f) => Uint8ClampedArray.from({ length: 256 }, (_, v) => aByte(Math.min(1, lineal[v] * f))));
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) d[i + k] = tabla[k][d[i + k]];
  return d;
}

export function factoresLuz(antes: Imagen, despues: Imagen, zonas: Zona[]) {
  const usar = zonas.length ? mascaras(antes.w, antes.h, zonas).anillo : null;
  return [0, 1, 2].map((k) => {
    const r: number[] = [];
    for (let i = 0; i < antes.w * antes.h; i += usar ? 1 : 3) {
      if ((usar && !usar[i]) || !antes.d[i * 4 + 3] || !despues.d[i * 4 + 3]) continue;
      const [a, d] = [lineal[antes.d[i * 4 + k]], lineal[despues.d[i * 4 + k]]];
      if (a > 0.01 && d > 0.01 && a < 0.97 && d < 0.97) r.push(a / d);
    }
    const m = mediana(r);
    return Number.isFinite(m) ? Math.min(4, Math.max(0.25, m)) : 1;
  });
}

/** Qué puntos están dentro de cada zona (1, 2…) y cuáles forman la piel de referencia a su alrededor. */
function mascaras(w: number, h: number, zonas: Zona[]) {
  const dentro = new Uint8Array(w * h);
  const anillo = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      zonas.forEach((z, n) => {
        const r = Math.hypot(((x + 0.5) / w - z.x) / z.rx, ((y + 0.5) / h - z.y) / z.ry);
        if (r <= 1) dentro[y * w + x] = n + 1;
        else if (r > 1.12 && r <= 1.6) anillo[y * w + x] = n + 1;
      });
    }
  for (let i = 0; i < anillo.length; i++) if (dentro[i]) anillo[i] = 0;
  return { dentro, anillo };
}

/** Claridad (L*) y rojez (a*) de cada punto, con un suavizado corto. */
function piel(f: Imagen) {
  const { w, h } = f;
  const L = new Float32Array(w * h);
  const A = new Float32Array(w * h);
  const raiz = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let [r, g, b, n] = [0, 0, 0, 0];
      for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++)
        for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) {
          const o = (j * w + i) * 4;
          if (!f.d[o + 3]) continue;
          r += lineal[f.d[o]];
          g += lineal[f.d[o + 1]];
          b += lineal[f.d[o + 2]];
          n++;
        }
      const o = y * w + x;
      if (!n || !f.d[o * 4 + 3]) {
        L[o] = NaN;
        continue;
      }
      const X = raiz((0.4124 * r + 0.3576 * g + 0.1805 * b) / n / 0.9505);
      const Y = raiz((0.2126 * r + 0.7152 * g + 0.0722 * b) / n);
      L[o] = 116 * Y - 16;
      A[o] = 500 * (X - Y);
    }
  return { L, A };
}

/** `area`: % de la zona que se distingue. `tono`: cuánto se distingue. `carga`: las dos cosas juntas. */
export type Lectura = { area: number; tono: number; carga: number };

export const calcularCambio = (a: Lectura, d: Lectura, modo: Modo) => (a.area < 3 || a.carga < SENAL[modo] ? null : 100 * (1 - d.carga / a.carga));
export type Medida = {
  antes: Lectura;
  despues: Lectura;
  /** Cuánto menos se distingue, en porcentaje: positivo es mejoría. `null` si antes no se distinguía nada que medir. */
  cambio: number | null;
  avisos: string[];
  /** Puntos que cuentan como mancha en cada foto, para mostrarlos encima. */
  marcas: { antes: Uint8Array; despues: Uint8Array };
};

/** Lado del cuadro con el que se mide. */
export const LADO_MEDIDA = 420;

/**
 * Compara las zonas en las dos fotos. Primero se empareja la luz y luego cada foto se mide contra SU propia piel de
 * alrededor: una foto más oscura o más amarilla no se confunde con una mejoría. El límite para contar un punto como mancha es el mismo en las dos.
 */
export function medir(antes: Imagen, despues: Imagen, zonas: Zona[], modo: Modo): Medida | { error: string } {
  if (!zonas.length) return { error: "Marca primero la zona." };
  const { w, h } = antes;
  const m = mascaras(w, h, zonas);
  const claridad = (f: Imagen) => {
    const { L } = piel(f);
    return mediana([...L].filter((v, i) => m.anillo[i] && !Number.isNaN(v)));
  };
  const saltoLuz = Math.abs(claridad(antes) - claridad(despues));
  if (saltoLuz > 25) return { error: "La luz de las dos fotos es demasiado distinta para medir. Toma otra con luz parecida a la primera." };
  const fotos = [antes, emparejarLuz(antes, despues, zonas)].map((f) => {
    const { L, A } = piel(f);
    const valor = modo === "mancha" ? L : A;
    const marca = new Uint8Array(w * h);
    const dif = new Float32Array(w * h);
    let [ruido, desnivel] = [0, 0];
    for (let n = 1; n <= zonas.length; n++) {
      const anillo: number[] = [];
      for (let i = 0; i < valor.length; i++) if (m.anillo[i] === n && !Number.isNaN(L[i])) anillo.push(i);
      if (anillo.length < 60) return null;
      // Lo que no es piel (cabello, fondo, ropa) queda lejos del valor central y se descarta.
      let [cl, ca] = [mediana(anillo.map((i) => L[i])), mediana(anillo.map((i) => A[i]))];
      let buenos = anillo;
      for (const lejos of [16, 9]) {
        const cerca = anillo.filter((i) => Math.hypot(L[i] - cl, A[i] - ca) < lejos);
        if (cerca.length < anillo.length / 4) break;
        buenos = cerca;
        [cl, ca] = [mediana(cerca.map((i) => L[i])), mediana(cerca.map((i) => A[i]))];
      }
      const ref = modo === "mancha" ? cl : ca;
      ruido = Math.max(ruido, 1.48 * mediana(buenos.map((i) => Math.abs(valor[i] - ref))));
      const z = zonas[n - 1];
      const lado = (f2: (i: number) => boolean) => mediana(buenos.filter(f2).map((i) => L[i]));
      const [iz, de, ar, ab] = [lado((i) => (i % w) / w < z.x), lado((i) => (i % w) / w >= z.x), lado((i) => Math.floor(i / w) / h < z.y), lado((i) => Math.floor(i / w) / h >= z.y)];
      desnivel = Math.max(desnivel, Math.abs(iz - de) || 0, Math.abs(ar - ab) || 0);
      for (let i = 0; i < valor.length; i++) if (m.dentro[i] === n) dif[i] = Number.isNaN(L[i]) ? NaN : modo === "mancha" ? ref - valor[i] : valor[i] - ref;
    }
    let [fino, k] = [0, 0];
    for (let i = w + 1; i < L.length - w - 1; i++)
      if (m.anillo[i]) {
        const q = 4 * L[i] - L[i - 1] - L[i + 1] - L[i - w] - L[i + w];
        if (!Number.isNaN(q)) {
          fino += Math.min(4, Math.abs(q));
          k++;
        }
      }
    return { marca, dif, ruido, desnivel, fino: k ? fino / k : 0 };
  });
  const [a, d] = fotos;
  if (!a || !d) return { error: "La zona es muy pequeña o se sale de la foto. Marca un óvalo más grande, con piel sana alrededor." };
  const limite = Math.min(8, Math.max(modo === "mancha" ? 3 : 2.5, 2.2 * Math.max(a.ruido, d.ruido)));

  // Sólo cuentan los puntos que se ven en las dos fotos.
  let [total, perdidos] = [0, 0];
  const suma = [{ n: 0, s: 0 }, { n: 0, s: 0 }];
  for (let i = 0; i < m.dentro.length; i++) {
    if (!m.dentro[i]) continue;
    if (Number.isNaN(a.dif[i]) || Number.isNaN(d.dif[i])) {
      perdidos++;
      continue;
    }
    total++;
    [a, d].forEach((f, k) => {
      if (f.dif[i] <= limite) return;
      f.marca[i] = 1;
      suma[k].n++;
      suma[k].s += f.dif[i];
    });
  }
  if (perdidos > total * 0.15) return { error: "Parte de la zona no sale en la foto de después. Elige otra foto o marca una zona más pequeña." };
  const leer = ({ n, s }: { n: number; s: number }): Lectura => ({ area: (100 * n) / total, tono: n ? s / n : 0, carga: s / total });
  const [la, ld] = suma.map(leer);
  const cambio = calcularCambio(la, ld, modo);
  const avisos: string[] = [];
  if (saltoLuz > 14) avisos.push("La luz cambió mucho entre las dos fotos.");
  if (Math.max(a.desnivel, d.desnivel) > 7) avisos.push("Hay sombra a un lado de la zona. Con luz pareja la medida es más confiable.");
  if (Math.min(a.fino, d.fino) < 0.4 * Math.max(a.fino, d.fino) && Math.max(a.fino, d.fino) > 0.6) avisos.push("Una de las fotos está más borrosa que la otra.");
  return { antes: la, despues: ld, cambio, avisos, marcas: { antes: a.marca, despues: d.marca } };
}

/** El resultado en una frase. Lo que cabe en el margen de la foto no se presenta como cambio. */
export function resumenCambio(cambio: number | null, modo: Modo) {
  const que = modo === "mancha" ? "La mancha" : "El enrojecimiento";
  if (cambio == null) return "En la foto de antes no se distingue algo que medir en esa zona.";
  if (Math.abs(cambio) < MARGEN[modo]) return "Sin un cambio claro entre las dos fotos.";
  return cambio > 0 ? `${que} se nota ${Math.round(cambio)} % menos.` : `${que} se nota ${Math.round(-cambio)} % más.`;
}
