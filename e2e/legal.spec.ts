import { expect, test } from "@playwright/test";
import { documentoUnico, FESTIVOS, idProfesional, ingresar, proximoDiaHabil, registrarPaciente, reservarPrimerHueco } from "./ayudas";

test("el consentimiento se firma y se puede revocar", async ({ page }) => {
  await ingresar(page, "admin", "/pacientes/1/consentimiento");
  await page.getByRole("link", { name: /datos/i }).first().click();
  const lienzo = page.locator("canvas");
  await lienzo.scrollIntoViewIfNeeded();
  const c = (await lienzo.boundingBox())!;
  await page.mouse.move(c.x + 20, c.y + 30);
  await page.mouse.down();
  await page.mouse.move(c.x + 160, c.y + 60, { steps: 8 });
  await page.mouse.up();
  await page.locator('input[name="decision"][value="acepta"]').check();
  await page.locator('input[name="lectura"]').check();
  await page.getByRole("button", { name: /firma|guardar|registrar/i }).last().click();
  await expect(page.getByText("Documento íntegro")).toBeVisible();

  await page.getByText("Revocar este consentimiento").click();
  await page.getByRole("button", { name: "Registrar revocatoria" }).click();
  await expect(page.getByText(/^REVOCADO el/)).toBeVisible();

});
test("imprimir la historia deja rastro en la auditoría", async ({ browser }) => {
  const recepcion = await browser.newPage();
  await ingresar(recepcion, "recepcion");
  const pacienteId = await registrarPaciente(recepcion, { nombres: "Iris", apellidos: "Copia", documento: documentoUnico() });
  await reservarPrimerHueco(recepcion, await idProfesional(recepcion, "Hazem"), proximoDiaHabil(7, FESTIVOS), pacienteId);

  const medico = await (await browser.newContext()).newPage();
  await ingresar(medico, "hragheb", `/pacientes/${pacienteId}/historia`);
  await medico.getByLabel("Copia para").fill("Juzgado de prueba");
  const imprimir = medico.getByRole("link", { name: "Imprimir", exact: true });
  await expect(imprimir).toHaveAttribute("href", /para=Juzgado/);
  const pdf = await medico.request.get((await imprimir.getAttribute("href"))!);
  expect(pdf.headers()["content-disposition"]).toMatch(/^inline/);
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

  const admin = await (await browser.newContext()).newPage();
  await ingresar(admin, "admin", "/auditoria");
  await expect(admin.getByText(/para: Juzgado de prueba/).first()).toBeVisible();
});