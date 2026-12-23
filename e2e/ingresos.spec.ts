import { test, expect } from "@playwright/test";
import { ingresar } from "./ayudas";

const TOTALES = /Cobrado en el mes|Cobrado \(con productos\)|Cobrado este mes|Resultado \(cobrado|Facturado este mes|Ingresos y gastos|Efectivo esperado/;

test.describe("quién ve cuánto genera la clínica", () => {
  test("la asesora registra pagos pero no ve totales ni descarga reportes de dinero", async ({ page }) => {
    await ingresar(page, "recepcion");
    for (const ruta of ["/", "/caja", "/caja?mes=2026-01", "/factura-electronica", "/presupuestos", "/ventas"]) {
      await page.goto(ruta);
      await expect(page.locator("h1").first()).toBeVisible();
      await expect(page.getByText(TOTALES)).toHaveCount(0);
      await expect(page.locator('a[href*="/exportar/pagos"], a[href*="/exportar/ventas-productos"], a[href="/caja/cierres"], a[href="/informe-mensual"]')).toHaveCount(0);
    }
    await page.goto("/caja");
    await expect(page.getByRole("heading", { name: "Registrar cobro" })).toBeVisible();
    // Tampoco escribiendo la dirección a mano
    for (const ruta of ["/exportar/pagos", "/exportar/ventas-productos", "/exportar/presupuestos", "/informe-mensual/pdf?mes=2026-11"]) {
      const r = await page.request.get(ruta);
      expect(r.headers()["content-type"] ?? "").not.toMatch(/csv|pdf/);
    }
    await page.goto("/informe-mensual");
    await expect(page.getByRole("heading", { name: "Informe mensual" })).toHaveCount(0);
    await page.goto("/caja/cierres");
    await expect(page.getByRole("heading", { name: "Cierres de caja" })).toHaveCount(0);
  });

  test("la administradora ve gráficos y totales", async ({ page }) => {
    await ingresar(page, "admin");
    await expect(page.getByRole("heading", { name: "Ingresos y gastos" })).toBeVisible();
    await expect(page.locator(".recharts-surface").first()).toBeVisible();
    await page.goto("/caja");
    await expect(page.getByText(/Resultado \(cobrado/)).toBeVisible();
  });

  test("el informe mensual se configura, se envía y el automático sale una sola vez", async ({ page }) => {
    await ingresar(page, "admin", "/informe-mensual");
    await page.getByLabel(/Correo de la doctora/).fill("no-es-correo");
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByText(/Revisa los correos/)).toBeVisible();
    await page.getByLabel(/Correo de la doctora/).fill("doctora@ejemplo.co");
    await page.getByLabel("Enviarlo solo cada mes").check();
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByText("Guardado.")).toBeVisible();
    await page.getByRole("button", { name: "Enviar ahora" }).click();
    await expect(page.getByText(/Registrado en modo de prueba/)).toBeVisible();

    const vista = page.frameLocator("iframe");
    await expect(vista.getByText("Se generó")).toBeVisible();
    const cron = () => page.request.get("/api/recordatorios", { headers: { Authorization: "Bearer cron-e2e" } }).then((r) => r.json());
    const [a, b] = await Promise.all([cron(), cron()]);
    expect([a.informe, b.informe].sort()).toEqual(["al_dia", "enviado"]);
    expect((await cron()).informe).toBe("al_dia");
    const pdf = await page.request.get("/informe-mensual/pdf?mes=2026-11");
    expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");
  });
});

test("ayuda: buscar, pedir soporte y recibir la respuesta", async ({ page }) => {
  await ingresar(page, "recepcion", "/ayuda");
  await page.getByPlaceholder(/Escribe tu duda/).fill("registro pago");
  await page.getByText("¿Cómo registro un pago?").click();
  await expect(page.getByText(/la caja debe estar abierta/)).toBeVisible();
  const detalle = `La impresora no saca el recibo ${Date.now()}`;
  await page.getByLabel(/Cuéntanos/).fill(detalle);
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(page.getByText(/^Recibido/)).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: detalle })).toContainText("Pendiente");
  await expect(page.getByText("Editar contacto")).toHaveCount(0);

  await page.context().clearCookies();
  await ingresar(page, "admin", "/ayuda");
  const pedido = page.getByRole("listitem").filter({ hasText: detalle });
  await pedido.getByRole("textbox").fill("Reinicia la impresora y vuelve a intentar.");
  await pedido.getByRole("button", { name: "Responder" }).click();
  await expect(pedido).toContainText("Respondido");
  await page.getByText("Editar contacto").click();
  await page.getByLabel("WhatsApp", { exact: true }).fill("300 111 2233");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("link", { name: /WhatsApp \+573001112233/ })).toBeVisible();

  await page.context().clearCookies();
  await ingresar(page, "contador", "/ayuda");
  await expect(page.getByText(detalle)).toHaveCount(0); // los pedidos de otros no se ven
});
