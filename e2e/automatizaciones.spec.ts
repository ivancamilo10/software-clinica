import { expect, test } from "@playwright/test";
import { ingresar } from "./ayudas";

test("centro de automatización: se enciende, queda guardado y la asesora no entra", async ({ page, browser }) => {
  await ingresar(page, "admin", "/automatizaciones");
  const s = page.getByRole("switch", { name: /Feliz cumpleaños/ });
  await expect(s).not.toBeChecked();
  await page.getByText("Ver el mensaje").last().click();
  await expect(page.getByText(/¡Feliz cumpleaños, Laura!/)).toBeVisible();
  await s.check();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Guardado.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("switch", { name: /Feliz cumpleaños/ })).toBeChecked();
  await expect(page.getByRole("switch", { name: /Saldo pendiente/ })).not.toBeChecked();

  const a = await (await browser.newContext()).newPage();
  await ingresar(a, "recepcion");
  await expect(a.getByRole("navigation", { name: "Principal" }).first().getByRole("link", { name: "Automatizaciones" })).toHaveCount(0);
  await a.goto("/automatizaciones");
  await expect(a.getByRole("switch")).toHaveCount(0);
});

test("Ctrl + K lleva a cualquier pantalla permitida, y el ingreso lleva el crédito de LAOS", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByText("LAOS Consultores S.A.S.")).toBeVisible();
  await ingresar(page, "recepcion");
  const caja = page.getByRole("combobox", { name: /Buscar paciente/ });
  // El atajo funciona cuando la página ya cargó del todo.
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(caja).toBeFocused({ timeout: 500 });
  }).toPass();
  await caja.fill("presu");
  await expect(page.getByRole("option", { name: /Presupuestos/ })).toBeVisible();
  await caja.press("Enter");
  await expect(page).toHaveURL(/\/presupuestos$/);
  await page.keyboard.press("Control+k");
  await caja.fill("automatiza");
  await expect(page.getByText("Ningún paciente ni pantalla coincide.")).toBeVisible();
});
