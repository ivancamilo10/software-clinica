import { alinear, aplicarLuz, cuadroDe, dibujar, factoresLuz, haciaFoto, LADO_MEDIDA, PARECIDO_MINIMO, type Imagen } from "./foto-medida";
import { cargarImagen } from "./antes-despues-lienzo";

/** Las dos fotos ya encuadradas para medirlas, y la de después lista para verla encima de la de antes. */
export type ParAjustado = { antes: Imagen; despues: Imagen; url: string };

const LADO_VISTA = 1400;

function leer(img: HTMLImageElement): Imagen {
  const e = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * e);
  c.height = Math.round(img.naturalHeight * e);
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, c.width, c.height);
  return { w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data };
}

/** Todo ocurre en este equipo: las fotos no se envían a ninguna parte y las originales no cambian. */
export async function ajustarPar(srcAntes: string, srcDespues: string): Promise<ParAjustado> {
  const [ia, id] = await Promise.all([cargarImagen(srcAntes), cargarImagen(srcDespues)]);
  const [a, d] = [leer(ia), leer(id)];
  const { ajuste, parecido } = alinear(a, d);
  if (parecido < PARECIDO_MINIMO) throw new Error("No se pudieron emparejar estas dos fotos: son de ángulos o partes muy distintas. Toma la de después con la guía de la cámara.");
  const m = cuadroDe(a, LADO_MEDIDA);
  const antes = dibujar(a, m.w, m.h);
  const despues = dibujar(d, m.w, m.h, ajuste);

  const v = cuadroDe({ ...a, w: ia.naturalWidth, h: ia.naturalHeight }, Math.min(LADO_VISTA, Math.max(ia.naturalWidth, ia.naturalHeight)));
  const c = document.createElement("canvas");
  c.width = v.w;
  c.height = v.h;
  const x = c.getContext("2d")!;
  x.fillStyle = "#0f172a";
  x.fillRect(0, 0, v.w, v.h);
  const t = haciaFoto({ w: id.naturalWidth, h: id.naturalHeight }, v.w, v.h, ajuste);
  x.setTransform(new DOMMatrix([t.a, t.c, t.b, t.d, t.ox, t.oy]).inverse());
  x.imageSmoothingQuality = "high";
  x.drawImage(id, 0, 0);
  const puntos = x.getImageData(0, 0, v.w, v.h);
  aplicarLuz(puntos.data, factoresLuz(antes, despues, []));
  x.putImageData(puntos, 0, 0);
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.92));
  if (!blob) throw new Error("Este equipo no pudo preparar la foto ajustada.");
  return { antes, despues, url: URL.createObjectURL(blob) };
}
