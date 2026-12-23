import { expect, test } from "@playwright/test";
import { documentoUnico, FESTIVOS, idProfesional, ingresar, proximoDiaHabil, registrarPaciente, reservarPrimerHueco } from "./ayudas";

test.use({
  permissions: ["microphone"],
  launchOptions: { ...(process.env.PW_CHROMIUM && { executablePath: process.env.PW_CHROMIUM }), args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
});

test("el dictado llena el borrador sólo con la autorización del paciente", async ({ browser }) => {
  const recepcion = await (await browser.newContext()).newPage();
  await ingresar(recepcion, "recepcion");
  const pacienteId = await registrarPaciente(recepcion, { nombres: "Vera", apellidos: "Dictado", documento: documentoUnico() });
  await reservarPrimerHueco(recepcion, await idProfesional(recepcion, "Hazem"), proximoDiaHabil(11, FESTIVOS), pacienteId);

  const contexto = await browser.newContext({ permissions: ["microphone"] });
  const medico = await contexto.newPage();
  await ingresar(medico, "hragheb", `/pacientes/${pacienteId}/consulta`);
  await expect(medico.getByText(/debe firmar la autorización/)).toBeVisible();
  const sinPermiso = await medico.request.post("/api/ia/resumen", { data: { pacienteId } });
  expect(sinPermiso.status()).toBe(409);

  await medico.goto(`/pacientes/${pacienteId}/consentimiento`);
  await medico.getByRole("link", { name: /datos/i }).first().click();
  const lienzo = medico.locator("canvas");
  await lienzo.scrollIntoViewIfNeeded();
  const c = (await lienzo.boundingBox())!;
  await medico.mouse.move(c.x + 20, c.y + 30);
  await medico.mouse.down();
  await medico.mouse.move(c.x + 160, c.y + 60, { steps: 8 });
  await medico.mouse.up();
  await medico.locator('input[name="decision"][value="acepta"]').check();
  await medico.locator('input[name="lectura"]').check();
  await medico.getByRole("button", { name: /firma|guardar|registrar/i }).last().click();
  await expect(medico.getByText("Documento íntegro")).toBeVisible();

  await medico.goto(`/pacientes/${pacienteId}/consulta`);
  await medico.getByRole("button", { name: "Dictar consulta" }).click();
  await medico.waitForTimeout(1500);
  await medico.getByRole("button", { name: /Terminar dictado/ }).click();
  await expect(medico.getByText(/Borrador puesto/)).toBeVisible();
  await expect(medico.locator('textarea[name="anamnesis"]')).toHaveValue(/manchas/);
});