import { test, expect } from "@playwright/test";
import { ingresar } from "./ayudas";

test.describe("tareas automáticas", () => {
  test("el administrador ve todos los bloques", async ({ page }) => {
    await ingresar(page, "admin", "/tareas");
    await expect(page.getByRole("heading", { name: "Tareas", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Cumpleaños de la semana/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Saldos por cobrar/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Biopsias sin resultado/ })).toBeVisible();
  });

  test("recepción no ve los bloques clínicos", async ({ page }) => {
    await ingresar(page, "recepcion", "/tareas");
    await expect(page.getByRole("heading", { name: /Paquetes por vencer/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Biopsias sin resultado/ })).toHaveCount(0);
  });

  test("contador no entra a tareas", async ({ page }) => {
    await ingresar(page, "contador", "/tareas");
    await expect(page.getByRole("heading", { name: "Sin permiso" })).toBeVisible();
  });
});
