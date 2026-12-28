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
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`/pacientes/${pacienteId}/consulta`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    const columnaPatologicos = await page.locator('textarea[name="antecedentesPatologicos"]').evaluate((el) => el.getBoundingClientRect().x);
    const columnaAlergicos = await page.locator('textarea[name="antecedentesAlergicos"]').evaluate((el) => el.getBoundingClientRect().x);
    expect(Math.abs(columnaPatologicos - columnaAlergicos)).toBeLessThan(2);
    await page.locator('input[name="motivo"]').fill("Control de presión");
    await page.getByText("Información clínica complementaria").click();
    await page.locator('textarea[name="anamnesis"]').fill("Refiere cefalea matutina hace una semana.");
    await page.locator('textarea[name="antecedentesPatologicos"]').fill("Hipertensión arterial");
    await page.locator('textarea[name="antecedentesAlergicos"]').fill("Niega alergias");
    await page.locator('textarea[name="evaluacionGeneral"]').fill("Paciente en buen estado general.");
    await page.locator('textarea[name="analisisZona"]').fill("Piel íntegra, sin lesiones activas.");
    await page.locator('textarea[name="expectativas"]').fill("Disminuir la pigmentación.");
    await page.locator('input[name="peso"]').fill("80");
    await page.locator('input[name="talla"]').fill("170");
    await expect(page.getByText(/IMC 27\.7/)).toBeVisible(); // se calcula al escribir
    await page.getByRole("button", { name: "Todo normal" }).click();
    await expect(page.locator('textarea[name="examenFisico"]')).toHaveValue(/Abdomen: blando/);
    // Al escribir el código, el nombre del diagnóstico se completa solo
    await page.locator('input[name="codigoCie10"]').fill("I10");
    await expect(page.locator('input[name="diagnostico"]')).toHaveValue("Hipertensión esencial (primaria)");
    await page.getByText("Indicaciones adicionales").click();
    await page.locator('textarea[name="receta"]').fill("Losartán 50 mg — 1 tableta — cada 24 horas — 30 días");
    await page.locator('input[name="control"]').fill("Control en 15 días");
    await page.getByRole("button", { name: "Guardar consulta" }).click();
    await expect(page).toHaveURL(new RegExp(`/pacientes/${pacienteId}$`));
    await expect(page.getByText("Refiere cefalea matutina hace una semana.")).toBeVisible();
    await expect(page.getByText("Hipertensión arterial", { exact: true })).toBeVisible();
    await expect(page.getByText("Niega alergias", { exact: true })).toBeVisible();
    await expect(page.getByText("Paciente en buen estado general.", { exact: true })).toBeVisible();
    await expect(page.getByText("Piel íntegra, sin lesiones activas.", { exact: true })).toBeVisible();
    await expect(page.getByText("Disminuir la pigmentación.", { exact: true })).toBeVisible();
    await expect(page.getByText("Control en 15 días")).toBeVisible();
    await expect(page.getByText(/Firmada por Dr\. Hazem Ragheb/).first()).toBeVisible();

    // Cada paciente tiene una pestaña dedicada a su historia clínica.
    const pestanaHistoria = page.getByRole("link", { name: "Historia clínica", exact: true });
    await expect(pestanaHistoria).toBeVisible();
    await pestanaHistoria.click();
    await expect(page).toHaveURL(new RegExp(`/pacientes/${pacienteId}/historia$`));
    await expect(page.getByRole("heading", { name: "Hilda Clínica", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Historia clínica", exact: true })).toHaveAttribute("aria-current", "page");
    // La pestaña muestra el documento completo para imprimir: encabezado, identificación y evoluciones firmadas.
    // Next conserva la pantalla anterior oculta: se cuentan sólo los elementos visibles.
    await expect(page.getByRole("heading", { name: "Historia clínica", level: 1 })).toBeVisible();
    await expect(page.getByText("Identificación del paciente")).toBeVisible();
    await expect(page.getByText("Refiere cefalea matutina hace una semana.").filter({ visible: true })).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Imprimir", exact: true })).toBeVisible();
  });

  test("la ficha de aparatología se guarda y edita por paciente en móvil", async ({ page }) => {
    await ingresar(page, "hragheb");
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`/pacientes/${pacienteId}/aparatologia`);
    await expect(page.getByRole("heading", { name: "Hilda Clínica", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Nueva consulta" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await page.locator('textarea[name="zonasATratar"]').fill("Rostro");
    await page.locator('textarea[name="problemaEstetico"]').fill("Manchas");
    await page.locator('input[name="peso"]').fill("68");
    await page.locator('input[name="estatura"]').fill("170");
    await expect(page.locator("output")).toContainText("23.5");
    await page.getByRole("button", { name: "Guardar ficha" }).click();
    await expect(page.getByText("Ficha guardada.", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.locator('textarea[name="zonasATratar"]')).toHaveValue("Rostro");
    await page.locator('textarea[name="zonasATratar"]').fill("Piernas");
    await page.getByRole("button", { name: "Guardar ficha" }).click();
    await expect(page.getByText("Ficha guardada.", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.locator('textarea[name="zonasATratar"]')).toHaveValue("Piernas");
  });

  test("la ficha nutricional es única por paciente y conserva sus cambios en móvil", async ({ page }) => {
    await ingresar(page, "hragheb");
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`/pacientes/${pacienteId}/nutricion`);
    await expect(page.getByRole("heading", { name: "Hilda Clínica", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Imprimir historia" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await expect(page.getByRole("heading", { name: "Ficha nutricional" }).first()).toBeVisible();
    await page.locator('textarea[name="motivoConsulta"]').fill("Mejorar hábitos alimentarios");
    await page.locator('input[name="objetivos"][value="perder_peso"]').check();
    await page.locator('input[name="objetivos"][value="otros"]').check();
    await page.locator('textarea[name="objetivoOtros"]').fill("Mejorar energía durante el día");
    await page.locator('input[name="pesoKg"]').fill("80");
    await page.locator('input[name="tallaM"]').fill("1.70");
    await expect(page.getByText(/27\.7/)).toBeVisible();
    await page.locator('input[name="pesoHabitual"]').fill("82");
    await page.locator('input[name="pesoIdeal"]').fill("70");
    await page.locator('textarea[name="diagnosticoNutricional"]').fill("Exceso de peso");
    await page.locator('textarea[name="objetivoNutricional"]').fill("Plan gradual de alimentación equilibrada");
    await page.locator('textarea[name="planLunes"]').fill("Desayuno: fruta, avena y yogur");
    await page.locator('textarea[name="recomendacionesGenerales"]').fill("Tomar agua durante el día");
    await page.getByRole("button", { name: "Guardar ficha" }).click();
    await expect(page.getByText("Ficha nutricional guardada.")).toBeVisible();
    await page.reload();
    await expect(page.locator('textarea[name="motivoConsulta"]')).toHaveValue("Mejorar hábitos alimentarios");
    await expect(page.locator('textarea[name="objetivoOtros"]')).toHaveValue("Mejorar energía durante el día");
    await expect(page.locator('textarea[name="planLunes"]')).toHaveValue("Desayuno: fruta, avena y yogur");
    await page.locator('textarea[name="motivoConsulta"]').fill("Seguimiento nutricional");
    await page.getByRole("button", { name: "Guardar ficha" }).click();
    await expect(page.getByText("Ficha nutricional guardada.")).toBeVisible();
    await page.reload();
    await expect(page.locator('textarea[name="motivoConsulta"]')).toHaveValue("Seguimiento nutricional");
  });

  test("otro médico no ve la historia sin declarar emergencia", async ({ page }) => {
    await ingresar(page, "rsalem");
    await page.goto(`/pacientes/${pacienteId}`);
    await expect(page.getByText(/No eres profesional tratante/)).toBeVisible();
    await expect(page.getByText("Rinofaringitis aguda")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Abrir con acceso de emergencia" })).toBeVisible();
    await page.goto(`/pacientes/${pacienteId}/aparatologia`);
    await expect(page.getByText("Historia clínica reservada")).toBeVisible();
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
    await page.goto(`/pacientes/${pacienteId}/nutricion`);
    await expect(page.getByText("Historia clínica reservada")).toBeVisible(); // administrar sin ficha clínica no abre historias ajenas

    const profesionalId = await idProfesional(page, "Salem");
    await page.goto("/usuarios");
    const alta = page.locator("form").filter({ has: page.locator('input[name="usuario"]') });
    await page.getByText("Nuevo usuario", { exact: true }).click();
    await alta.locator('input[name="nombre"]').fill("Dra. Dueña Prueba");
    await alta.locator('input[name="usuario"]').fill("duena");
    await alta.locator('select[name="rol"]').selectOption("admin");
    await alta.locator('select[name="profesionalId"]').selectOption(String(profesionalId));
    await alta.locator('input[name="password"]').fill(CLAVE_DEMO);
    await alta.getByRole("button", { name: "Crear usuario" }).click();
    await expect(page.getByText("@duena")).toBeVisible();

    const pacienteSinTurno = await registrarPaciente(page, {
      nombres: "María",
      apellidos: "Sin Turno",
      documento: documentoUnico(),
    });
    const dra = await (await browser.newContext()).newPage();
    await ingresar(dra, "duena", "/informe-mensual");
    await expect(dra.getByRole("heading", { name: "Informe mensual" })).toBeVisible();
    await expect(dra.getByText("Administración y consulta").first()).toBeAttached();
    await dra.goto(`/pacientes/${pacienteSinTurno}/nutricion`);
    await expect(dra.getByRole("heading", { name: "Ficha nutricional" }).first()).toBeVisible();
    await expect(dra.getByText("Historia clínica reservada")).toHaveCount(0);
    await dra.goto("/historias");
    await expect(dra.getByText("Hilda Clínica").first()).toBeVisible(); // también lista historias de otros tratantes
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