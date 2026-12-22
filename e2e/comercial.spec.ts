import { test, expect } from "@playwright/test";
import { documentoUnico, ingresar, registrarPaciente } from "./ayudas";

test.describe("presupuestos, inventario y encuestas", () => {
  test("presupuesto: se arma, se acepta y se cobra por abonos", async ({ page }) => {
    await ingresar(page, "admin");
    const pacienteId = await registrarPaciente(page, { nombres: "Presu", apellidos: "Puestal", documento: documentoUnico() });
    await page.goto(`/presupuestos/nuevo?paciente=${pacienteId}`);
    await page.getByPlaceholder(/Plan de rejuvenecimiento/).fill("Plan de rejuvenecimiento");
    await page.getByLabel("Descripción 1").fill("Láser CO2 fraccionado");
    await page.getByLabel("Precio 1").fill("500000");
    await page.getByLabel("Cantidad 1").fill("3");
    await page.getByLabel("Descuento", { exact: true }).fill("100000");
    await page.getByRole("button", { name: /Guardar presupuesto/ }).click();
    await expect(page.getByRole("heading", { name: /Presupuesto #/ })).toBeVisible();
    await expect(page.getByText("$ 1.400.000").first()).toBeVisible();

    // No se puede cobrar hasta que el paciente acepte
    await expect(page.getByRole("button", { name: "Registrar pago" })).toHaveCount(0);
    await page.getByRole("button", { name: "El paciente acepta" }).click();
    await expect(page.getByText("Aceptado").first()).toBeVisible();

    await page.waitForLoadState("networkidle");
    await page.locator('input[name="monto"]').fill("400000");
    await page.locator('select[name="metodo"]').selectOption("tarjeta");
    await page.getByRole("button", { name: "Registrar pago" }).click();
    await expect(page.getByText("Saldo").locator("..").getByText("$ 1.000.000")).toBeVisible(); // saldo
  });

  test("inventario: entrada, venta con descuento de stock y rechazo si no alcanza", async ({ page }) => {
    const nombre = `Protector ${Date.now()}`;
    await ingresar(page, "admin");
    await page.goto("/inventario");
    await page.locator("summary", { hasText: "Nuevo producto" }).click();
    await page.getByPlaceholder(/Protector solar/).fill(nombre);
    await page.locator('input[name="precio"]').fill("85000");
    await page.getByRole("button", { name: "Crear producto" }).click();
    await expect(page.getByText(nombre).first()).toBeVisible();

    await page.waitForLoadState("networkidle");
    await page.locator('select[name="productoId"]').selectOption({ label: nombre });
    await page.locator('input[name="cantidad"]').fill("5");
    await page.getByRole("button", { name: "Registrar movimiento" }).click();
    await expect(page.getByText("5 und.").first()).toBeVisible();

    await page.goto("/ventas");
    await page.waitForLoadState("networkidle");
    const sel = page.getByLabel("Producto 1");
    await sel.selectOption(await sel.locator("option", { hasText: nombre }).getAttribute("value"));
    await page.getByLabel("Cantidad 1").fill("2");
    await page.getByRole("button", { name: "Registrar venta" }).click();
    await page.goto("/inventario");
    await expect(page.getByText("3 und.").first()).toBeVisible();
    await page.goto("/ventas");
    await page.waitForLoadState("networkidle");
    await sel.selectOption(await sel.locator("option", { hasText: nombre }).getAttribute("value"));

    await page.getByLabel("Cantidad 1").fill("9");
    await page.getByRole("button", { name: "Registrar venta" }).click();
    await expect(page.getByText(/No alcanza/)).toBeVisible();
  });

  test("encuesta: un enlace inventado no existe y los reportes exigen sesión", async ({ page, request }) => {
    await page.goto("/encuesta/00000000000000000000000000000000");
    await expect(page.getByText(/could not be found|no se encontr/i).first()).toBeVisible();
    expect((await request.get("/exportar/presupuestos", { maxRedirects: 0 })).status()).toBeGreaterThanOrEqual(300);
  });

  test("reportes Excel de presupuestos e inventario se descargan", async ({ page }) => {
    await ingresar(page, "admin");
    for (const tipo of ["presupuestos", "inventario", "ventas-productos", "encuestas"]) {
      const res = await page.request.get(`/exportar/${tipo}`);
      expect(res.status(), tipo).toBe(200);
      expect(res.headers()["content-type"]).toContain("text/csv");
    }
  });
});
