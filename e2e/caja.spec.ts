import { test, expect } from "@playwright/test";
import { documentoUnico, ingresar, registrarPaciente } from "./ayudas";

test.describe("caja", () => {
  test("recepción cobra un turno pendiente y sale de 'Por cobrar'", async ({ page }) => {
    await ingresar(page, "recepcion", "/caja");
    if (await page.getByRole("button", { name: "Abrir caja" }).isVisible()) {
      await page.getByRole("button", { name: "Abrir caja" }).click();
      await expect(page.getByRole("heading", { name: "Caja abierta" })).toBeVisible();
    }
    const fila = page.locator(".fila", { has: page.getByRole("button", { name: /^Cobrar|^Registrar$/ }) }).first();
    const paciente = (await fila.locator("a").first().innerText()).trim();
    const turnoId = await fila.locator('input[name="turnoId"]').getAttribute("value");
    await fila.getByRole("button", { name: /^Cobrar|^Registrar$/ }).click();
    await expect(page.locator(`input[name="turnoId"][value="${turnoId}"]`)).toHaveCount(0);

    // Queda registrado en la lista de pagos del mes
    await expect(page.getByText(paciente).first()).toBeVisible();
  });

  test("recepción hace el arqueo a ciegas; el administrador ve el esperado", async ({ page }) => {
    await ingresar(page, "recepcion", "/caja");
    await expect(page.getByText("Efectivo esperado")).toHaveCount(0);
    if (await page.getByRole("button", { name: "Abrir caja" }).isVisible()) {
      await page.getByRole("button", { name: "Abrir caja" }).click();
      await expect(page.getByRole("heading", { name: "Caja abierta" })).toBeVisible();
    }
    await page.goto("/caja/cierre");
    await expect(page.getByText("Egresos en efectivo")).toHaveCount(0);
    const efectivoEsperado = page.locator("dl > div").filter({ has: page.getByText("Efectivo esperado") });
    await expect(efectivoEsperado).toContainText("se ve al cerrar");
    await page.context().clearCookies();
    await ingresar(page, "admin", "/caja");
    if (await page.getByRole("heading", { name: "Caja abierta" }).isVisible()) await expect(page.getByText("Efectivo esperado")).toBeVisible();
  });

  test("el efectivo exige caja abierta", async ({ page }) => {
    await ingresar(page, "recepcion", "/caja");
    if (await page.getByRole("heading", { name: "Caja cerrada" }).isVisible()) {
      const opcion = page.locator('select[name="metodo"] option[value="efectivo"]').first();
      if (await opcion.count()) await expect(opcion).toBeDisabled();
    }
  });
  test("el cobro manual busca al paciente por cédula o nombre", async ({ page }) => {
    await ingresar(page, "recepcion");
    const doc = documentoUnico();
    await registrarPaciente(page, { nombres: "Bárbara", apellidos: "Buscable Núñez", documento: doc });
    await page.goto("/caja");
    const buscador = page.getByPlaceholder("Escribe la cédula o el nombre…");
    const form = page.locator("form", { has: page.getByPlaceholder("80000") });

    // Sin elegir de la lista no se puede registrar
    await buscador.fill("Barbara nunez");
    await expect(page.getByRole("option", { name: /Bárbara Buscable Núñez/ })).toBeVisible(); // sin tildes también encuentra
    await form.getByRole("button", { name: "Registrar" }).click();
    expect(await buscador.evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(false);

    // Por cédula, con teclado
    await buscador.fill(doc.slice(0, 6));
    await expect(page.getByRole("option", { name: new RegExp(doc) })).toBeVisible();
    await buscador.press("Enter");
    await expect(form.getByText("Bárbara Buscable Núñez")).toBeVisible();
    await form.locator('select[name="metodo"]').selectOption("transferencia");
    await form.locator('input[name="monto"]').fill("45000");
    await form.getByRole("button", { name: "Registrar" }).click();
    await expect(page.getByText("Bárbara Buscable Núñez").first()).toBeVisible();
  });
});