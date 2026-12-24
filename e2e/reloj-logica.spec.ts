import { expect, test } from "@playwright/test";
import { repartir } from "../src/lib/reloj";

test("reloj del día: sólo las citas que se cruzan se reparten el ancho", () => {
  const citas = [{ ini: 540, fin: 600 }, { ini: 480, fin: 510 }, { ini: 570, fin: 630 }, { ini: 600, fin: 640 }, { ini: 640, fin: 670 }];
  expect(repartir(citas).map((c) => [c.ini, c.carril, c.carriles])).toEqual([[480, 0, 1], [540, 0, 2], [570, 1, 2], [600, 0, 2], [640, 0, 1]]);
  expect(repartir([])).toEqual([]);
});
