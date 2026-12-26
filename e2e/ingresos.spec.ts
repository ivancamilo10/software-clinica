import { test, expect } from "@playwright/test";
import { documentoUnico, ingresar, registrarPaciente } from "./ayudas";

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

  test("lo traído del software anterior suma en caja, cierres, informe e indicadores", async ({ page }) => {
    await ingresar(page, "admin", "/caja/cierres?mes=2024-03");
    await expect(page.getByText(/1\.500\.000\s+en 2 cajas/)).toBeVisible();
    await expect(page.getByText("seguía abierta al traerla")).toBeVisible();
    await page.goto("/caja?mes=2024-03");
    await expect(page.getByText(/1\.500\.000 del software anterior/)).toBeVisible();
    await page.goto("/informe-mensual?mes=2024-03");
    await expect(page.frameLocator("iframe").getByText(/1\.500\.000/).first()).toBeVisible();
    await page.goto("/indicadores");
    await expect(page.getByRole("heading", { name: "Historial del software anterior" })).toBeVisible();
    await expect(page.getByRole("row", { name: /marzo de 2024 40 25 5 1 3 2 4/i })).toBeVisible();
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
    // Abre en el mes en curso y lo dice; el anterior queda a un toque
    const mes = new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", month: "long" }).format(new Date());
    await expect(vista.getByRole("heading", { level: 1 })).toHaveText(new RegExp(`Informe de ${mes}.*hasta el día`));
    await expect(vista.locator("td").getByText(mes, { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Mes anterior" }).click();
    await expect(vista.getByRole("heading", { level: 1 })).not.toContainText("hasta el día");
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

test("pacientes que deben: abono, saldo y pago total; el total sólo lo ve la administradora", async ({ page }) => {
  await ingresar(page, "recepcion");
  const id = await registrarPaciente(page, { nombres: "Débora", apellidos: "Pendiente", documento: documentoUnico() });
  await page.goto("/caja");
  const cobro = page.locator("aside form").filter({ has: page.locator('select[name="estado"]') });
  await cobro.getByPlaceholder(/Escribe la cédula/).fill("Débora");
  await cobro.getByText("Débora Pendiente").first().click();
  await page.locator('aside input[name="monto"]').first().fill("100000");
  await page.locator('aside select[name="metodo"]').first().selectOption("tarjeta");
  await page.locator('aside select[name="estado"]').selectOption("pendiente");
  await page.getByRole("button", { name: "Registrar", exact: true }).click();
  await page.waitForURL("**/caja");

  await page.goto("/deudas?q=debora");
  const fila = page.getByRole("listitem").filter({ has: page.locator(`a[href="/pacientes/${id}"]`) });
  await expect(fila).toContainText("100.000");
  await expect(page.getByText(/por cobrar a \d+/)).toHaveCount(0);
  await fila.getByLabel("Cuánto paga").fill("40000");
  await fila.getByLabel("Cómo paga").selectOption("transferencia");
  await fila.getByRole("button", { name: "Recibir pago" }).click();
  await expect(fila).toContainText("60.000");
  await fila.getByLabel("Cómo paga").selectOption("tarjeta");
  await fila.getByRole("button", { name: "Recibir pago" }).click();
  await expect(page.getByText("Nadie llamado «debora» debe dinero.")).toBeVisible();

  await page.context().clearCookies();
  await ingresar(page, "admin", "/deudas");
  await expect(page.getByRole("heading", { name: "Pacientes que deben" })).toBeVisible();
});
