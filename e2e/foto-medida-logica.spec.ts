import { join } from "node:path";
import { expect, test } from "@playwright/test";
import sharp, { type Sharp } from "sharp";
import { alinear, calcularCambio, cuadroDe, dibujar, LADO_MEDIDA, medir, PARECIDO_MINIMO, resumenCambio, type Imagen, type Zona } from "../src/lib/foto-medida";

/** Se mide con las ilustraciones de ejemplo, cambiándoles encuadre y luz como pasa entre una consulta y otra. */
const archivo = (n: string) => join(process.cwd(), "scripts", "ejemplo", `${n}.jpg`);
const MEJILLAS: Zona[] = [{ x: 0.4, y: 0.55, rx: 0.085, ry: 0.09 }, { x: 0.6, y: 0.55, rx: 0.085, ry: 0.09 }];
const leer = async (s: Sharp): Promise<Imagen> => {
  const { data, info } = await sharp(await s.jpeg({ quality: 85 }).toBuffer()).resize(1000, 1000, { fit: "inside", withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, d: new Uint8ClampedArray(data) };
};
const comparar = async (otra: Sharp) => {
  const [a, b] = [await leer(sharp(archivo("antes"))), await leer(otra)];
  const { ajuste, parecido } = alinear(a, b);
  const c = cuadroDe(a, LADO_MEDIDA);
  return { parecido, ajuste, r: medir(dibujar(a, c.w, c.h), dibujar(b, c.w, c.h, ajuste), MEJILLAS, "mancha") };
};
const cambio = (r: Awaited<ReturnType<typeof comparar>>["r"]) => ("error" in r ? r.error : r.cambio!);

test("la misma foto con otro encuadre y otra luz no se presenta como un cambio", async () => {
  const girada = sharp(await sharp(archivo("antes")).rotate(6, { background: "#dde4ec" }).toBuffer()).linear(0.85, 0);
  const cerca = sharp(archivo("antes")).extract({ left: 120, top: 45, width: 960, height: 720 }).linear([1.06, 1, 0.85], [0, 0, 0]);
  for (const foto of [girada, cerca]) {
    const { parecido, r } = await comparar(foto);
    expect(parecido).toBeGreaterThan(0.8);
    expect(Math.abs(Number(cambio(r)))).toBeLessThan(6);
    expect(resumenCambio(Number(cambio(r)), "mancha")).toBe("Sin un cambio claro entre las dos fotos.");
  }
});

test("la mancha que aclaró se mide igual aunque la foto quede girada y oscura", async () => {
  const derecha = Number(cambio((await comparar(sharp(archivo("despues")))).r));
  const torcida = Number(cambio((await comparar(sharp(await sharp(archivo("despues")).rotate(-7, { background: "#dde4ec" }).toBuffer()).linear(0.8, 0))).r));
  expect(derecha).toBeGreaterThan(70);
  expect(Math.abs(derecha - torcida)).toBeLessThan(5);
  expect(resumenCambio(derecha, "mancha")).toMatch(/^La mancha se nota \d+ % menos\.$/);
});

test("lo que no se puede medir se dice, no se inventa", async () => {
  const ajena = await leer(sharp({ create: { width: 900, height: 700, channels: 3, background: "#caa" } }).composite([{ input: Buffer.from('<svg width="900" height="700"><path d="M50 650 L450 60 L860 620 Z" fill="#533"/></svg>') }]));
  expect(alinear(await leer(sharp(archivo("antes"))), ajena).parecido).toBeLessThan(PARECIDO_MINIMO);
  expect(cambio((await comparar(sharp(archivo("antes")).linear(0.45, 0))).r)).toContain("demasiado distinta");
  const limpia = { area: 1, tono: 3, carga: 0.03 };
  expect(calcularCambio(limpia, limpia, "mancha")).toBeNull();
  expect(resumenCambio(null, "rojo")).toContain("no se distingue");
  expect(resumenCambio(-40, "rojo")).toBe("El enrojecimiento se nota 40 % más.");
});
