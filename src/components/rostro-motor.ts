/**
 * Motor del rostro 3D. Va en un archivo aparte para que el navegador lo descargue sólo al abrir el mapa.
 * Dibuja únicamente cuando algo cambia: con la pantalla quieta no gasta batería.
 */
import { BufferAttribute, BufferGeometry, DirectionalLight, DoubleSide, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from "three";

type Toque = { x: number; y: number; z: number; n: [number, number, number] };
export type Marca = { x: number; y: number; z: number; n: [number, number, number] };
export type Motor = ReturnType<typeof montar>;

const MODELO = "/modelos/rostro-1.bin";
const LIMITE = { giro: 1.75, cabeceo: 0.6, cerca: 2.3, lejos: 5.1 };
const entre = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

/** Formato propio: nº de vértices, nº de índices, posiciones (enteros de 16 bits) e índices. */
async function leerModelo() {
  const r = await fetch(MODELO);
  if (!r.ok) throw new Error("No se pudo descargar el rostro.");
  const b = await r.arrayBuffer();
  const [n, m] = new Uint32Array(b, 0, 2);
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(Float32Array.from(new Int16Array(b, 8, n * 3), (v) => v / 20000), 3));
  g.setIndex(new BufferAttribute(new Uint16Array(b, 8 + n * 6, m), 1));
  g.computeVertexNormals();
  return g;
}

export async function crearRostro(lienzo: HTMLCanvasElement, al: { tocar: (t: Toque) => void; dibujar: () => void }) {
  const geometria = await leerModelo();
  return montar(lienzo, geometria, al);
}

function montar(lienzo: HTMLCanvasElement, geometria: BufferGeometry, al: { tocar: (t: Toque) => void; dibujar: () => void }) {
  const render = new WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
  const escena = new Scene();
  const material = new MeshStandardMaterial({ color: "#ecd6c8", roughness: 0.62, side: DoubleSide });
  const malla = new Mesh(geometria, material);
  const camara = new PerspectiveCamera(22, 1, 0.5, 12);
  const principal = new DirectionalLight("#fff4ec", 1.9);
  const relleno = new DirectionalLight("#dfeaff", 0.8);
  escena.add(malla, new HemisphereLight("#ffffff", "#c9b8b0", 1.7), principal, relleno);

  let giro = 0;
  let cabeceo = 0;
  let distancia = LIMITE.lejos;
  let destino: { giro: number; cabeceo: number; distancia: number } | null = null;
  let cuadro = 0;
  let vivo = true;
  const v = new Vector3();

  const encuadrar = () => {
    const c = Math.cos(cabeceo);
    camara.position.set(Math.sin(giro) * c * distancia, 0.17 + Math.sin(cabeceo) * distancia, Math.cos(giro) * c * distancia);
    camara.lookAt(0, 0.17, 0);
    camara.updateMatrixWorld();
  };
  const pintar = () => {
    cuadro = 0;
    if (!vivo) return;
    if (destino) {
      giro += (destino.giro - giro) * 0.22;
      cabeceo += (destino.cabeceo - cabeceo) * 0.22;
      distancia += (destino.distancia - distancia) * 0.22;
      if (Math.abs(destino.giro - giro) + Math.abs(destino.cabeceo - cabeceo) + Math.abs(destino.distancia - distancia) < 0.004) {
        ({ giro, cabeceo, distancia } = destino);
        destino = null;
      }
    }
    encuadrar();
    // La luz acompaña a quien mira: ningún lado queda en sombra.
    principal.position.set(Math.sin(giro - 0.6) * 3, 2, Math.cos(giro - 0.6) * 3);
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

  /* Arrastrar gira; un toque corto marca; con dos dedos o la rueda se acerca. */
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
    if (!antes) return;
    const dx = e.clientX - antes.x;
    const dy = e.clientY - antes.y;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    movido += Math.hypot(dx, dy);
    if (dedos.size === 2) {
      const s = separacion();
      if (pinza && s) distancia = entre(distancia * (pinza / s), LIMITE.cerca, LIMITE.lejos);
      pinza = s;
      destino = null;
      return pedir();
    }
    if (movido < 7) return;
    destino = null;
    const k = 0.0032 * distancia;
    giro = entre(giro - dx * k * 0.55, -LIMITE.giro, LIMITE.giro);
    cabeceo = entre(cabeceo + dy * k * 0.45, -LIMITE.cabeceo, LIMITE.cabeceo);
    pedir();
  };
  const rayo = new Raycaster();
  const soltar = (e: PointerEvent) => {
    if (!dedos.delete(e.pointerId) || e.type === "pointercancel" || movido >= 7) return;
    const r = lienzo.getBoundingClientRect();
    encuadrar(); // en un equipo lento el toque puede llegar antes del primer dibujo
    rayo.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camara);
    const h = rayo.intersectObject(malla)[0];
    if (h?.face) al.tocar({ x: h.point.x, y: h.point.y, z: h.point.z, n: [h.face.normal.x, h.face.normal.y, h.face.normal.z] });
  };
  const rueda = (e: WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return; // la rueda sola sigue bajando la página
    e.preventDefault();
    destino = null;
    distancia = entre(distancia * (1 + e.deltaY * 0.004), LIMITE.cerca, LIMITE.lejos);
    pedir();
  };
  lienzo.addEventListener("pointerdown", bajar);
  lienzo.addEventListener("pointermove", mover);
  lienzo.addEventListener("pointerup", soltar);
  lienzo.addEventListener("pointercancel", soltar);
  lienzo.addEventListener("wheel", rueda, { passive: false });
  medir();

  const sinAnimar = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ir = (d: Partial<{ giro: number; cabeceo: number; distancia: number }>) => {
    destino = { giro, cabeceo, distancia, ...(destino ?? {}), ...d };
    if (sinAnimar) {
      ({ giro, cabeceo, distancia } = destino);
      destino = null;
    }
    pedir();
  };

  return {
    mirar: (grados: number) => ir({ giro: (grados * Math.PI) / 180, cabeceo: 0 }),
    acercar: (pasos: number) => ir({ distancia: entre((destino?.distancia ?? distancia) - pasos * 0.8, LIMITE.cerca, LIMITE.lejos) }),
    /** Lugar de un punto en el lienzo, en píxeles; `null` si queda del otro lado de la cara. */
    ubicar(m: Marca) {
      v.set(m.x, m.y, m.z);
      const hacia = camara.position.clone().sub(v).normalize();
      if (hacia.x * m.n[0] + hacia.y * m.n[1] + hacia.z * m.n[2] < 0.08) return null;
      v.project(camara);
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
      lienzo.removeEventListener("wheel", rueda);
      geometria.dispose();
      material.dispose();
      render.dispose();
    },
  };
}
