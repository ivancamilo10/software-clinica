import { test, expect } from "@playwright/test";
import { documentoUnico, ingresar, registrarPaciente } from "./ayudas";

test.describe("cuenta del paciente", () => {
  test("tarjeta de regalo, saldo a favor y pago de una deuda, sin contar el dinero dos veces", async ({ page }) => {
    test.setTimeout(90_000);
    await ingresar(page, "admin");
    const compra = await registrarPaciente(page, { nombres: "Clara", apellidos: "Regala", documento: documentoUnico() });
    await page.getByRole("link", { name: "Resumen financiero", exact: true }).click();
    await expect(page.getByText("Está al día.")).toBeVisible();

    // Vende una tarjeta de $100.000
    await page.locator("summary", { hasText: "Vender una tarjeta" }).click();
    const venta = page.locator("form", { has: page.getByRole("button", { name: "Cobrar y crear tarjeta" }) });
    await venta.getByLabel("Valor").fill("100000");
    await venta.locator('select[name="metodo"]').selectOption("transferencia");
    await venta.getByLabel("Para quién es").fill("Rosa");
    await venta.getByRole("button", { name: "Cobrar y crear tarjeta" }).click();
    await page.getByRole("link", { name: "Ver tarjeta" }).click();
    await expect(page.getByRole("heading", { name: "Un regalo para Rosa" })).toBeVisible();
    const codigo = (await page.locator("article b").innerText()).trim();
    expect(codigo).toMatch(/^[A-Z2-9]{8}$/);

    // Rosa la canjea; no se puede usar dos veces
    const rosa = await registrarPaciente(page, { nombres: "Rosa", apellidos: "Recibe", documento: documentoUnico() });
    await page.goto(`/pacientes/${rosa}/cuenta`);
    const canje = page.getByLabel("Trae una tarjeta: escribe su código");
    await canje.fill(codigo.toLowerCase());
    await page.getByRole("button", { name: "Cargar al saldo" }).click();
    await expect(page.getByText(`Tarjeta de regalo ${codigo}`)).toBeVisible();
    await canje.fill(codigo);
    await page.getByRole("button", { name: "Cargar al saldo" }).click();
    await expect(page.getByText("Esa tarjeta ya se usó.")).toBeVisible();

    // Rosa queda debiendo $130.000: el saldo no alcanza para todo, sí para un abono
    await page.goto("/caja");
    const form = page.locator("form", { has: page.getByPlaceholder("80000") });
    await page.getByPlaceholder("Escribe la cédula o el nombre…").fill("Rosa Recibe");
    await page.getByRole("option", { name: /Rosa Recibe/ }).first().click();
    await form.locator('input[name="concepto"]').fill("Limpieza facial");
    await form.locator('input[name="monto"]').fill("130000");
    await form.locator('select[name="metodo"]').selectOption("transferencia");
    await form.locator('select[name="estado"]').selectOption("pendiente");
    await form.getByRole("button", { name: "Registrar" }).click();
    await expect(page.getByText("Limpieza facial").first()).toBeVisible();
    await page.goto(`/pacientes/${rosa}/cuenta`);
    const deuda = page.locator("form", { has: page.getByRole("button", { name: "Recibir pago" }) }).first();
    await deuda.locator('select[name="metodo"]').selectOption("saldo");
    await deuda.getByRole("button", { name: "Recibir pago" }).click();
    await expect(page.getByText(/no alcanza/)).toBeVisible();
    await deuda.getByLabel("Cuánto paga").fill("100000");
    await deuda.locator('select[name="metodo"]').selectOption("saldo");
    await deuda.getByRole("button", { name: "Recibir pago" }).click();
    const resumen = page.getByRole("region", { name: "Resumen" });
    await expect(resumen).toContainText(/Debe\s*\$\s*30\.000/);
    await expect(resumen).toContainText(/Saldo a favor\s*\$\s*0/);
    await expect(resumen).toContainText(/Ha pagado en total\s*\$\s*0/); // el dinero lo puso Clara

    await page.goto(`/pacientes/${compra}/cuenta`);
    await expect(resumen).toContainText(/Ha pagado en total\s*\$\s*100\.000/);
    await expect(page.getByText(/Usada el/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Anular" })).toHaveCount(0);
  });

  test("anticipo y devolución", async ({ page }) => {
    await ingresar(page, "recepcion");
    const id = await registrarPaciente(page, { nombres: "Ana", apellidos: "Anticipa", documento: documentoUnico() });
    await page.goto(`/pacientes/${id}/cuenta`);
    const f = page.locator("form", { has: page.getByRole("button", { name: "Recibir anticipo" }) });
    await f.getByLabel("Anticipo que entrega").fill("50000");
    await f.locator('select[name="metodo"]').selectOption("tarjeta");
    await f.getByRole("button", { name: "Recibir anticipo" }).click();
    await expect(page.getByText("Anticipo recibido")).toBeVisible();
    await page.locator("summary", { hasText: "Devolver dinero" }).click();
    const d = page.locator("form", { has: page.getByRole("button", { name: "Registrar devolución" }) });
    await d.getByLabel("Cuánto se devuelve").fill("20000");
    await d.locator('select[name="metodo"]').selectOption("transferencia");
    await d.getByRole("button", { name: "Registrar devolución" }).click();
    await expect(page.getByRole("region", { name: "Resumen" })).toContainText(/Saldo a favor\s*\$\s*30\.000/);
  });

  test("alertas y tareas llegan a la ficha y a Tareas", async ({ page }) => {
    await ingresar(page, "recepcion");
    const id = await registrarPaciente(page, { nombres: "Nora", apellidos: "Notas", documento: documentoUnico() });
    await page.getByRole("link", { name: "Tareas y alertas" }).click();
    await page.getByLabel("Qué debe saber el equipo al abrir la ficha").fill("Prefiere que la llamen por la tarde");
    await page.getByRole("button", { name: "Agregar alerta" }).click();
    await expect(page.getByLabel("Alertas del paciente").getByText("Prefiere que la llamen por la tarde")).toBeVisible();
    const tarea = `Confirmar examen ${id}`;
    await page.getByLabel("Qué hay que hacer").fill(tarea);
    await page.getByRole("button", { name: "Agregar tarea" }).click();
    await expect(page.getByText(tarea)).toBeVisible();
    await page.goto("/tareas");
    await expect(page.getByText(tarea)).toBeVisible();
    await page.goto(`/pacientes/${id}`);
    await expect(page.getByLabel("Alertas del paciente")).toBeVisible();
    await page.goto(`/pacientes/${id}/pendientes`);
    await page.getByRole("button", { name: "Hecha" }).click();
    await expect(page.getByText("Sin tareas abiertas.")).toBeVisible();
    await page.goto(`/pacientes/${id}/citas`);
    await expect(page.getByText("No tiene citas próximas.")).toBeVisible();
    // Recepción no ve lo clínico entre las pestañas.
    await expect(page.getByRole("link", { name: "Ficha dermatológica" })).toHaveCount(0);
  });
});
