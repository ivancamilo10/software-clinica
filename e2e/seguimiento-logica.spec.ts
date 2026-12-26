import { expect, test } from "@playwright/test";
import { enVoz, fraseDelDia, paraOir, saludoHablado, type Pendiente } from "../src/lib/manana-texto";
import { contactoQueToca, leerDias } from "../src/lib/seguimiento-reglas";

test("seguimiento: los días se escriben como se habla y lo raro se rechaza", () => {
  expect([leerDias("1, 7, 30"), leerDias("7 y 1"), leerDias("7,7"), leerDias("")]).toEqual([[1, 7, 30], [1, 7], [7], []]);
  expect([leerDias("mañana"), leerDias("0"), leerDias("400"), leerDias("1.5")]).toEqual([null, null, null, null]);
});

test("seguimiento: toca el contacto más reciente y uno viejo ya no se manda", () => {
  expect([0, 1, 3, 5, 6, 7, 11, 12].map((d) => contactoQueToca([1, 7], d))).toEqual([null, 1, 1, 1, null, 7, 7, null]);
});

test("resumen del día: frases claras y sin nombres", () => {
  const d = { citas: 7, porAtender: 7, primera: "08:00", ultima: "17:00", nuevos: 2 };
  expect(fraseDelDia(d)).toBe("Hoy tienes 7 citas, de 08:00 a 17:00. 2 personas vienen por primera vez.");
  expect(fraseDelDia({ ...d, citas: 1, porAtender: 1, nuevos: 0 })).toBe("Hoy tienes una cita, a las 08:00.");
  expect(fraseDelDia({ ...d, porAtender: 0 })).toBe("Ya pasaron las 7 citas de hoy.");
  const p: Pendiente = { clave: "x", n: 3, uno: "Una hora libre", varios: "Hay # horas libres", href: "/" };
  expect(enVoz(d, [p])).toContain("Hay 3 horas libres.");
  expect(enVoz(d, [{ ...p, n: 1 }])).toContain("Una hora libre.");
});

test("lo que se oye: horas dichas como se habla y saludo con el título", () => {
  expect(paraOir("Hoy tienes 2 citas, de 08:00 a 17:30.")).toBe("Hoy tienes 2 citas, de 8 de la mañana a 5 y media de la tarde.");
  expect(paraOir("Hoy tienes una cita, a las 13:15.")).toBe("Hoy tienes una cita, a la 1 y cuarto de la tarde.");
  expect(paraOir("a las 12:00")).toBe("a las 12 del día");
  expect(saludoHablado("Dra. Angélica Gnecco", 8)).toBe("¡Buenos días, doctora Angélica!");
  expect(saludoHablado("Administración", 20)).toBe("¡Buenas noches!");
});
