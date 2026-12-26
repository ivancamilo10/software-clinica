import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { documentoUnico, firmar, ingresar, registrarPaciente } from "./ayudas";

const ficha = async (page: Page) => {
  await page.goto("/pacientes?q=000000");
  await page.getByRole("link", { name: /Paciente de Prueba/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Paciente de Prueba" })).toBeVisible();
  return Number(page.url().match(/pacientes\/(\d+)/)![1]);
};

test.use({ actionTimeout: 10_000 });

test.describe("novedades", () => {
  test.describe.configure({ mode: "serial" });

  test("compartir: crea la imagen y el video con el logo", async ({ page }) => {
    await ingresar(page, "recepcion");
    const id = await ficha(page);
    await page.goto(`/pacientes/${id}/fotos`);
    await page.getByRole("button", { name: "Compartir" }).click();

    // El nombre del paciente no puede ir en el título
    await page.getByLabel(/^Título/).fill("Resultado de Prueba");
    await page.getByRole("button", { name: "Crear imagen" }).click();
    await expect(page.getByText(/no puede llevar el nombre/)).toBeVisible();

    await page.getByLabel(/^Título/).fill("Láser para manchas");
    await page.getByRole("button", { name: "Crear imagen" }).click();
    await expect(page.getByText("Imagen lista")).toBeVisible();
    const descarga = page.waitForEvent("download");
    await page.getByRole("link", { name: "Descargar" }).click();
    expect((await descarga).suggestedFilename()).toBe("antes-y-despues.jpg");

    await page.getByLabel("Para publicar").check();
    await page.getByRole("button", { name: "Crear video" }).click();
    await expect(page.getByText("Video listo")).toBeVisible({ timeout: 25_000 });
    const video = await page.getByRole("link", { name: "Descargar" }).evaluate(async (a: HTMLAnchorElement) => {
      const v = document.createElement("video");
      v.src = a.href;
      await new Promise((ok, mal) => ((v.onloadeddata = ok), (v.onerror = mal)));
      return [v.videoWidth, v.videoHeight];
    });
    expect(video).toEqual([1080, 1920]);
  });

  test("vitrina: se presenta sin nombre y desaparece al revocar la autorización", async ({ page }) => {
    await ingresar(page, "recepcion");
    const id = await ficha(page);
    await page.goto("/vitrina");
    await expect(page.getByText("Paciente de Prueba")).toHaveCount(0);
    await page.getByRole("button", { name: "Presentar en pantalla completa" }).click();
    const d = page.getByRole("dialog", { name: "Presentación de resultados" });
    await expect(d.getByText("Láser para manchas (ilustración)")).toBeVisible();
    await expect(d.getByRole("slider")).toBeVisible();
    await d.getByRole("button", { name: "Cerrar presentación" }).click();
    await expect(d).toHaveCount(0);

    await page.goto(`/pacientes/${id}`);
    await page.getByRole("link", { name: /Autorización para mostrar y publicar/ }).first().click();
    await page.getByText("Revocar este consentimiento").click();
    await page.locator('input[name="solicitante"]').fill("La paciente");
    await page.getByRole("button", { name: "Registrar revocatoria" }).click();
    await expect(page.getByText(/Revocado/i).first()).toBeVisible();
    await page.goto("/vitrina");
    await expect(page.getByRole("heading", { name: "Todavía no hay casos" })).toBeVisible();

    // Sin autorización no se puede publicar, y lleva directo a firmarla
    await page.goto(`/pacientes/${id}/fotos`);
    await page.getByRole("button", { name: "Compartir" }).click();
    await expect(page.getByLabel("Para publicar")).toBeDisabled();
    await page.getByRole("link", { name: "Firmarla ahora" }).click();
    await page.getByLabel(/Se leyó el texto completo/).check();
    await firmar(page);
    await page.getByRole("button", { name: "Firmar y guardar" }).click();
    await page.getByRole("link", { name: "Ir a sus fotos" }).click();
    // El panel sigue abierto, como quedó antes de ir a firmar
    await expect(page.getByLabel("Para publicar")).toBeEnabled();
  });

  test("historia de prueba: se edita, se borra completa y se vuelve a crear; una real no", async ({ page }) => {
    await ingresar(page, "hragheb"); // quien atiende
    await page.goto("/historias?q=000000"); // se encuentra por documento
    const ley = page.getByRole("region", { name: "Historia clínica basada en la ley colombiana" });
    await expect(ley.getByText(/consultas firmadas están intactas/)).toBeVisible();
    await expect(ley.getByText("Resolución 839 de 2017").first()).toBeVisible();
    await expect(ley.getByText("Resolución 1799 de 2026")).toBeVisible();
    if (process.env.CAPTURA) {
      await page.screenshot({ path: `${process.env.CAPTURA}/ley.png`, fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: `${process.env.CAPTURA}/ley-movil.png`, fullPage: true });
      await page.setViewportSize({ width: 1280, height: 720 });
    }
    await expect(page.getByRole("link", { name: /Paciente de Prueba/ })).toHaveCount(3);
    const id = await ficha(page);
    await expect(page.getByText("Paciente inventado, para practicar.")).toBeVisible();
    await page.getByRole("link", { name: "Editar consulta" }).first().click();
    const motivo = page.locator('input[name="motivo"]');
    await expect(motivo).toHaveValue("Control de manchas después del láser");
    await motivo.fill("Motivo corregido en la práctica");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Motivo corregido en la práctica").first()).toBeVisible();
    await expect(page.getByText(/alterad/i)).toHaveCount(0); // la huella se recalcula

    await page.context().clearCookies();
    await ingresar(page, "admin");
    page.on("dialog", (x) => x.accept());
    await page.goto(`/pacientes/${id}/fotos`);
    await page.getByTitle("Eliminar esta foto").first().click();
    await expect(page.getByTitle("Eliminar esta foto")).toHaveCount(1);

    await page.goto(`/pacientes/${id}`);
    await page.getByTitle("Eliminar Paciente de Prueba").click();
    await expect(page).toHaveURL(/\/pacientes$/);
    expect((await page.goto(`/pacientes/${id}`))!.ok() && (await page.getByText("Paciente de Prueba").count())).toBeFalsy();
    await page.goto("/pacientes");
    await page.getByRole("button", { name: "Crear historia de ejemplo" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Paciente de Prueba" })).toBeVisible();

    // En una historia real no hay cómo editar ni borrar lo firmado
    await page.goto("/pacientes/1");
    await expect(page.getByRole("link", { name: "Editar consulta" })).toHaveCount(0);
  });

  test("vitrina: ofrece el antes y después de la galería, pide la autorización y reemplaza la ilustración", async ({ page }) => {
    await ingresar(page, "recepcion");
    const id = await registrarPaciente(page, { nombres: "Violeta", apellidos: "Vitrinera", documento: documentoUnico() });
    const autorizar = async (tipo: string) => {
      await page.getByLabel(/Se leyó el texto completo/).check();
      await firmar(page);
      await page.getByRole("button", { name: "Firmar y guardar" }).click();
      await expect(page.getByRole("link", { name: tipo })).toBeVisible();
    };
    await page.goto(`/pacientes/${id}/consentimiento?tipo=imagenes`);
    await autorizar("Tomar las fotos");
    for (const [tipo, fondo] of [["antes", "#b98"], ["despues", "#eca"]]) {
      const buffer = await sharp({ create: { width: 600, height: 800, channels: 3, background: fondo } }).jpeg().toBuffer();
      const foto = { name: "f.jpg", mimeType: "image/jpeg", buffer };
      expect((await page.request.post("/api/fotos", { multipart: { pacienteId: String(id), tipo, zona: "Frente", foto, miniatura: foto } })).status()).toBe(200);
    }

    // La galería reúne a todos los pacientes, sin pedir la autorización de difusión: es de uso interno.
    await page.goto("/galeria");
    const caso = page.getByRole("button", { name: "Comparar Frente de Violeta Vitrinera" });
    await expect(caso).toBeVisible();
    await expect(page.getByRole("button", { name: /^Comparar .* de Paciente de Prueba$/ }).first()).toBeVisible();
    if (process.env.CAPTURA) await page.screenshot({ path: `${process.env.CAPTURA}/galeria.png` });
    await page.getByRole("link", { name: /^Frente \(/ }).click();
    await expect(page.getByRole("button", { name: /Comparar Mejillas/ })).toHaveCount(0);
    await caso.click();
    await expect(page.getByRole("dialog").getByRole("slider")).toBeVisible();
    if (process.env.CAPTURA) await page.screenshot({ path: `${process.env.CAPTURA}/galeria-caso.png` });
    await page.getByRole("button", { name: "Cerrar", exact: true }).click();
    await page.goto("/galeria?q=vitrinera%20violeta");
    await expect(page.getByRole("button", { name: /^Comparar / })).toHaveCount(1);
    await page.goto("/galeria?q=nadie-con-este-nombre");
    await expect(page.getByText("Ningún antes y después coincide con la búsqueda.")).toBeVisible();
    if (process.env.CAPTURA) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/galeria");
      await expect(caso).toBeVisible();
      await page.screenshot({ path: `${process.env.CAPTURA}/galeria-movil.png` });
      await page.setViewportSize({ width: 1280, height: 720 });
    }

    await page.goto("/vitrina");
    await expect(page.getByText("Vitrinera")).toHaveCount(0); // los nombres sólo al abrir la lista
    await page.getByRole("button", { name: /Agregar de la galería/ }).click();
    const fila = page.getByRole("listitem").filter({ hasText: "Violeta Vitrinera" });
    await expect(fila.getByRole("button", { name: "Agregar" })).toHaveCount(0);
    await fila.getByRole("link", { name: "Pedir la autorización" }).click();
    await autorizar("Ir a sus fotos");

    await page.goto("/vitrina");
    await page.getByRole("button", { name: /Agregar de la galería/ }).click();
    await fila.getByLabel(/^Título/).fill("Rejuvenecimiento de frente");
    await fila.getByRole("button", { name: "Agregar" }).click();
    await expect(page.getByRole("heading", { name: "Rejuvenecimiento de frente" })).toBeVisible();
    await expect(page.getByText(/ilustración/)).toHaveCount(0);
    if (process.env.CAPTURA) await page.screenshot({ path: `${process.env.CAPTURA}/vitrina.png` });
    await page.getByRole("button", { name: "Quitar" }).click();
    await expect(page.getByRole("heading", { name: "Rejuvenecimiento de frente" })).toHaveCount(0);
  });

  test("importar: reconoce columnas, corrige aquí mismo y no duplica al repetir", async ({ page }) => {
    const n = String(Date.now()).slice(-8);
    const csv = `Reporte de clientes;;;;\nNombre completo;Cédula;Celular;Saldo a favor;Deuda\nZoraida Importada Uno;71${n};3001112233;$ 250.000;\nYamile Importada Dos;72${n};3001112244;;180.000\nXimena Importada Tres;;3001112255;;\n`;
    await ingresar(page, "admin");
    for (const vez of [1, 2]) {
      await page.goto("/pacientes/importar");
      await expect(async () => {
        await page.locator('input[type="file"]').setInputFiles({ name: "clientes.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
        await expect(page.getByRole("heading", { name: "Por corregir (1)" })).toBeVisible({ timeout: 2_000 });
      }).toPass({ timeout: 15_000 }); // hasta que la página responde
      await expect(page.getByText("falta el documento")).toBeVisible();
      await page.getByRole("textbox", { name: "Documento" }).fill(`73${n}`);
      await expect(page.getByText("Corregido")).toBeVisible();
      await page.getByRole("button", { name: "Importar 3 pacientes" }).click();
      await expect(page.getByRole("heading", { name: "Importación terminada" })).toBeVisible();
      await expect(page.getByText("Pacientes nuevos").locator("..")).toContainText(vez === 1 ? "3" : "0");
      await expect(page.getByText("Saldos a favor cargados").locator("..")).toContainText(vez === 1 ? "1" : "0");
      await expect(page.getByText("Deudas cargadas").locator("..")).toContainText(vez === 1 ? "1" : "0");
    }
    await page.goto("/deudas?q=Yamile");
    await expect(page.getByText("180.000").first()).toBeVisible();
    // La asesora no importa
    await page.context().clearCookies();
    await ingresar(page, "recepcion");
    await page.goto("/pacientes/importar");
    await expect(page.locator('input[type="file"]')).toHaveCount(0);
  });

  test("por recuperar: escribe por WhatsApp y pasa a «Ya se les escribió»", async ({ page, context }) => {
    await context.route(/wa\.me/, (r) => r.fulfill({ body: "ok" }));
    await ingresar(page, "recepcion");
    await page.goto("/recuperar?meses=3");
    const escribir = page.getByRole("link", { name: "Escribirle" }).first();
    await expect(escribir).toBeVisible();
    const href = decodeURIComponent((await escribir.getAttribute("href"))!);
    expect(href).toMatch(/wa\.me\/57\d{10}\?text=Hola /);
    await escribir.click();
    await expect(page.getByRole("heading", { name: /Ya se les escribió \(1\)/ })).toBeVisible();
    await expect(page.getByText(/se le escribió a 1/)).toBeVisible();
  });
});
