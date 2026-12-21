import { test, expect } from "@playwright/test";
import { documentoUnico, FESTIVOS, idProfesional, ingresar, proximoDiaHabil, registrarPaciente, reservarPrimerHueco } from "./ayudas";

test.describe("ficha dermatológica", () => {
  let pacienteId = 0;

  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage();
    await ingresar(page, "recepcion");
    pacienteId = await registrarPaciente(page, { nombres: "Dora", apellidos: "Dermis", documento: documentoUnico() });
    await reservarPrimerHueco(page, await idProfesional(page, "Hazem"), proximoDiaHabil(6, FESTIVOS), pacienteId);
    await page.close();
  });

  test("lesión en el mapa, control, biopsia y resultado", async ({ page }) => {
    await ingresar(page, "hragheb");
    await page.goto(`/pacientes/${pacienteId}/dermatologia`);
    await page.waitForLoadState("networkidle");

    await page.getByRole("button", { name: "Cara", exact: true }).click();
    await page.locator('textarea[name="descripcion"]').fill("Mácula parda de bordes irregulares");
    await page.locator('input[name="presuntivo"]').fill("Nevo atípico");
    await page.locator('input[name="tamanoMm"]').first().fill("6");
    await page.getByRole("button", { name: "Registrar lesión" }).click();
    await expect(page.getByRole("heading", { name: /Mácula · Cara/ })).toBeVisible();
    await expect(page.getByText("6 mm")).toBeVisible();

    await page.getByText("Agregar control").click();
    await page.locator('textarea[name="nota"]').fill("Sin cambios en la dermatoscopia");
    await page.getByRole("button", { name: "Guardar control" }).click();
    await expect(page.getByText("Sin cambios en la dermatoscopia")).toBeVisible();

    await page.locator('input[name="sitio"]').fill("Mejilla derecha");
    await page.getByRole("button", { name: "Registrar biopsia" }).click();
    await expect(page.getByText("Pendiente", { exact: true })).toBeVisible();
    await page.locator('textarea[name="resultado"]').fill("Nevo compuesto, sin atipia");
    await page.getByRole("button", { name: "Registrar resultado" }).click();
    await expect(page.getByText("Nevo compuesto, sin atipia")).toBeVisible();
  });

  test("recepción no abre la ficha dermatológica", async ({ page }) => {
    await ingresar(page, "recepcion");
    await page.goto(`/pacientes/${pacienteId}/dermatologia`);
    await expect(page.getByRole("heading", { name: "Sin permiso" })).toBeVisible();
  });
});
