import { test, expect, type Page } from "@playwright/test";
import { documentoUnico, ingresar, registrarPaciente } from "./ayudas";
import { hoyISO, horaHHMM, sumarDias } from "../src/lib/fechas";

test.use({ launchOptions: { ...(process.env.PW_CHROMIUM && { executablePath: process.env.PW_CHROMIUM }), args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } });

async function pacienteConWhatsapp(page: Page) {
  await page.goto("/pacientes/nuevo");
  await page.locator('input[name="nombres"]').fill("Mapa");
  await page.locator('input[name="apellidos"]').fill("Facial");
  await page.locator('input[name="documento"]').fill(documentoUnico());
  await page.locator('select[name="canalRecordatorio"]').selectOption("whatsapp");
  await page.locator('input[name="telefono"]').fill("3009876543");
  await page.locator('input[name="autoriza"]').check();
  await page.getByRole("button", { name: "Registrar paciente" }).click();
  await expect(page).toHaveURL(/\/pacientes\/\d+$/);
  return Number(page.url().split("/").pop());
}

test.describe("mapa facial", () => {
  test("se practica en el rostro 3D sin guardar nada", async ({ page }) => {
    await ingresar(page, "hragheb", "/mapa-facial");
    const rostro = page.locator("[data-rostro]");
    await expect(rostro).toHaveAttribute("data-rostro", "listo", { timeout: 30_000 });
    await page.waitForTimeout(400);
    const caja = (await rostro.boundingBox())!;
    await page.mouse.click(caja.x + caja.width / 2, caja.y + caja.height * 0.33); // un toque en la frente
    await expect(rostro.getByRole("button", { name: /^Punto 1: / })).toBeVisible();
    // Arrastrar gira, no marca.
    await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
    await page.mouse.down();
    await page.mouse.move(caja.x + caja.width / 2 + 90, caja.y + caja.height / 2, { steps: 5 });
    await page.mouse.up();
    await expect(rostro.getByRole("button", { name: /^Punto / })).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Firmar y guardar" })).toHaveCount(0);
  });

  test("se firma, suma por zona, avisa del retoque, sale en el PDF y se anula con motivo", async ({ page, request }) => {
    test.setTimeout(120_000);
    await ingresar(page, "hragheb");
    const id = await pacienteConWhatsapp(page);
    // Paciente sin citas con este médico: entra declarando emergencia, como en la historia.
    await page.locator('select[name="tipo"]').selectOption({ index: 1 });
    await page.locator('input[name="motivo"]').fill("Prueba del mapa facial en consulta de urgencia");
    await page.getByRole("button", { name: "Abrir con acceso de emergencia" }).click();
    await page.getByRole("navigation", { name: "Secciones del paciente" }).getByRole("link", { name: "Mapa facial" }).click();
    await expect(page).toHaveURL(new RegExp(`/pacientes/${id}/mapa-facial`));
    const zona = page.getByLabel("Agregar por zona, sin tocar el rostro");
    await page.getByLabel("Nombre del producto").fill("Toxina de prueba");
    await zona.selectOption("entrecejo");
    await zona.selectOption("entrecejo");
    await zona.selectOption("masetero_der");
    await expect(page.getByText("6 U", { exact: true })).toBeVisible();

    // Sin lote no se firma, y lo marcado sigue ahí.
    await page.getByRole("button", { name: "Firmar y guardar" }).click();
    await expect(page.getByText(/escribe el lote del producto/i)).toBeVisible();
    await expect(page.getByText("6 U", { exact: true })).toBeVisible();
    await page.getByLabel("Lote", { exact: true }).fill("LT-77");
    await page.getByLabel("Vence", { exact: true }).fill(sumarDias(hoyISO(), -1));
    await expect(page.getByText(/Este lote ya venció/)).toBeVisible();
    await page.getByLabel("Vence", { exact: true }).fill(sumarDias(hoyISO(), 90));
    await page.getByLabel("Fecha de retoque o control").fill(sumarDias(hoyISO(), 5));
    await page.getByRole("button", { name: "Firmar y guardar" }).click();
    await expect(page.getByText("Aplicación firmada y guardada en la historia clínica.")).toBeVisible();
    const guardada = page.getByRole("article").filter({ hasText: "LT-77" });
    await expect(guardada).toContainText("Masetero derecho");
    await expect(guardada).toContainText("6 U");

    const pdf = await page.request.get(`/pacientes/${id}/historia/pdf`);
    expect(pdf.status()).toBe(200);
    expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");
    await page.goto(`/pacientes/${id}/historia`);
    await expect(page.getByRole("heading", { name: "Aplicaciones faciales (1)" })).toBeVisible();

    await page.goto("/tareas");
    await expect(page.getByRole("heading", { name: /Retoques por agendar/ })).toBeVisible();
    await expect(page.getByText("Mapa Facial").first()).toBeVisible();

    const cron = () => request.get("/api/recordatorios", { headers: { authorization: "Bearer cron-e2e" } }).then((r) => r.json());
    const hora = Number(horaHHMM(new Date()).slice(0, 2));
    const enHorario = hora >= 8 && hora < 18;
    const primera = await cron();
    if (enHorario) expect(primera.retoques).toBeGreaterThanOrEqual(1);
    else expect(primera.retoques).toBe(0);
    if (enHorario) expect((await cron()).retoques).toBe(0); // no se repite

    await page.goto(`/pacientes/${id}/mapa-facial`);
    await page.getByRole("button", { name: "Copiar la última aplicación" }).click();
    await expect(page.getByLabel("Lote", { exact: true })).toHaveValue("");
    await page.locator("summary", { hasText: "Anular" }).click();
    await page.getByLabel("¿Por qué se anula?").fill("Lote mal escrito");
    await page.getByRole("button", { name: "Anular aplicación" }).click();
    await expect(page.getByText(/Motivo: Lote mal escrito/)).toBeVisible();
    await expect(page.getByRole("article")).toHaveCount(1); // sigue a la vista
  });

  test("recepción no lo abre", async ({ page }) => {
    await ingresar(page, "recepcion", "/mapa-facial");
    await expect(page.getByRole("heading", { name: "Sin permiso" })).toBeVisible();
  });
});

test("un paciente nuevo, sin citas, muestra el mapa facial y cómo abrirlo", async ({ page }) => {
  await ingresar(page, "admin");
  await registrarPaciente(page, { nombres: "Nueva", apellidos: "Sin Citas", documento: documentoUnico() });
  await page.getByRole("navigation", { name: "Secciones del paciente" }).getByRole("link", { name: "Mapa facial" }).click();
  await expect(page).toHaveURL(/\/mapa-facial$/);
  await expect(page.getByRole("heading", { name: "Historia clínica reservada" })).toBeVisible();
  await expect(page.getByRole("link", { name: "agéndale una" })).toBeVisible();
  await page.locator('main select[name="tipo"]:visible').selectOption({ index: 1 });
  await page.locator('main input[name="motivo"]:visible').fill("Atención inmediata del paciente en consultorio");
  await page.getByRole("button", { name: "Abrir con acceso de emergencia" }).click();
  await expect(page.getByRole("heading", { name: /^Mapa facial de/ })).toBeVisible();
});
