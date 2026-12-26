import { test, expect } from "@playwright/test";
import { documentoUnico, ingresar, registrarPaciente } from "./ayudas";

test.describe("consentimiento informado", () => {
  let pacienteId = 0;

  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage();
    await ingresar(page, "recepcion");
    pacienteId = await registrarPaciente(page, { nombres: "Clara", apellidos: "Consiente", documento: documentoUnico() });
    await page.close();
  });

  test("recepción firma un consentimiento en pantalla y queda íntegro", async ({ page }) => {
    await ingresar(page, "recepcion");
    await page.goto(`/pacientes/${pacienteId}`);
    await expect(page.getByText(/Falta la autorización de tratamiento de datos/)).toBeVisible();

    await page.goto(`/pacientes/${pacienteId}/consentimiento`);
    await page.getByRole("link", { name: /Autorización para el tratamiento de datos/ }).click();
    await expect(page.getByText(/Clara Consiente/).first()).toBeVisible();

    // Sin firma el servidor rechaza
    await page.getByLabel(/Se leyó el texto completo/).check();
    await page.getByRole("button", { name: "Firmar y guardar" }).click();
    await expect(page.getByText(/falta la firma/i)).toBeVisible();

    // Firma con el ratón
    const lienzo = page.getByLabel("Cuadro de firma");
    const caja = (await lienzo.boundingBox())!;
    await page.mouse.move(caja.x + 30, caja.y + 60);
    await page.mouse.down();
    await page.mouse.move(caja.x + 120, caja.y + 30, { steps: 8 });
    await page.mouse.move(caja.x + 200, caja.y + 90, { steps: 8 });
    await page.mouse.up();
    await page.getByRole("button", { name: "Firmar y guardar" }).click();

    await expect(page).toHaveURL(new RegExp(`/pacientes/${pacienteId}/consentimiento/\\d+$`));
    await expect(page.getByText("Documento íntegro")).toBeVisible();
    await expect(page.getByText("El paciente ACEPTA")).toBeVisible();
    await expect(page.getByRole("img", { name: /Firma de Clara Consiente/ })).toBeVisible();

    // La ficha ya no avisa y lista el documento
    await page.goto(`/pacientes/${pacienteId}`);
    await expect(page.getByText(/Falta la autorización/)).toHaveCount(0);
    await expect(page.getByText("Autorización para el tratamiento de datos personales").first()).toBeVisible();
  });

  test("se firma desde Consentimientos y desde la ficha, sin pasar por las fotos", async ({ page }) => {
    await ingresar(page, "admin");
    await page.goto("/consentimientos");
    await page.getByRole("main").getByRole("combobox").first().fill("Clara Consiente");
    await page.getByRole("option", { name: /Clara Consiente/ }).first().click();
    await page.getByRole("button", { name: "Elegir consentimiento" }).click();
    await expect(page).toHaveURL(/\/pacientes\/\d+\/consentimiento$/);
    await expect(page.getByRole("heading", { name: "¿Qué consentimiento va a firmar?" })).toBeVisible();
    await page.goto(`/pacientes/${pacienteId}`);
    await page.getByRole("link", { name: "Consentimientos", exact: true }).last().click();
    await expect(page.getByRole("heading", { name: "Ya firmados" })).toBeVisible();
    if (process.env.CAPTURA) await page.screenshot({ path: `${process.env.CAPTURA}/firma.png`, fullPage: true });
    await page.goto("/consentimientos");
    if (process.env.CAPTURA) await page.screenshot({ path: `${process.env.CAPTURA}/textos.png` });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/pacientes/${pacienteId}/consentimiento`);
    await expect(page.getByRole("heading", { name: "Ya firmados" })).toBeVisible();
    if (process.env.CAPTURA) await page.screenshot({ path: `${process.env.CAPTURA}/movil.png` });
  });

  test("el administrador edita un texto y sube su versión", async ({ page }) => {
    await ingresar(page, "admin");
    await page.goto("/consentimientos");
    await expect(page.getByText(/borradores/)).toBeVisible();
    await page.getByText("Consentimiento informado para procedimiento").first().click();
    const texto = page.locator("details[open] textarea[name='texto']");
    await texto.fill((await texto.inputValue()) + "\n\nSe me entregó copia de este documento.");
    await page.locator("details[open]").getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Cambios guardados.")).toBeVisible();
    await expect(page.getByText(/versión 2/).first()).toBeVisible();
  });

  test("un médico no puede entrar a administrar los textos", async ({ page }) => {
    await ingresar(page, "hragheb");
    await page.goto("/consentimientos");
    await expect(page.getByRole("heading", { name: "Sin permiso" })).toBeVisible();
  });
});
