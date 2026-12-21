import { test, expect } from "@playwright/test";
import sharp from "sharp";
import { documentoUnico, ingresar, registrarPaciente } from "./ayudas";

test.describe("fotos antes y después", () => {
  let pacienteId = 0;
  const nombre = "Fabiola";

  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage();
    await ingresar(page, "recepcion");
    pacienteId = await registrarPaciente(page, { nombres: nombre, apellidos: "Fotogénica", documento: documentoUnico() });
    await page.close();
  });

  test("sin consentimiento fotográfico no se sube; con él, la foto llega a la ficha", async ({ page }) => {
    const jpg = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#c99a2e" } }).jpeg().toBuffer();
    await ingresar(page, "recepcion");
    await page.goto("/fotos");

    // Foto desde la galería, cliente y envío
    // Se reintenta por si el archivo llega antes de que la página termine de cargar
    await expect(async () => {
      await page.locator('input[type="file"]').setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: jpg });
      await expect(page.getByAltText("Foto tomada")).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 15000 });
    await page.getByLabel("Buscar cliente").fill("Fotogénica");
    await page.getByRole("option", { name: new RegExp(nombre) }).click();
    await page.getByRole("button", { name: "Después" }).click();
    await page.getByPlaceholder(/Rostro/).fill("Rostro · limpieza");
    await page.getByRole("button", { name: /Enviar a la ficha/ }).click();
    await expect(page.getByText(/no tiene firmado el consentimiento fotográfico/)).toBeVisible();

    // Firma del consentimiento fotográfico
    await page.getByRole("link", { name: /Firmar el consentimiento fotográfico/ }).click();
    await page.getByRole("link", { name: /registro fotográfico/i }).click();
    await page.getByLabel(/Se leyó el texto completo/).check();
    const lienzo = page.getByLabel("Cuadro de firma");
    const caja = (await lienzo.boundingBox())!;
    await page.mouse.move(caja.x + 30, caja.y + 60);
    await page.mouse.down();
    await page.mouse.move(caja.x + 150, caja.y + 40, { steps: 8 });
    await page.mouse.up();
    await page.getByRole("button", { name: "Firmar y guardar" }).click();
    await expect(page.getByText("Documento íntegro")).toBeVisible();

    // Ahora sí
    await page.goto(`/fotos?paciente=${pacienteId}`);
    await expect(async () => {
      await page.locator('input[type="file"]').setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: jpg });
      await expect(page.getByAltText("Foto tomada")).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 15000 });
    await page.getByRole("button", { name: "Antes" }).click();
    await page.getByRole("button", { name: /Enviar a la ficha/ }).click();
    await expect(page.getByText(/1 foto subida/)).toBeVisible();

    await page.goto(`/pacientes/${pacienteId}`);
    const img = page.getByRole("img", { name: /Antes · foto/ });
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  });

  test("las fotos exigen sesión", async ({ request }) => {
    expect((await request.get("/api/fotos/1", { maxRedirects: 0 })).status()).toBeGreaterThanOrEqual(300);
  });
});
