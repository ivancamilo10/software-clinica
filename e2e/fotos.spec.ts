import { test, expect } from "@playwright/test";
import sharp from "sharp";
import { documentoUnico, firmar, ingresar, registrarPaciente } from "./ayudas";

// Cámara de mentira de Chromium: da imagen sin pedir permiso.
test.use({ launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"], executablePath: process.env.PW_CHROMIUM || undefined }, permissions: ["camera"] });

test.describe("fotos antes y después", () => {
  test.describe.configure({ mode: "serial" });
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

    // Sin autorización, la cámara lo dice al elegir al paciente y lleva directo a firmar
    await page.getByRole("textbox", { name: "Buscar paciente" }).fill("Fotogénica");
    await page.getByRole("button", { name: new RegExp(nombre) }).click();
    await expect(page.getByText("Falta que autorice las fotos")).toBeVisible();
    const negada = await page.request.post("/api/fotos", {
      multipart: { pacienteId: String(pacienteId), tipo: "antes", zona: "Rostro", foto: { name: "f.jpg", mimeType: "image/jpeg", buffer: jpg }, miniatura: { name: "m.jpg", mimeType: "image/jpeg", buffer: jpg } },
    });
    expect(negada.status()).toBe(409);
    await page.getByRole("link", { name: /Firmar el consentimiento fotográfico/ }).click();
    await page.getByLabel(/Se leyó el texto completo/).check();
    await firmar(page);
    await page.getByRole("button", { name: "Firmar y guardar" }).click();
    await page.getByRole("link", { name: "Tomar las fotos" }).click();

    // Zona, disparo y nada más: la foto llega sola a la ficha
    await page.getByRole("button", { name: "Rostro" }).click();
    await page.getByRole("button", { name: "Tomar foto" }).click();
    await expect(page.getByText("1 foto guardada en la ficha")).toBeVisible({ timeout: 15_000 });

    // Una movida se deshace y no queda en ninguna parte
    await page.getByRole("button", { name: "Tomar foto" }).click();
    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(page.getByRole("button", { name: "Deshacer" })).toHaveCount(0);

    // Al salir de la pantalla, la que estaba esperando sube igual
    await page.getByRole("button", { name: "Cuello" }).click();
    const subida = page.waitForResponse("**/api/fotos");
    await page.getByRole("button", { name: "Tomar foto" }).click();
    await expect(page.getByRole("button", { name: "Deshacer" })).toBeVisible();
    await page.getByRole("link", { name: "Ver sus fotos" }).click();
    expect((await subida).status()).toBe(200);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Cuello" })).toBeVisible();
    await expect(page.getByRole("img", { name: /^Antes, / })).toHaveCount(2);
  });

  test("el después se propone solo, con la foto de antes de guía, y se comparan", async ({ page }) => {
    const jpg = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#d8a48f" } }).jpeg().toBuffer();
    await ingresar(page, "recepcion");
    await page.goto(`/fotos?paciente=${pacienteId}`);
    await page.getByRole("button", { name: "Rostro" }).click();
    await expect(page.getByRole("button", { name: "Después" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByAltText("Guía: foto de antes")).toBeVisible();

    // Se cae internet: la foto espera y sube sola al volver
    await page.context().setOffline(true);
    await page.locator("input[data-galeria]").setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: jpg });
    await expect(page.getByText(/Sin internet/)).toBeVisible({ timeout: 10_000 });
    await page.context().setOffline(false);
    await expect(page.getByText("1 foto guardada en la ficha")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("heading", { name: "Así cambió: Rostro" })).toBeVisible();
    if (process.env.VER) await page.screenshot({ path: "/tmp/shots/f-camara.png", fullPage: true });

    await page.goto(`/pacientes/${pacienteId}`);
    await page.getByRole("link", { name: "Comparar antes y después" }).click();
    const linea = page.getByRole("slider", { name: "Comparar antes y después de Rostro" });
    await linea.fill("20");
    await expect(page.getByAltText("Rostro, antes")).toHaveCSS("clip-path", /80%/);
    await expect.poll(() => page.getByAltText("Rostro, después").evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    if (process.env.VER) await page.screenshot({ path: "/tmp/shots/f-comparar.png", fullPage: true });
    if (process.env.VER) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/fotos");
      await page.waitForTimeout(500);
      await page.screenshot({ path: "/tmp/shots/f-movil1.png" });
      await page.goto(`/fotos?paciente=${pacienteId}`);
      await page.getByRole("button", { name: "Rostro" }).click();
      await page.waitForTimeout(1200);
      await page.screenshot({ path: "/tmp/shots/f-movil2.png", fullPage: true });
    }
  });

  test("las fotos exigen sesión", async ({ request }) => {
    expect((await request.get("/api/fotos/1", { maxRedirects: 0 })).status()).toBeGreaterThanOrEqual(300);
  });

  test("el consentimiento del procedimiento muestra el antes y el después sin cambiar lo firmado", async ({ page }) => {
    const jpg = async (c: string) => await sharp({ create: { width: 800, height: 600, channels: 3, background: c } }).jpeg().toBuffer();
    const subir = async (tipo: string, zona: string, c: string) => {
      const b = await jpg(c);
      const r = await page.request.post("/api/fotos", { multipart: { pacienteId: String(pacienteId), tipo, zona, foto: { name: "f.jpg", mimeType: "image/jpeg", buffer: b }, miniatura: { name: "m.jpg", mimeType: "image/jpeg", buffer: b } } });
      expect(r.ok()).toBe(true);
    };
    await ingresar(page, "recepcion");
    await subir("antes", "Cuello", "#aa7755");
    await page.goto(`/pacientes/${pacienteId}/consentimiento`);
    await page.getByRole("link", { name: /Consentimiento para láser/ }).click();
    await page.locator('input[name="procedimiento"]').last().fill("Láser en cuello");
    await page.getByLabel(/Se leyó el texto completo/).check();
    await firmar(page);
    await page.getByRole("button", { name: "Firmar y guardar" }).click();
    await expect(page.getByRole("heading", { name: "Antes y después" })).toBeVisible();
    const url = page.url().split("?")[0];
    await expect(page.getByText(/Huella SHA-256/)).toBeVisible();
    const huella = (await page.locator("body").innerText()).match(/[0-9a-f]{64}/)?.[0];
    // Hay varias zonas con fotos: se elige la tratada
    for (const c of await page.locator('input[name="zona"]:checked').all()) await c.uncheck();
    await page.getByRole("checkbox", { name: "Cuello" }).check();
    await page.getByRole("button", { name: "Mostrar estas fotos" }).click();
    await expect(page.getByText("Pendiente: se toma en el control")).toBeVisible();

    await subir("despues", "Cuello", "#ddbb99");
    await page.goto(url);
    expect(huella).toBeTruthy();
    await expect(page.getByText(huella!)).toBeVisible();
    await expect(page.getByText("Documento íntegro")).toBeVisible();
    await expect(page.getByText("Pendiente: se toma en el control")).toHaveCount(0);
    const pdf = await page.request.get(url + "/con-fotos");
    expect(pdf.headers()["content-type"]).toBe("application/pdf");

    // Quien no puede ver fotos no recibe el anexo
    await page.context().clearCookies();
    await ingresar(page, "auditor");
    expect((await page.request.get(url + "/con-fotos")).status()).toBe(403);
  });
});
