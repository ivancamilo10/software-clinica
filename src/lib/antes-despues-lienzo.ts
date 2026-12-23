/** Dibuja el antes y después con el logo en un lienzo del navegador. Las fotos no salen del equipo mientras se crea. */

export const FORMATOS = { historia: { w: 1080, h: 1920, foto: 1440, l: "Vertical, para estados e historias" }, cuadrado: { w: 1080, h: 1080, foto: 810, l: "Cuadrado, para el chat o el perfil" } } as const;
export type Formato = keyof typeof FORMATOS;
export type Piezas = { antes: HTMLImageElement; despues: HTMLImageElement; logo: HTMLImageElement; titulo: string; tiempo: string; aviso: boolean; letra: string };

export const DURACION = 8000;

const suave = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
/** Qué parte del cuadro muestra el «antes» en cada momento: entero, se descubre el después y termina a la mitad. */
export function corteEn(ms: number) {
  if (ms < 1300) return 1;
  if (ms < 3600) return 1 - suave((ms - 1300) / 2300);
  if (ms < 5000) return 0;
  if (ms < 6300) return 0.5 * suave((ms - 5000) / 1300);
  return 0.5;
}

export const cargarImagen = (src: string) =>
  new Promise<HTMLImageElement>((ok, mal) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => mal(new Error("No se pudo abrir una de las fotos."));
    i.src = src;
  });

/** Llena el recuadro sin deformar, igual que `object-fit: cover`. */
function cubrir(x: CanvasRenderingContext2D, img: HTMLImageElement, dx: number, dy: number, w: number, h: number) {
  const e = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const [sw, sh] = [w / e, h / e];
  x.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, dx, dy, w, h);
}

function etiqueta(x: CanvasRenderingContext2D, p: Piezas, texto: string, lado: "izq" | "der", borde: number, y: number, fondo: string) {
  x.font = `600 38px ${p.letra}`;
  const w = x.measureText(texto).width + 44;
  const izq = lado === "izq" ? borde : borde - w;
  x.fillStyle = fondo;
  x.beginPath();
  x.roundRect(izq, y, w, 68, 14);
  x.fill();
  x.fillStyle = "#ffffff";
  x.fillText(texto, izq + 22, y + 47);
}

function pie(x: CanvasRenderingContext2D, p: Piezas, f: Formato) {
  const { w, h, foto } = FORMATOS[f];
  x.fillStyle = "#ffffff";
  x.fillRect(0, foto, w, h - foto);
  const alto = Math.min(230, h - foto - 60);
  const ancho = (alto * p.logo.naturalWidth) / p.logo.naturalHeight;
  const medio = foto + (h - foto) / 2;
  x.drawImage(p.logo, w - 56 - ancho, medio - alto / 2, ancho, alto);
  // El título se parte en renglones para no pisar el logo.
  const max = w - 56 * 2 - ancho - 40;
  x.font = `600 54px ${p.letra}`;
  const lineas: string[] = [];
  for (const palabra of p.titulo.split(/\s+/)) {
    const prueba = lineas.length ? `${lineas.at(-1)} ${palabra}` : palabra;
    if (lineas.length && x.measureText(prueba).width <= max) lineas[lineas.length - 1] = prueba;
    else lineas.push(palabra);
  }
  const t = lineas.slice(0, 3);
  let y = medio - (t.length * 62 + (p.aviso ? 46 : 0)) / 2 + 48;
  x.fillStyle = "#0f172a";
  for (const l of t) {
    x.fillText(l, 56, y, max);
    y += 62;
  }
  if (p.aviso) {
    x.font = `400 27px ${p.letra}`;
    x.fillStyle = "#475569";
    x.fillText("Los resultados varían en cada persona.", 56, y - 8, max);
  }
}

const rotulo = (p: Piezas) => (p.tiempo === "El mismo día" ? "Después" : `${p.tiempo} después`);

export function dibujarVideo(x: CanvasRenderingContext2D, p: Piezas, f: Formato, ms: number) {
  const { w, foto } = FORMATOS[f];
  const c = corteEn(ms) * w;
  cubrir(x, p.despues, 0, 0, w, foto);
  x.save();
  x.beginPath();
  x.rect(0, 0, c, foto);
  x.clip();
  cubrir(x, p.antes, 0, 0, w, foto);
  x.restore();
  if (c > 0 && c < w) {
    x.fillStyle = "#ffffff";
    x.fillRect(c - 3, 0, 6, foto);
  }
  if (c > w * 0.3) etiqueta(x, p, "Antes", "izq", 40, 40, "#0f172a");
  if (c < w * 0.6) etiqueta(x, p, rotulo(p), "der", w - 40, 40, "#0f62fe");
  pie(x, p, f);
}

/** Imagen fija: una encima de otra en vertical, lado a lado en cuadrado. */
export function dibujarImagen(x: CanvasRenderingContext2D, p: Piezas, f: Formato) {
  const { w, foto } = FORMATOS[f];
  x.fillStyle = "#ffffff";
  x.fillRect(0, 0, w, foto);
  if (f === "historia") {
    cubrir(x, p.antes, 0, 0, w, foto / 2 - 4);
    cubrir(x, p.despues, 0, foto / 2 + 4, w, foto / 2 - 4);
    etiqueta(x, p, "Antes", "izq", 40, 40, "#0f172a");
    etiqueta(x, p, rotulo(p), "izq", 40, foto / 2 + 44, "#0f62fe");
  } else {
    cubrir(x, p.antes, 0, 0, w / 2 - 4, foto);
    cubrir(x, p.despues, w / 2 + 4, 0, w / 2 - 4, foto);
    etiqueta(x, p, "Antes", "izq", 32, 32, "#0f172a");
    etiqueta(x, p, rotulo(p), "der", w - 32, 32, "#0f62fe");
  }
  pie(x, p, f);
}

/** El primer tipo de video que este navegador sabe grabar; MP4 primero, que es el que acepta WhatsApp. */
export const tipoVideo = () => (typeof MediaRecorder === "undefined" ? null : (["video/mp4;codecs=avc1.640028", "video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) ?? null));
