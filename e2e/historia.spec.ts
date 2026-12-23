import { test, expect } from "@playwright/test";
import { CLAVE_DEMO, documentoUnico, FESTIVOS, idProfesional, ingresar, proximoDiaHabil, registrarPaciente, reservarPrimerHueco } from "./ayudas";

test.describe("historia clínica", () => {
  let pacienteId = 0;

  test.beforeAll(async ({ browser }) => {
    // Recepción registra al paciente y le da un turno con el Dr. Hazem (que pasa a ser su médico tratante).
    const page = await browser.newPage();
    await ingresar(page, "recepcion");
    pacienteId = await registrarPaciente(page, { nombres: "Hilda", apellidos: "Clínica", documento: documentoUnico() });
    await reservarPrimerHueco(page, await idProfesional(page, "Hazem"), proximoDiaHabil(5, FESTIVOS), pacienteId);
    await page.close();
  });

  test("el médico tratante escribe la evolución y queda firmada", async ({ page }) => {
    await ingresar(page, "hragheb");
    await page.goto(`/pacientes/${pacienteId}/consulta`);
    await page.locator('input[name="motivo"]').fill("Dolor de garganta");
    await page.locator('input[name="diagnostico"]').fill("Rinofaringitis aguda");

    // El servidor valida el CIE-10 aunque se salte la validación del navegador
    const cie = page.locator('input[name="codigoCie10"]');
    await cie.evaluate((el) => el.removeAttribute("pattern"));
    await cie.fill("XYZ");
    await page.getByRole("button", { name: "Guardar consulta" }).click();
    await expect(page.getByText(/formato CIE-10 inválido/)).toBeVisible();

    await cie.fill("j06.9");
    await page.getByRole("button", { name: "Guardar consulta" }).click();
    await expect(page).toHaveURL(new RegExp(`/pacientes/${pacienteId}$`));
    await expect(page.getByText(/Firmada por Dr\. Hazem Ragheb/)).toBeVisible();
    await expect(page.getByText("J06.9", { exact: true })).toBeVisible();
  });

  test("la plantilla estructurada se guarda, se ve por secciones y se imprime", async ({ page }) => {
    await ingresar(page, "hragheb");
    await page.goto(`/pacientes/${pacienteId}/consulta`);
    await page.locator('input[name="motivo"]').fill("Control de presión");
    await page.locator('textarea[name="anamnesis"]').fill("Refiere cefalea matutina hace una semana.");
    await page.locator('input[name="peso"]').fill("80");
    await page.locator('input[name="talla"]').fill("170");
    await expect(page.getByText(/IMC 27\.7/)).toBeVisible(); // se calcula al escribir
    await page.getByRole("button", { name: "Todo normal" }).click();
    await expect(page.locator('textarea[name="examenFisico"]')).toHaveValue(/Abdomen: blando/);
    // Al escribir el código, el nombre del diagnóstico se completa solo
    await page.locator('input[name="codigoCie10"]').fill("I10");
    await expect(page.locator('input[name="diagnostico"]')).toHaveValue("Hipertensión esencial (primaria)");
    await page.locator('textarea[name="receta"]').fill("Losartán 50 mg — 1 tableta — cada 24 horas — 30 días");
    await page.locator('input[name="control"]').fill("Control en 15 días");
    await page.getByRole("button", { name: "Guardar consulta" }).click();
    await expect(page).toHaveURL(new RegExp(`/pacientes/${pacienteId}$`));
    await expect(page.getByText("Refiere cefalea matutina hace una semana.")).toBeVisible();
    await expect(page.getByText("Control en 15 días")).toBeVisible();
    await expect(page.getByText(/Firmada por Dr\. Hazem Ragheb/).first()).toBeVisible();

    // Documento completo para imprimir: encabezado, identificación y las evoluciones firmadas
    await page.getByRole("link", { name: /Imprimir historia/ }).click();
    await expect(page).toHaveURL(new RegExp(`/pacientes/${pacienteId}/historia$`));
    // Next conserva la pantalla anterior oculta: se cuentan sólo los elementos visibles.
    await expect(page.getByRole("heading", { name: "Historia clínica", level: 1 })).toBeVisible();
    await expect(page.getByText("Identificación del paciente")).toBeVisible();
    await expect(page.getByText("Refiere cefalea matutina hace una semana.").filter({ visible: true })).toHaveCount(1);
    await expect(page.getByRole("button", { name: /Imprimir o guardar PDF/ })).toBeVisible();
  });

  test("otro médico no ve la historia sin declarar emergencia", async ({ page }) => {
    await ingresar(page, "rsalem");
    await page.goto(`/pacientes/${pacienteId}`);
    await expect(page.getByText(/No eres profesional tratante/)).toBeVisible();
    await expect(page.getByText("Rinofaringitis aguda")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Abrir con acceso de emergencia" })).toBeVisible();
  });

  test("recepción no puede escribir en la historia", async ({ page }) => {
    await ingresar(page, "recepcion");
    await page.goto(`/pacientes/${pacienteId}`);
    await expect(page.getByRole("link", { name: "Nueva consulta" })).toHaveCount(0);
    await page.goto(`/pacientes/${pacienteId}/consulta`);
    await expect(page.getByRole("heading", { name: "Sin permiso" })).toBeVisible();
  });

  test("la doctora que administra: una sola cuenta ve ingresos y además atiende y firma", async ({ page, browser }) => {
    await ingresar(page, "admin");
    await page.goto(`/pacientes/${pacienteId}/consulta`);
    await expect(page.getByRole("heading", { name: "Sin permiso" })).toBeVisible(); // administrar no basta: hace falta la ficha
    await page.goto("/usuarios");
    const alta = page.locator("form").filter({ has: page.locator('input[name="usuario"]') });
    await page.getByText("Nuevo usuario", { exact: true }).click();
    await alta.locator('input[name="nombre"]').fill("Dra. Dueña Prueba");
    await alta.locator('input[name="usuario"]').fill("duena");
    await alta.locator('select[name="rol"]').selectOption("admin");
    await alta.locator('select[name="profesionalId"]').selectOption({ label: "Dr. Hazem Ragheb" });
    await alta.locator('input[name="password"]').fill(CLAVE_DEMO);
    await alta.getByRole("button", { name: "Crear usuario" }).click();
    await expect(page.getByText("@duena")).toBeVisible();

    const dra = await (await browser.newContext()).newPage();
    await ingresar(dra, "duena", "/informe-mensual");
    await expect(dra.getByRole("heading", { name: "Informe mensual" })).toBeVisible();
    await expect(dra.getByText("Administración y consulta").first()).toBeAttached();
    await dra.goto(`/pacientes/${pacienteId}/consulta`);
    await dra.locator('input[name="motivo"]').fill("Control de la dueña");
    await dra.locator('input[name="diagnostico"]').fill("Rinofaringitis en mejoría");
    await dra.getByRole("button", { name: "Guardar consulta" }).click();
    await expect(dra).toHaveURL(new RegExp(`/pacientes/${pacienteId}$`));
    await expect(dra.getByText("Control de la dueña").filter({ visible: true }).first()).toBeVisible();
    await dra.context().close();
  });

  test("auditoría registra la consulta firmada", async ({ page }) => {
    await ingresar(page, "admin", "/auditoria");
    await expect(page.getByText(/Hilda Clínica/).first()).toBeVisible();
  });
});