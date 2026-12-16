import { test, expect } from "@playwright/test";
import { documentoUnico, FESTIVOS, idProfesional, ingresar, proximoDiaHabil, registrarPaciente, reservarPrimerHueco } from "./ayudas";

test.describe("historia clínica", () => {
  let pacienteId = 0;

  test.beforeAll(async ({ browser }) => {
    // Recepción registra al paciente y le da un turno con el Dr. Hazem (que pasa a ser su médico tratante).
    const page = await browser.newPage();
    await ingresar(page, "recepcion");
    pacienteId = await registrarPaciente(page, { nombres: "Hilda", apellidos: "Clínica", documento: documentoUnico() });
    await reservarPrimerHueco(page, await idProfesional(page, "Hazem"), proximoDiaHabil(5, FESTIVOS), pacienteId);
    await page.close();
  });

  test("el médico tratante escribe la evolución y queda firmada", async ({ page }) => {
    await ingresar(page, "hragheb");
    await page.goto(`/pacientes/${pacienteId}/consulta`);
    await page.locator('input[name="motivo"]').fill("Dolor de garganta");
    await page.locator('input[name="diagnostico"]').fill("Rinofaringitis aguda");

    // El servidor valida el CIE-10 aunque se salte la validación del navegador
    const cie = page.locator('input[name="codigoCie10"]');
    await cie.evaluate((el) => el.removeAttribute("pattern"));
    await cie.fill("XYZ");
    await page.getByRole("button", { name: "Guardar consulta" }).click();
    await expect(page.getByText(/formato CIE-10 inválido/)).toBeVisible();

    await cie.fill("j06.9");
    await page.getByRole("button", { name: "Guardar consulta" }).click();
    await expect(page).toHaveURL(new RegExp(`/pacientes/${pacienteId}$`));
    await expect(page.getByText(/Firmada por Dr\. Hazem Ragheb/)).toBeVisible();
    await expect(page.getByText("J06.9", { exact: true })).toBeVisible();
  });

  test("otro médico no ve la historia sin declarar emergencia", async ({ page }) => {
    await ingresar(page, "rsalem");
    await page.goto(`/pacientes/${pacienteId}`);
    await expect(page.getByText(/No eres profesional tratante/)).toBeVisible();
    await expect(page.getByText("Rinofaringitis aguda")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Abrir con acceso de emergencia" })).toBeVisible();
  });

  test("recepción no puede escribir en la historia", async ({ page }) => {
    await ingresar(page, "recepcion");
    await page.goto(`/pacientes/${pacienteId}`);
    await expect(page.getByRole("link", { name: "Nueva consulta" })).toHaveCount(0);
    await page.goto(`/pacientes/${pacienteId}/consulta`);
    await expect(page.getByRole("heading", { name: "Sin permiso" })).toBeVisible();
  });

  test("auditoría registra la consulta firmada", async ({ page }) => {
    await ingresar(page, "admin", "/auditoria");
    await expect(page.getByText(/Hilda Clínica/).first()).toBeVisible();
  });
});