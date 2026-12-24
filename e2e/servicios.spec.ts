import { expect, test } from "@playwright/test";
import { ingresar } from "./ayudas";

test("una lista de precios se convierte en servicios que salen al dar una cita", async ({ page }) => {
  await ingresar(page, "admin", "/convenios/servicios");
  const sello = Date.now().toString(36).replace(/\d/g, "x");
  await page.getByLabel("Tu lista de precios").fill(`Peeling ${sello} 180 mil 45 min\nLáser ${sello} $650.000\nHidratación ${sello}`);
  await page.getByRole("button", { name: "Armar los servicios" }).click();

  const guardar = page.getByRole("button", { name: "Guardar 3 servicios" });
  await expect(page.getByLabel(`Precio de Peeling ${sello}`)).toHaveValue("180.000");
  await expect(page.getByLabel(`Minutos de Peeling ${sello}`)).toHaveValue("45");
  await expect(page.getByLabel(`Precio de Láser ${sello}`)).toHaveValue("650.000");
  await expect(page.getByText("Escribe el precio")).toBeVisible(); // el que faltaba no se inventa
  await expect(guardar).toBeDisabled();
  await page.getByLabel(`Precio de Hidratación ${sello}`).fill("90000");
  await guardar.click();

  await expect(page).toHaveURL(/\/convenios\?ok=servicios/);
  await page.goto("/agenda/nuevo?profesional=1");
  await expect(page.locator('select[name="servicio"] option', { hasText: `Peeling ${sello}` })).toHaveCount(1);

  // La misma lista otra vez no duplica nada.
  await page.goto("/convenios/servicios");
  await page.getByLabel("Tu lista de precios").fill(`peeling ${sello} 200 mil`);
  await page.getByRole("button", { name: "Armar los servicios" }).click();
  await expect(page.getByText("Ya lo tienes: no se vuelve a crear.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Guardar 0 servicios" })).toBeDisabled();
});

test("recepción no puede crear servicios", async ({ page }) => {
  await ingresar(page, "recepcion", "/convenios/servicios");
  await expect(page.getByRole("heading", { name: "Sin permiso" })).toBeVisible();
});
