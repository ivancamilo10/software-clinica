/** Mapa facial: utilidades puras (navegador y servidor). El sistema registra lo que se aplicó; nunca propone dosis. */

export const TIPOS_APLICACION = [
  { v: "toxina", l: "Toxina", unidad: "U", paso: 1, max: 100, inicial: 2 },
  { v: "relleno", l: "Relleno", unidad: "ml", paso: 0.1, max: 10, inicial: 0.1 },
  { v: "bioestimulador", l: "Bioestimulador", unidad: "ml", paso: 0.1, max: 20, inicial: 0.1 },
] as const;
export type TipoAplicacion = (typeof TIPOS_APLICACION)[number]["v"];
export const tipoDe = (v: string) => TIPOS_APLICACION.find((t) => t.v === v) ?? TIPOS_APLICACION[0];

/** Un color por producto, siempre en este orden. */
export const COLORES_PRODUCTO = ["#0f62fe", "#0f766e", "#b45309", "#a21caf"] as const;
export const MAX_PRODUCTOS = COLORES_PRODUCTO.length;
export const MAX_PUNTOS = 150;

export type Producto = { tipo: TipoAplicacion; nombre: string; lote: string; venceEn?: string };
/** Posición y normal sobre el rostro 3D (unidad: media altura de la cabeza). `p` es el índice del producto. */
export type Punto = { x: number; y: number; z: number; n: [number, number, number]; p: number; c: number; zona: string };
export type Contenido = { productos: Producto[]; puntos: Punto[]; nota: string };

type Ancla = [x: number, y: number, z: number, nx: number, ny: number, nz: number];
/** Lados del paciente, no de quien mira: su derecha es x negativa. Las anclas se escriben para el lado izquierdo. */
const BASE: { k: string; l: string; par?: "o" | "a"; en: Ancla[] }[] = [
  { k: "frente", l: "Frente", en: [[0, 0.65, 0.469, -0.02, 0.298, 0.954], [0.2, 0.62, 0.43, 0.49, 0.251, 0.835], [-0.2, 0.62, 0.43, -0.49, 0.251, 0.835]] },
  { k: "entrecejo", l: "Entrecejo", en: [[0, 0.42, 0.503, 0, -0.105, 0.989], [0.08, 0.42, 0.484, 0.345, -0.4, 0.85], [-0.08, 0.42, 0.484, -0.345, -0.4, 0.85]] },
  { k: "cola_ceja", l: "Cola de ceja", par: "a", en: [[0.27, 0.47, 0.435, 0.562, 0.078, 0.823]] },
  { k: "patas_gallo", l: "Patas de gallo", par: "o", en: [[0.35, 0.34, 0.321, 0.766, -0.173, 0.619]] },
  { k: "sien", l: "Sien", par: "a", en: [[0.42, 0.47, 0.163, 0.953, 0.02, 0.302]] },
  { k: "ojera", l: "Ojera", par: "a", en: [[0.17, 0.27, 0.432, 0.14, 0.073, 0.987]] },
  { k: "nariz", l: "Nariz", en: [[0, 0.3, 0.544, 0, 0.4, 0.916], [0, 0.18, 0.639, 0, 0.3, 0.954], [0.06, 0.28, 0.495, 0.7, 0.3, 0.65], [-0.06, 0.28, 0.495, -0.7, 0.3, 0.65]] },
  { k: "pomulo", l: "Pómulo", par: "o", en: [[0.3, 0.2, 0.407, 0.535, 0.199, 0.821]] },
  { k: "mejilla", l: "Mejilla", par: "a", en: [[0.28, 0.05, 0.425, 0.705, -0.141, 0.695]] },
  { k: "surco", l: "Surco nasogeniano", par: "o", en: [[0.17, 0.07, 0.476, 0.164, 0.07, 0.984]] },
  { k: "labio_sup", l: "Labio superior", en: [[0, 0, 0.568, 0, 0.382, 0.924], [0.08, 0, 0.544, 0.54, 0.257, 0.801], [-0.08, 0, 0.544, -0.54, 0.257, 0.801]] },
  { k: "labio_inf", l: "Labio inferior", en: [[0, -0.1, 0.558, 0, 0.095, 0.995], [0.08, -0.1, 0.535, 0.548, -0.184, 0.816], [-0.08, -0.1, 0.535, -0.548, -0.184, 0.816]] },
  { k: "comisura", l: "Comisura", par: "a", en: [[0.17, -0.06, 0.465, 0.171, -0.432, 0.886]] },
  { k: "masetero", l: "Masetero", par: "o", en: [[0.36, -0.03, 0.266, 0.908, -0.204, 0.365]] },
  { k: "mandibula", l: "Línea mandibular", par: "a", en: [[0.28, -0.19, 0.298, 0.801, -0.498, 0.333]] },
  { k: "menton", l: "Mentón", en: [[0, -0.24, 0.523, 0, -0.03, 0.999], [0.08, -0.24, 0.502, 0.487, -0.053, 0.872], [-0.08, -0.24, 0.502, -0.487, -0.053, 0.872]] },
  { k: "cuello", l: "Cuello", en: [[0, -0.5, 0.14, 0, -0.364, 0.931], [0.17, -0.5, 0.069, 0.484, -0.101, 0.869], [-0.17, -0.5, 0.069, -0.484, -0.101, 0.869]] },
];
const PLURAL = new Set(["patas_gallo"]);

export const ZONAS_FACIALES: { k: string; l: string; en: Ancla[] }[] = BASE.flatMap((z) => {
  if (!z.par) return [{ k: z.k, l: z.l, en: z.en }];
  const lado = (nombre: "derech" | "izquierd") => (PLURAL.has(z.k) ? `lado ${nombre}o` : `${nombre}${z.par}`);
  return [
    { k: `${z.k}_der`, l: `${z.l}${PLURAL.has(z.k) ? "," : ""} ${lado("derech")}`, en: z.en.map(([x, y, w, a, b, c]) => [-x, y, w, -a, b, c] as Ancla) },
    { k: `${z.k}_izq`, l: `${z.l}${PLURAL.has(z.k) ? "," : ""} ${lado("izquierd")}`, en: z.en },
  ];
});

export const nombreZonaFacial = (k: string) => ZONAS_FACIALES.find((z) => z.k === k)?.l ?? k;

/** Zona más cercana al punto tocado. Se puede corregir a mano. */
export function zonaCercana(x: number, y: number, z: number) {
  let mejor = ZONAS_FACIALES[0].k;
  let d = Infinity;
  for (const zona of ZONAS_FACIALES)
    for (const [a, b, c] of zona.en) {
      const n = (a - x) ** 2 + (b - y) ** 2 + (c - z) ** 2;
      if (n < d) [d, mejor] = [n, zona.k];
    }
  return mejor;
}

/** Evita 0.1 + 0.2 = 0.30000000000000004 en las cantidades. */
export const redondear = (n: number) => Math.round(n * 100) / 100;
export const fmtCantidad = (n: number, tipo: string) => `${redondear(n).toLocaleString("es-CO", { maximumFractionDigits: 2 })} ${tipoDe(tipo).unidad}`;

/** Cuánto se aplicó de cada producto, en total y por zona. */
export function totales(c: Pick<Contenido, "productos" | "puntos">) {
  return c.productos.map((producto, i) => {
    const suyos = c.puntos.filter((q) => q.p === i);
    const zonas = new Map<string, { puntos: number; total: number }>();
    for (const q of suyos) {
      const z = zonas.get(q.zona) ?? { puntos: 0, total: 0 };
      zonas.set(q.zona, { puntos: z.puntos + 1, total: redondear(z.total + q.c) });
    }
    return { producto, color: COLORES_PRODUCTO[i], total: redondear(suyos.reduce((s, q) => s + q.c, 0)), zonas: [...zonas].map(([k, v]) => ({ zona: nombreZonaFacial(k), ...v })) };
  });
}

/** Vistas fijas del rostro (para la ficha, la impresión y el PDF). Cubren 1,3 × 1,73 unidades del modelo. */
export const VISTAS = [
  { k: "derecha", l: "Lado derecho", grados: -60, img: "/modelos/rostro-derecha-1.jpg" },
  { k: "frente", l: "De frente", grados: 0, img: "/modelos/rostro-frente-1.jpg" },
  { k: "izquierda", l: "Lado izquierdo", grados: 60, img: "/modelos/rostro-izquierda-1.jpg" },
] as const;
export const VISTA = { ancho: 1.3, alto: 1.73, arriba: 1.05 };

/** Reparte los puntos en la vista donde mejor se ven, con su lugar en ella (0 a 1 desde arriba a la izquierda). */
export function enVistas<T extends Pick<Punto, "x" | "y" | "z" | "n">>(puntos: T[]) {
  return VISTAS.map((v) => {
    const a = (v.grados * Math.PI) / 180;
    return {
      ...v,
      puntos: puntos
        .filter((q) => {
          const giro = (Math.atan2(q.n[0], q.n[2]) * 180) / Math.PI;
          return v.k === (giro < -42 ? "derecha" : giro > 42 ? "izquierda" : "frente");
        })
        .map((q) => ({ q, u: (q.x * Math.cos(a) - q.z * Math.sin(a)) / VISTA.ancho + 0.5, v: (VISTA.arriba - q.y) / VISTA.alto })),
    };
  });
}
