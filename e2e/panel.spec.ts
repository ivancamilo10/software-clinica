import { expect, test } from "@playwright/test";
import { ingresar } from "./ayudas";

test("los gráficos financieros de Mi día sólo aparecen para administración", async ({ page }) => {
  await ingresar(page, "admin");
  await expect(page.getByRole("heading", { name: "Cómo va la consulta" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ingresos y gastos" })).toBeVisible();
  await expect(page.getByText("Resumen ejecutivo")).toHaveCount(0);

  await page.context().clearCookies();
  await ingresar(page, "recepcion");
  await expect(page.getByRole("heading", { name: "Cómo va la consulta" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Ingresos y gastos" })).toHaveCount(0);
});
