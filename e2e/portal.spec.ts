import { test, expect, type Page } from "@playwright/test";
import { documentoUnico } from "./ayudas";

/** Elige Sede Centro → el primer profesional con agenda por internet → el primer horario libre. */
async function elegirHorario(page: Page) {
  await page.goto("/reservar");
  await page.getByRole("link", { name: /Sede Centro/ }).click();
  await page.locator('a[href*="&pro="]').first().click();
  await page.locator('label:has(input[name="inicio"])').first().click();
}

async function llenarDatos(page: Page, d: { documento: string; nacimiento: string; nombres?: string }) {
  await page.locator('input[name="documento"]').fill(d.documento);
  await page.locator('input[name="fechaNacimiento"]').fill(d.nacimiento);
  await page.locator('input[name="nombres"]').fill(d.nombres ?? "Paula");
  await page.locator('input[name="apellidos"]').fill("Portal Prueba");
  await page.locator('input[name="telefono"]').fill("3109876543");
  await page.locator('input[name="aceptaDatos"]').check();
}

test.describe("portal de reservas (público)", () => {
  test("un paciente nuevo reserva su cita y recibe el enlace para gestionarla", async ({ page }) => {
    await elegirHorario(page);
    await llenarDatos(page, { documento: documentoUnico(), nacimiento: "1990-05-10" });
    await page.getByRole("button", { name: "Reservar cita" }).click();
    await expect(page).toHaveURL(/\/reservar\/turno\/[0-9a-f]{32}\?nuevo=1/);
  });

  test("no deja reservar a nombre de un paciente existente con datos que no coinciden", async ({ page }) => {
    await elegirHorario(page);
    await llenarDatos(page, { documento: "10000000", nacimiento: "2001-01-01" }); // documento de un paciente de la demo
    await page.getByRole("button", { name: "Reservar cita" }).click();
    await expect(page.getByText(/Los datos no coinciden con nuestro registro/)).toBeVisible();
  });

  test("la trampa para bots bloquea envíos automáticos", async ({ page }) => {
    await elegirHorario(page);
    await llenarDatos(page, { documento: documentoUnico(), nacimiento: "1985-02-02", nombres: "Robot" });
    await page.locator('input[name="web"]').evaluate((el: HTMLInputElement) => (el.value = "spam"));
    await page.getByRole("button", { name: "Reservar cita" }).click();
    await expect(page).not.toHaveURL(/\/reservar\/turno\//);
  });

  test("un código de cita inventado no muestra datos", async ({ page }) => {
    await page.goto(`/reservar/turno/${"0".repeat(32)}`);
    await expect(page.getByRole("heading", { name: "No encontramos esa página" })).toBeVisible();
  });
});