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

    // Un toque en la cabeza del cuerpo 3D deja elegida la cara; la lista gira y acerca el modelo.
    await expect(page.locator('[data-cuerpo="listo"]:visible')).toBeVisible();
    const zona = page.locator('select[name="zona"]');
    await zona.selectOption("espalda_alta");
    await page.getByRole("button", { name: "Frente", exact: true }).click();
    const cuerpo = page.locator('canvas[aria-label^="Cuerpo en 3D"]');
    const caja = (await cuerpo.boundingBox())!;
    await expect(async () => {
      await cuerpo.click({ position: { x: caja.width / 2, y: caja.height * 0.09 } });
      await expect(zona).toHaveValue("cara", { timeout: 500 });
    }).toPass();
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

    // La piel es todo el cuerpo: también uñas, axilas o espalda, desde la lista o tocando el mapa.
    await page.locator('main select[name="zona"]:visible').selectOption({ label: "Uñas, pie derecho" });
    await page.locator('textarea[name="descripcion"]').fill("Engrosamiento de la primera uña");
    await page.getByRole("button", { name: "Registrar lesión" }).click();
    await expect(page.getByRole("heading", { name: /Uñas, pie derecho/ })).toBeVisible();

    // Todo lo registrado sale en la historia completa.
    await page.goto(`/pacientes/${pacienteId}/historia`);
    const historia = page.locator("section:visible").filter({ hasText: "Registro dermatológico" });
    for (const t of ["Mácula parda de bordes irregulares", "Engrosamiento de la primera uña", "Nevo compuesto, sin atipia"]) await expect(historia).toContainText(t);
    expect((await page.request.get(`/pacientes/${pacienteId}/historia/pdf`)).status()).toBe(200);
  });

  test("recepción no abre la ficha dermatológica", async ({ page }) => {
    await ingresar(page, "recepcion");
    await page.goto(`/pacientes/${pacienteId}/dermatologia`);
    await expect(page.getByRole("heading", { name: "Sin permiso" })).toBeVisible();
  });
});
