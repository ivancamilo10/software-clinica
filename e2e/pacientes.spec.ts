import { test, expect } from "@playwright/test";
import { documentoUnico, FESTIVOS, idProfesional, ingresar, proximoDiaHabil, registrarPaciente, reservarPrimerHueco } from "./ayudas";

test.describe("pacientes", () => {
  test.beforeEach(async ({ page }) => ingresar(page, "recepcion"));

  test("no admite dos pacientes con el mismo documento", async ({ page }) => {
    const doc = documentoUnico();
    await registrarPaciente(page, { nombres: "Ana", apellidos: "Duplicada", documento: doc });
    await page.goto("/pacientes/nuevo");
    await page.locator('input[name="nombres"]').fill("Otra");
    await page.locator('input[name="apellidos"]').fill("Persona");
    await page.locator('input[name="documento"]').fill(doc);
    await page.getByRole("button", { name: "Registrar paciente" }).click();
    await expect(page.getByText("Ya existe un paciente con ese número de documento.")).toBeVisible();
  });

  test("recordatorios por WhatsApp exigen celular válido y autorización", async ({ page }) => {
    await page.goto("/pacientes/nuevo");
    await page.locator('input[name="nombres"]').fill("Wilson");
    await page.locator('input[name="apellidos"]').fill("Avisos");
    await page.locator('input[name="documento"]').fill(documentoUnico());
    await page.locator('select[name="canalRecordatorio"]').selectOption("whatsapp");
    await page.locator('input[name="telefono"]').fill("123");
    await page.getByRole("button", { name: "Registrar paciente" }).click();
    await expect(page.getByText(/hace falta un celular válido/)).toBeVisible();
    await page.locator('input[name="telefono"]').fill("3001234567");
    await page.getByRole("button", { name: "Registrar paciente" }).click();
    await expect(page.getByText(/autorizó recibir recordatorios/)).toBeVisible();
    await page.locator('input[name="autoriza"]').check();
    await page.getByRole("button", { name: "Registrar paciente" }).click();
    await expect(page).toHaveURL(/\/pacientes\/\d+$/);
  });

  test("se puede editar un paciente", async ({ page }) => {
    const id = await registrarPaciente(page, { nombres: "Edith", apellidos: "Original", documento: documentoUnico() });
    await page.goto(`/pacientes/${id}/editar`);
    await page.locator('input[name="apellidos"]').fill("Cambiada");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByRole("heading", { name: /Edith Cambiada/ })).toBeVisible();
  });

  test("eliminar: sólo si no tiene historial", async ({ page }) => {
    // Sin historial: se elimina
    const libre = await registrarPaciente(page, { nombres: "Borrable", apellidos: "Sin Historia", documento: documentoUnico() });
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Eliminar" }).click();
    await expect(page).toHaveURL(/\/pacientes$/);
    await page.goto(`/pacientes/${libre}`);
    await expect(page.getByRole("heading", { name: "No encontramos esa página" })).toBeVisible();

    // Con un turno: se bloquea
    const conTurno = await registrarPaciente(page, { nombres: "Protegido", apellidos: "Con Turno", documento: documentoUnico() });
    await reservarPrimerHueco(page, await idProfesional(page, "Hazem"), proximoDiaHabil(4, FESTIVOS), conTurno);
    await page.goto(`/pacientes/${conTurno}`);
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Eliminar" }).click();
    await expect(page.getByText(/no se puede|tiene/i).first()).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: /Protegido Con Turno/ })).toBeVisible();
  });
});