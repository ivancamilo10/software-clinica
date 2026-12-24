/**
 * Motor del cuerpo 3D. Va en un archivo aparte para que el navegador lo descargue sólo al abrir la ficha.
 * Dibuja únicamente cuando algo cambia: con la pantalla quieta no gasta batería.
 */
import { BufferAttribute, BufferGeometry, Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from "three";
import { ZONAS } from "@/lib/dermatologia-zonas";

export type Cuerpo = ReturnType<typeof montar>;
type Al = { tocar: (zona: string) => void; dibujar: () => void };

const MODELO = "/modelos/cuerpo-1.bin";
const LEJOS = 6;
const CERCA = 1;
const COLOR = { piel: new Color("#ecd6c8"), conLesion: new Color("#a9caff"), sobre: new Color("#dbe8ff"), elegida: new Color("#3f82ff") };
const entre = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

/** Formato propio: nº de vértices, nº de índices, posiciones (enteros de 16 bits), índices y la zona de cada vértice (posición en ZONAS). */
async function leerModelo() {
  const r = await fetch(MODELO);
  if (!r.ok) throw new Error("No se pudo descargar el cuerpo.");
  const b = await r.arrayBuffer();
  const [n, m] = new Uint32Array(b, 0, 2);
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(Float32Array.from(new Int16Array(b, 8, n * 3), (v) => v / 30000), 3));
  g.setAttribute("color", new BufferAttribute(new Float32Array(n * 3), 3));
  g.setIndex(new BufferAttribute(new Uint16Array(b, 8 + n * 6, m), 1));
  g.computeVertexNormals();
  return { g, zonas: new Uint8Array(b, 8 + n * 6 + m * 2, n) };
}

type Ancla = { p: Vector3; n: Vector3 };
type Lugar = { centro: Vector3; radio: number; giro: number | null; anclas: Ancla[] };

/** Centro, tamaño, lado al que mira y puntos de la piel (delante y detrás) de cada zona. */
function lugares(g: BufferGeometry, zonas: Uint8Array): Lugar[] {
  const pos = g.getAttribute("position");
  const nor = g.getAttribute("normal");
  return ZONAS.map(({ k }, z) => {
    const v: Ancla[] = [];
    for (let i = 0; i < zonas.length; i++) if (zonas[i] === z) v.push({ p: new Vector3().fromBufferAttribute(pos, i), n: new Vector3().fromBufferAttribute(nor, i) });
    const centro = v.reduce((s, a) => s.add(a.p), new Vector3()).divideScalar(v.length || 1);
    const normal = v.reduce((s, a) => s.add(a.n), new Vector3()).divideScalar(v.length || 1);
    const radio = v.reduce((m, a) => Math.max(m, a.p.distanceTo(centro)), 0);
    const cerca = (lado: 1 | -1) => v.filter((a) => a.n.z * lado > 0.45).sort((a, b) => Math.hypot(a.p.x - centro.x, a.p.y - centro.y) - Math.hypot(b.p.x - centro.x, b.p.y - centro.y))[0];
    // Una zona que rodea el brazo o la pierna no mira a ningún lado: se deja la vista como esté. La axila de lado la tapa el brazo.
    const mira = Math.hypot(normal.x, normal.z) > 0.3;
    return { centro, radio, giro: k.startsWith("axila") ? 0 : mira ? Math.atan2(normal.x, normal.z) : null, anclas: [cerca(1), cerca(-1)].filter(Boolean) };
  });
}

export async function crearCuerpo(lienzo: HTMLCanvasElement, al: Al) {
  const { g, zonas } = await leerModelo();
  return montar(lienzo, g, zonas, al);
}

function montar(lienzo: HTMLCanvasElement, geometria: BufferGeometry, zonas: Uint8Array, al: Al) {
  const render = new WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
  const escena = new Scene();
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.66 });
  const malla = new Mesh(geometria, material);
  const camara = new PerspectiveCamera(22, 1, 0.1, 12);
  const principal = new DirectionalLight("#fff4ec", 1.9);
  const relleno = new DirectionalLight("#dfeaff", 0.8);
  escena.add(malla, new HemisphereLight("#ffffff", "#c9b8b0", 1.7), principal, relleno);
  const sitios = lugares(geometria, zonas);
  const indice = new Map(ZONAS.map((z, i) => [z.k, i]));

  /* Colores: se pintan sobre los vértices, sin texturas que descargar. */
  let elegida = -1;
  let sobre = -1;
  let conLesion = new Set<number>();
  const triangulos = geometria.getIndex()!.array;
  const vecinos = new Float32Array(zonas.length);
  for (const i of triangulos) vecinos[i] += 2;
  const colorear = () => {
    const c = geometria.getAttribute("color");
    const a = c.array as Float32Array;
    for (let i = 0; i < zonas.length; i++) {
      const z = zonas[i];
      const k = z === elegida ? COLOR.elegida : z === sobre ? COLOR.sobre : conLesion.has(z) ? COLOR.conLesion : COLOR.piel;
      c.setXYZ(i, k.r, k.g, k.b);
    }
    // Cada vértice se promedia con sus vecinos: el borde de la zona queda difuminado y no dentado.
    for (let vuelta = 0; vuelta < 3; vuelta++) {
      const suma = new Float32Array(a.length);
      for (let t = 0; t < triangulos.length; t += 3)
        for (let k = 0; k < 3; k++) {
          const [p, q, r] = [triangulos[t] * 3 + k, triangulos[t + 1] * 3 + k, triangulos[t + 2] * 3 + k];
          suma[p] += a[q] + a[r];
          suma[q] += a[p] + a[r];
          suma[r] += a[p] + a[q];
        }
      for (let i = 0; i < a.length; i++) a[i] = (a[i] + suma[i] / (vecinos[(i / 3) | 0] || 1)) / 2;
    }
    c.needsUpdate = true;
    pedir();
  };

  let giro = 0;
  let distancia = LEJOS;
  const centro = new Vector3(0, -0.1, 0); // deja aire abajo para los botones
  const mira = centro.clone();
  let destino: { giro: number; distancia: number; mira: Vector3 } | null = null;
  let cuadro = 0;
  let vivo = true;

  const encuadrar = () => {
    camara.position.set(mira.x + Math.sin(giro) * distancia, mira.y, mira.z + Math.cos(giro) * distancia);
    camara.lookAt(mira);
    camara.updateMatrixWorld();
  };
  const llegar = () => {
    if (!destino) return;
    ({ giro, distancia } = destino);
    mira.copy(destino.mira);
    destino = null;
  };
  const pintar = () => {
    cuadro = 0;
    if (!vivo) return;
    if (destino) {
      giro += (destino.giro - giro) * 0.2;
      distancia += (destino.distancia - distancia) * 0.2;
      mira.lerp(destino.mira, 0.2);
      if (Math.abs(destino.giro - giro) + Math.abs(destino.distancia - distancia) + mira.distanceTo(destino.mira) < 0.005) llegar();
    }
    encuadrar();
    // La luz acompaña a quien mira: ningún lado queda en sombra.
    principal.position.set(Math.sin(giro - 0.7) * 3, 2, Math.cos(giro - 0.7) * 3);
    relleno.position.set(Math.sin(giro + 1) * 3, 0.4, Math.cos(giro + 1) * 3);
    render.render(escena, camara);
    al.dibujar();
    if (destino) pedir();
  };
  const pedir = () => {
    if (!cuadro && vivo) cuadro = requestAnimationFrame(pintar);
  };

  const medir = () => {
    const { clientWidth: w, clientHeight: h } = lienzo;
    if (!w || !h) return;
    render.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    render.setSize(w, h, false);
    camara.aspect = w / h;
    camara.updateProjectionMatrix();
    pedir();
  };
  const observador = new ResizeObserver(medir);
  observador.observe(lienzo);

  const rayo = new Raycaster();
  const v = new Vector3();
  /** Zona bajo el dedo: la del vértice más cercano de la cara tocada. */
  const zonaEn = (e: PointerEvent) => {
    const r = lienzo.getBoundingClientRect();
    encuadrar(); // en un equipo lento el toque puede llegar antes del primer dibujo
    rayo.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camara);
    const h = rayo.intersectObject(malla)[0];
    if (!h?.face) return -1;
    const pos = geometria.getAttribute("position");
    const { a, b, c } = h.face;
    const d = (i: number) => v.fromBufferAttribute(pos, i).distanceToSquared(h.point);
    return zonas[[a, b, c].reduce((x, y) => (d(y) < d(x) ? y : x))];
  };
  const realzar = (z: number) => {
    if (z === sobre) return;
    sobre = z;
    lienzo.style.cursor = z < 0 ? "grab" : "pointer";
    colorear();
  };

  /* Arrastrar gira, un toque corto elige la zona y dos dedos acercan. */
  const dedos = new Map<number, { x: number; y: number }>();
  let movido = 0;
  let pinza = 0;
  const separacion = () => {
    const [a, b] = [...dedos.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const bajar = (e: PointerEvent) => {
    if (e.button > 0) return;
    lienzo.setPointerCapture(e.pointerId);
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.size === 1) movido = 0;
    if (dedos.size === 2) {
      movido = 99;
      pinza = separacion();
    }
  };
  const mover = (e: PointerEvent) => {
    const antes = dedos.get(e.pointerId);
    if (!antes) {
      if (e.pointerType === "mouse") realzar(zonaEn(e));
      return;
    }
    const dx = e.clientX - antes.x;
    movido += Math.hypot(dx, e.clientY - antes.y);
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.size === 2) {
      const s = separacion();
      if (pinza && s) distancia = entre(distancia * (pinza / s), CERCA, LEJOS);
      pinza = s;
      destino = null;
      return pedir();
    }
    if (movido < 7) return;
    destino = null;
    giro -= dx * 0.011;
    pedir();
  };
  const soltar = (e: PointerEvent) => {
    if (!dedos.delete(e.pointerId) || e.type === "pointercancel" || movido >= 7) return;
    const z = zonaEn(e);
    if (z >= 0) al.tocar(ZONAS[z].k);
  };
  const salir = () => realzar(-1);
  const rueda = (e: WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return; // la rueda sola sigue bajando la página
    e.preventDefault();
    destino = null;
    distancia = entre(distancia * (1 + e.deltaY * 0.004), CERCA, LEJOS);
    pedir();
  };
  lienzo.addEventListener("pointerdown", bajar);
  lienzo.addEventListener("pointermove", mover);
  lienzo.addEventListener("pointerup", soltar);
  lienzo.addEventListener("pointercancel", soltar);
  lienzo.addEventListener("pointerleave", salir);
  lienzo.addEventListener("wheel", rueda, { passive: false });
  colorear();
  medir();

  const sinAnimar = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ir = (d: Partial<{ giro: number; distancia: number; mira: Vector3 }>) => {
    destino = { giro, distancia, mira: mira.clone(), ...(destino ?? {}), ...d };
    // Por el camino corto, aunque se le hayan dado varias vueltas.
    destino.giro = giro + Math.atan2(Math.sin(destino.giro - giro), Math.cos(destino.giro - giro));
    if (sinAnimar) llegar();
    pedir();
  };

  return {
    pintarZonas(zona: string, lesiones: string[]) {
      elegida = indice.get(zona) ?? -1;
      conLesion = new Set(lesiones.map((k) => indice.get(k) ?? -1));
      colorear();
    },
    mirar: (lado: "frente" | "espalda") => ir({ giro: lado === "frente" ? 0 : Math.PI, distancia: LEJOS, mira: centro }),
    /** Gira y se acerca a una zona. */
    enfocar(zona: string) {
      const s = sitios[indice.get(zona) ?? -1];
      if (!s) return;
      ir({ mira: s.centro.clone(), distancia: entre(s.radio * 7.5, 1.3, LEJOS), ...(s.giro === null ? {} : { giro: s.giro }) });
    },
    acercar(pasos: number) {
      const d = entre((destino?.distancia ?? distancia) * (pasos > 0 ? 0.7 : 1 / 0.7), CERCA, LEJOS);
      const s = sitios[elegida];
      // Al acercar va hacia la zona elegida (o la cabeza y el pecho); al alejar del todo, vuelve al cuerpo entero.
      ir({ distancia: d, mira: d >= LEJOS ? centro : pasos > 0 ? (s?.centro.clone() ?? new Vector3(0, 0.6, 0)) : (destino?.mira ?? mira.clone()) });
    },
    /** Lugar de una zona en el lienzo, en píxeles; `null` si queda del otro lado. */
    ubicar(zona: string) {
      const s = sitios[indice.get(zona) ?? -1];
      const a = s?.anclas.map((x) => ({ x, de: camara.position.clone().sub(x.p).normalize().dot(x.n) })).sort((p, q) => q.de - p.de)[0];
      if (!a || a.de < 0.15) return null;
      v.copy(a.x.p).project(camara);
      return { x: ((v.x + 1) / 2) * lienzo.clientWidth, y: ((1 - v.y) / 2) * lienzo.clientHeight };
    },
    destruir() {
      vivo = false;
      cancelAnimationFrame(cuadro);
      observador.disconnect();
      lienzo.removeEventListener("pointerdown", bajar);
      lienzo.removeEventListener("pointermove", mover);
      lienzo.removeEventListener("pointerup", soltar);
      lienzo.removeEventListener("pointercancel", soltar);
      lienzo.removeEventListener("pointerleave", salir);
      lienzo.removeEventListener("wheel", rueda);
      geometria.dispose();
      material.dispose();
      render.dispose();
    },
  };
}
