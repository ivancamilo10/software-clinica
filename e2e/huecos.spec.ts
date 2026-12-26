import { expect, test } from "@playwright/test";
import { documentoUnico, FESTIVOS, idProfesional, ingresar, proximoDiaHabil, registrarPaciente, reservarPrimerHueco } from "./ayudas";

test.use({ actionTimeout: 10_000 });

test("una cita cancelada se ofrece a quien quería venir antes, y al darle la hora se mueve su cita", async ({ page }) => {
  await ingresar(page, "recepcion");
  const n = documentoUnico();
  const cancela = await registrarPaciente(page, { nombres: "Clemencia", apellidos: `Cancela ${n.slice(-4)}`, documento: `${n}1` });
  const espera = await registrarPaciente(page, { nombres: "Esperanza", apellidos: `Antes ${n.slice(-4)}`, documento: `${n}2` });
  const hazem = await idProfesional(page, "Hazem");
  const pronto = proximoDiaHabil(4, FESTIVOS);
  const lejos = proximoDiaHabil(16, FESTIVOS);
  const valor = await reservarPrimerHueco(page, hazem, pronto, cancela);
  await reservarPrimerHueco(page, hazem, lejos, espera);

  // Quiere venir antes
  await page.goto("/huecos");
  await page.getByRole("main").getByRole("combobox").first().fill(`Antes ${n.slice(-4)}`);
  await page.getByRole("main").getByRole("option", { name: /Esperanza/ }).click();
  await page.getByLabel("Nota").fill("sólo en las mañanas");
  await page.getByRole("button", { name: "Anotar" }).click();
  await expect(page.getByRole("button", { name: /Quitar a Esperanza/ })).toBeVisible();

  // Alguien cancela: la agenda avisa y el hueco trae a Esperanza de primera
  await page.goto(`/agenda?fecha=${pronto}&vista=lista&profesional=todos`);
  await page.getByRole("listitem").filter({ hasText: "Clemencia" }).getByRole("button", { name: "Cancelar" }).click();
  await page.goto(`/agenda?fecha=${pronto}`);
  await page.getByRole("link", { name: /Se liber(ó|aron)/ }).click();
  const hueco = page.getByRole("article").filter({ hasText: "sólo en las mañanas" }).filter({ has: page.getByRole("heading", { name: new RegExp(`, ${Number(pronto.slice(8))} de .* a las ${valor.slice(11)}$`) }) });
  const primera = hueco.getByRole("listitem").first();
  await expect(primera).toContainText("Esperanza");
  await expect(primera).toContainText("Pidió venir antes: sólo en las mañanas");

  // Darle la hora: el formulario ya trae a la persona y la hora elegida
  await primera.getByRole("link", { name: "Darle la hora" }).click();
  await expect(page.getByRole("heading", { name: "Reprogramar cita" })).toBeVisible();
  await expect(page.locator(`input[value="${valor}"]`)).toBeChecked();
  // Una hora liberada fuera de los turnos regulares también se puede dar
  // (entre dos turnos libres seguidos: si el primero ya está ocupado, con razón no se marca)
  const libres = await page.locator('label[title="Libre"] input[name="inicio"]').evaluateAll((l) => l.map((i) => (i as HTMLInputElement).value));
  const min = (v: string) => Number(v.slice(11, 13)) * 60 + Number(v.slice(14, 16));
  const paso = Math.min(...libres.slice(1).map((v, i) => min(v) - min(libres[i])));
  const base = libres.find((v, i) => libres[i + 1] && min(libres[i + 1]) - min(v) === paso)!;
  const suelta = `${base.slice(11, 14)}${String(Number(base.slice(14, 16)) + 7).padStart(2, "0")}`;
  await page.goto(page.url().replace(/hora=[^&]+/, `hora=${suelta}`));
  await expect(page.locator(`input[value="${base.slice(0, 11)}${suelta}"]`)).toBeChecked();
  await page.goBack();
  await expect(page.locator(`input[value="${valor}"]`)).toBeChecked();
  await page.getByRole("button", { name: "Mover la cita" }).click();
  await expect(page).toHaveURL(new RegExp(`/agenda\\?fecha=${pronto}`));

  // Sale sola de la lista y la hora ya no está libre
  await page.goto("/huecos");
  await expect(page.getByRole("heading", { level: 1, name: "Huecos por llenar" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Quitar a Esperanza/ })).toHaveCount(0);
});

test("quien no puede dar citas no entra a los huecos", async ({ page }) => {
  await ingresar(page, "contador");
  await page.goto("/huecos");
  await expect(page.getByRole("heading", { name: "Huecos por llenar" })).toHaveCount(0);
});
