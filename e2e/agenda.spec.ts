import { test, expect } from "@playwright/test";
import { abrirNuevoTurno, documentoUnico, FESTIVOS, idProfesional, ingresar, proximoDiaHabil, registrarPaciente, reservarPrimerHueco } from "./ayudas";

test.describe("agenda", () => {
  test("reserva un hueco, impide el doble turno y permite el sobreturno", async ({ page }) => {
    await ingresar(page, "recepcion");
    const pac = await registrarPaciente(page, { nombres: "Prueba", apellidos: "Agenda", documento: documentoUnico() });
    const otro = await registrarPaciente(page, { nombres: "Prueba", apellidos: "Choque", documento: documentoUnico() + "1" });
    const hazem = await idProfesional(page, "Hazem");
    const dia = proximoDiaHabil(3, FESTIVOS);

    const valor = await reservarPrimerHueco(page, hazem, dia, pac);

    // El hueco ahora aparece ocupado
    await abrirNuevoTurno(page, hazem, dia, otro);
    const mismo = page.locator(`label:has(input[value="${valor}"])`);
    await expect(mismo).toHaveAttribute("title", /Ocupado/);

    // Elegirlo sin sobreturno: el servidor lo rechaza
    await mismo.click();
    await page.getByRole("button", { name: "Reservar turno" }).click();
    await expect(page.locator("form").getByText(/ya tiene un turno|ocupad|superpone/i).first()).toBeVisible();

    // Como sobreturno sí se puede
    await abrirNuevoTurno(page, hazem, dia, otro);
    await page.locator(`label:has(input[value="${valor}"])`).click();
    await page.getByLabel("Es un sobreturno").check();
    await page.getByRole("button", { name: "Reservar turno" }).click();
    await expect(page).toHaveURL(new RegExp(`/agenda\\?fecha=${dia}`));
  });

  test("un festivo no tiene huecos", async ({ page }) => {
    await ingresar(page, "recepcion");
    const hazem = await idProfesional(page, "Hazem");
    const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
    const festivo = FESTIVOS.find((f) => f > hoy && new Date(`${f}T12:00:00Z`).getUTCDay() !== 0)!;
    await page.goto(`/agenda/nuevo?profesional=${hazem}&fecha=${festivo}`);
    await expect(page.getByText(/Festivo/)).toBeVisible();
    await expect(page.locator('label[title="Libre"]')).toHaveCount(0);
  });

  test("en la sede sólo se ofrecen los profesionales que atienden allí", async ({ page }) => {
    await ingresar(page, "recepcion", "/agenda/nuevo"); // recepción trabaja en Sede Centro
    const opciones = page.locator('select[name="profesional"] option');
    await expect(opciones.filter({ hasText: "Hazem" })).toHaveCount(1);
    await expect(opciones.filter({ hasText: "Samy" })).toHaveCount(0); // sólo atiende en Sede Norte
  });
});