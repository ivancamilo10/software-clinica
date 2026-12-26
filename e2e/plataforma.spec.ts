import { expect, test } from "@playwright/test";
import { documentoUnico, FESTIVOS, firmar, idProfesional, ingresar, proximoDiaHabil, registrarPaciente, reservarPrimerHueco } from "./ayudas";

test("consentimiento por enlace: el paciente firma sin sesión y queda el PDF inalterable", async ({ page, browser }) => {
  await ingresar(page, "recepcion");
  const documento = documentoUnico();
  const id = await registrarPaciente(page, { nombres: "Celia", apellidos: "Distancia", documento });
  await page.goto(`/pacientes/${id}/editar`);
  await page.locator('input[name="telefono"]').fill("3001234567");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page).toHaveURL(new RegExp(`/pacientes/${id}$`));

  await page.goto(`/pacientes/${id}/consentimiento`);
  await page.getByRole("link", { name: /Consentimiento para láser/ }).click();
  await page.getByText(/Envíale el enlace para firmar/).click();
  const envio = page.locator("details form");
  await envio.locator('input[name="procedimiento"]').fill("Láser para manchas");
  await envio.getByRole("button", { name: "Enviar por WhatsApp" }).click();
  await expect(page.getByText(/Enlace enviado por WhatsApp/)).toBeVisible();
  await page.goto(`/pacientes/${id}`);
  await expect(page.getByText("Falta firmar: Consentimiento para láser")).toBeVisible();

  // El enlace que recibió por WhatsApp
  await page.goto("/chat?estado=cerrada&q=3001234567");
  await page.getByRole("link", { name: /Celia Distancia/ }).click();
  const enlace = /\/firmar\/[a-f0-9]{64}/.exec(await page.getByLabel("Mensajes").innerText())![0];

  const paciente = await (await browser.newContext()).newPage();
  await paciente.goto(enlace);
  await expect(paciente.getByText(/Láser para manchas/).first()).toBeVisible();
  await expect(paciente.getByText(documento)).toHaveCount(0); // no expone el documento completo
  await firmar(paciente);
  await paciente.locator('input[name="lectura"]').check();
  await paciente.locator('input[name="verificacion"]').fill("0000");
  await paciente.getByRole("button", { name: "Firmar y guardar" }).click();
  await expect(paciente.getByText(/4 dígitos del documento no coinciden/)).toBeVisible();
  await paciente.locator('input[name="verificacion"]').fill(documento.slice(-4));
  await paciente.getByRole("button", { name: "Firmar y guardar" }).click();
  await expect(paciente.getByText("Listo, recibimos tu firma")).toBeVisible();

  await page.goto(`/pacientes/${id}`);
  await page.locator("aside").getByRole("link", { name: /Consentimiento para láser/ }).click();
  await expect(page.getByText("Documento íntegro")).toBeVisible();
  await expect(page.getByText(/Firmado por el paciente desde su enlace personal/)).toBeVisible();
  const href = (await page.getByRole("link", { name: "Descargar PDF" }).getAttribute("href"))!;
  const pdf = await page.request.get(href);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  // Sin sesión no se entrega, y el enlace ya no sirve para firmar otra vez
  expect((await paciente.request.get(href, { maxRedirects: 0 })).status()).toBeGreaterThanOrEqual(300);
  await page.getByRole("button", { name: "Enviar por WhatsApp" }).click();
  await expect(page.getByText("PDF enviado por WhatsApp.")).toBeVisible();
});

test("factura electrónica: rechazo, corrección, aceptación con CUFE, PDF y XML", async ({ page }) => {
  await ingresar(page, "contador", "/factura-electronica/nueva");
  await page.locator('input[name="clienteDocumento"]').fill("999999999"); // rechazo de prueba
  await page.locator('input[name="clienteNombre"]').fill("Cliente De Prueba");
  await page.locator('input[name="clienteTelefono"]').fill("3009998877");
  await page.locator('input[name="descripcion"]').fill("Láser para manchas");
  await page.locator('input[name="precioUnitario"]').fill("119000");
  await page.locator('select[name="iva"]').selectOption("19");
  await expect(page.getByText("$ 19.000")).toBeVisible();
  await page.getByRole("button", { name: "Crear borrador" }).click();
  await expect(page.getByRole("heading", { name: /Borrador #/ })).toBeVisible();
  await page.getByRole("button", { name: "Emitir ante la DIAN" }).click();
  await expect(page.getByText(/FAK21/).first()).toBeVisible();
  await expect(page.getByText("Rechazada").first()).toBeVisible();

  await page.waitForLoadState("networkidle");
  await page.locator('input[name="clienteDocumento"]:visible').fill("1045678901");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Borrador", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Emitir ante la DIAN" }).click();
  await expect(page.getByRole("heading", { name: /^SETP99\d+/ })).toBeVisible();
  await expect(page.getByText("De prueba, sin validez fiscal")).toBeVisible();
  await expect(page.getByRole("img", { name: /Código QR/ })).toBeVisible();
  await expect(page.getByText(/Enviada por WhatsApp a 573009998877/)).toBeVisible(); // reenvío automático
  for (const [n, tipo] of [["PDF", "application/pdf"], ["XML", "application/xml"]]) {
    const r = await page.request.get((await page.getByRole("link", { name: n, exact: true }).getAttribute("href"))!);
    expect(r.headers()["content-type"]).toBe(tipo);
  }
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0); // ya no se edita
});

test("historia: nota aclaratoria, PDF, FHIR y cada acceso en la bitácora", async ({ browser }) => {
  const recepcion = await (await browser.newContext()).newPage();
  await ingresar(recepcion, "recepcion");
  const id = await registrarPaciente(recepcion, { nombres: "Norma", apellidos: "Aclara", documento: documentoUnico() });
  await reservarPrimerHueco(recepcion, await idProfesional(recepcion, "Hazem"), proximoDiaHabil(9, FESTIVOS), id);
  expect((await recepcion.request.get(`/pacientes/${id}/historia/pdf`)).status()).toBe(403);
  expect((await recepcion.request.get("/api/cie10?q=acne")).status()).toBe(403);

  const medico = await (await browser.newContext()).newPage();
  await ingresar(medico, "hragheb", `/pacientes/${id}/consulta`);
  await expect(medico.getByText("Primera consulta con nosotros")).toBeVisible();
  await medico.locator('input[name="motivo"]').fill("Granos en la cara");
  await medico.locator('textarea[name="enfermedadActual"]').fill("Seis meses de evolución.");
  await medico.getByLabel("Diagnóstico principal").pressSequentially("acne vul");
  await medico.getByRole("option", { name: /L70\.0/ }).click();
  await expect(medico.locator('input[name="codigoCie10"]')).toHaveValue("L70.0");
  await medico.getByRole("button", { name: "Guardar consulta" }).click();
  await expect(medico).toHaveURL(new RegExp(`/pacientes/${id}$`));

  await medico.getByText("Agregar nota aclaratoria").click();
  await medico.getByPlaceholder(/Motivo \(p. ej/).fill("Lateralidad");
  await medico.getByPlaceholder("Corrección o información agregada").fill("Las lesiones predominan a la derecha.");
  await medico.getByRole("button", { name: "Firmar nota aclaratoria" }).click();
  await expect(medico.getByText(/Nota aclaratoria del/)).toBeVisible();
  await expect(medico.getByText("Seis meses de evolución.")).toBeVisible(); // la original sigue igual
  await expect(medico.getByText(/Historia: conservar hasta/)).toBeVisible();

  const pdf = await medico.request.get(`/pacientes/${id}/historia/pdf?para=EPS`);
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  const fhir = await (await medico.request.get(`/pacientes/${id}/historia/interoperabilidad`)).json();
  expect([fhir.resourceType, fhir.type, fhir.entry[0].resource.resourceType]).toEqual(["Bundle", "document", "Composition"]);
  const dx = fhir.entry.map((e: { resource: { resourceType: string; code?: { coding?: { code: string }[] } } }) => e.resource).find((r: { resourceType: string }) => r.resourceType === "Condition");
  expect(dx.code.coding[0].code).toBe("L70.0");

  const auditor = await (await browser.newContext()).newPage();
  await ingresar(auditor, "auditor", `/auditoria?paciente=${id}`);
  for (const t of ["Abrió HC", "Firmó consulta", "Nota aclaratoria", "Descargó HC en PDF", "Exportó HC (FHIR)", "Acceso denegado"]) await expect(auditor.locator(".fila").getByText(t, { exact: true }).first(), t).toBeVisible();
  // El auditor no ve la historia sin justificarlo, ni puede editar
  await auditor.goto(`/pacientes/${id}`);
  await expect(auditor.getByText(/No eres profesional tratante/)).toBeVisible();
  await expect(auditor.getByRole("link", { name: "Editar" })).toHaveCount(0);
});

test("agenda: sala asignada, vistas por sala y mes, y reprogramar", async ({ page }) => {
  await ingresar(page, "recepcion");
  const id = await registrarPaciente(page, { nombres: "Mudo", apellidos: "Cita", documento: documentoUnico() });
  const pro = await idProfesional(page, "Hazem");
  const dia = proximoDiaHabil(13, FESTIVOS);
  await reservarPrimerHueco(page, pro, dia, id);
  await page.goto(`/agenda?fecha=${dia}&vista=lista`);
  const fila = page.getByRole("listitem").filter({ hasText: "Mudo Cita" });
  await expect(fila).toContainText(/Consultorio|Cabina/);
  await page.goto(`/agenda?fecha=${dia}&vista=salas`);
  await expect(page.getByLabel("Citas del día por columnas").getByText("Consultorio 1")).toBeVisible();
  await page.goto(`/agenda/mes?mes=${dia.slice(0, 7)}`);
  await expect(page.getByRole("link", { name: new RegExp(`^${dia}: [1-9]`) })).toBeVisible();

  await page.goto(`/agenda?fecha=${dia}&vista=lista`);
  await fila.getByRole("link", { name: "Reprogramar" }).click();
  await expect(page.getByRole("heading", { name: "Reprogramar cita" })).toBeVisible();
  const otro = proximoDiaHabil(15, [...FESTIVOS, dia]);
  await page.locator('form:has(select[name="servicio"]) input[name="fecha"]:visible').fill(otro);
  await page.getByRole("button", { name: "Ver huecos" }).click();
  await page.locator('label[title="Libre"]').first().click();
  await page.getByRole("button", { name: "Mover la cita" }).click();
  await expect(page).toHaveURL(new RegExp(`/agenda\\?fecha=${otro}`));
  await page.goto(`/agenda?fecha=${dia}&vista=lista`);
  await expect(fila).toContainText("Reprogramado");
});

test("tableros: indicadores, plan y guía cargan y exportan", async ({ page }) => {
  await ingresar(page, "admin", "/indicadores");
  await expect(page.getByText("Tasa de inasistencia")).toBeVisible();
  for (const [f, tipo] of [["csv", "text/csv"], ["pdf", "application/pdf"]]) expect((await page.request.get(`/indicadores/exportar?formato=${f}`)).headers()["content-type"]).toContain(tipo);
  await expect(page.locator('a[href="/consumo"]')).toHaveCount(0); // módulo retirado
  expect((await page.request.get("/consumo")).status()).toBe(404);
  await page.goto("/plan");
  await expect(page.getByText("Tu plan actual")).toBeVisible();
  await page.goto("/guia");
  await expect(page.getByRole("heading", { name: "Puesta en marcha" })).toBeVisible();
  await page.goto("/agenda");
  await page.getByRole("button", { name: /Guía/ }).click();
  await expect(page.getByRole("region", { name: "Guía: La agenda" })).toBeVisible();
});

test("los borradores se editan y eliminan, y hay una factura de ejemplo que no suma", async ({ page }) => {
  await ingresar(page, "contador", "/factura-electronica/nueva");
  await page.locator('input[name="clienteDocumento"]').fill("1045670001");
  await page.locator('input[name="clienteNombre"]').fill("Cliente Por Editar");
  await page.locator('input[name="descripcion"]').fill("Limpieza facial");
  await page.locator('input[name="precioUnitario"]').fill("72000");
  await page.getByRole("button", { name: "Crear borrador" }).click();
  const titulo = await page.getByRole("heading", { name: /Borrador #/ }).innerText();
  await page.goto("/factura-electronica");
  const fila = page.getByRole("listitem").filter({ hasText: titulo });
  await fila.getByRole("link", { name: /^Editar/ }).click();
  await page.waitForLoadState("networkidle");
  await page.locator('input[name="descripcion"]:visible').fill("Limpieza facial profunda");
  await page.locator('input[name="precioUnitario"]:visible').fill("90000");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
  await page.goto("/factura-electronica");
  await expect(fila).toContainText("90.000");
  await fila.getByRole("button", { name: /^Eliminar/ }).click();
  await fila.getByRole("button", { name: "No", exact: true }).click();
  await fila.getByRole("button", { name: /^Eliminar/ }).click();
  await fila.getByRole("button", { name: "Sí, eliminar" }).click();
  await expect(fila).toHaveCount(0);
  await page.goto("/factura-electronica?estado=anulada");
  await expect(page.getByText("Cliente Por Editar").first()).toBeVisible(); // queda el rastro

  await page.goto("/factura-electronica");
  await page.getByRole("link", { name: /EJEMPLO-1/ }).click();
  await expect(page.getByText("Los datos y los precios son inventados", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: /Emitir|WhatsApp/ })).toHaveCount(0);
  const pdf = await page.request.get((await page.getByRole("link", { name: "PDF", exact: true }).getAttribute("href"))!);
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
});

test("factura del sector salud: sale de la cita, lleva el código de prestador y entrega el RIPS", async ({ page }) => {
  // La cita de las 6:00 a. m. siempre existe en la demostración: paciente particular, sin aseguradora (scripts/seed.ts).
  await ingresar(page, "contador", "/factura-electronica");
  const cita = page.locator("li", { hasText: /6:00/ }).filter({ has: page.getByRole("link", { name: "Facturar atención" }) }).first();
  const nueva = (await cita.getByRole("link", { name: "Facturar atención" }).getAttribute("href"))!;
  await page.goto(nueva);
  const salud = page.getByRole("checkbox", { name: /Factura del sector salud/ });
  await expect(salud).not.toBeChecked(); // apagada hasta que el contador lo decida

  // Con IVA no pasa: esa línea va en una factura normal.
  await salud.check();
  if (!(await page.locator('input[name="precioUnitario"]').inputValue())) await page.locator('input[name="precioUnitario"]').fill("180000");
  await page.locator('select[name="iva"]').selectOption("19");
  await page.getByRole("button", { name: "Crear borrador" }).click();
  await expect(page.getByText(/sólo lleva servicios excluidos de IVA/)).toBeVisible();
  await page.goto(nueva);
  if (!(await page.locator('input[name="precioUnitario"]:visible').inputValue())) await page.locator('input[name="precioUnitario"]:visible').fill("180000");
  await page.getByRole("checkbox", { name: /Factura del sector salud/ }).check();
  await page.locator('select[name="iva"]:visible').selectOption("excluido");
  await page.getByRole("button", { name: "Crear borrador" }).click();
  await expect(page.getByRole("heading", { name: /Borrador #/ })).toBeVisible();
  await expect(page.getByText("Sector salud", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Emitir ante la DIAN" }).click();
  await expect(page.getByRole("heading", { name: /^SETP99\d+/ })).toBeVisible();
  const xml = await (await page.request.get((await page.getByRole("link", { name: "XML", exact: true }).getAttribute("href"))!)).text();
  expect(xml).toContain("SS-SinAporte");
  expect(xml).toContain("<CODIGO_PRESTADOR>1100100000</CODIGO_PRESTADOR>"); // 10 de los 12 dígitos

  // RIPS: o se descarga completo, o dice exactamente qué falta; nunca inventa datos.
  await expect(page.getByRole("heading", { name: "RIPS de esta factura" })).toBeVisible();
  const url = `${new URL(page.url()).pathname}/rips`;
  const r = await page.request.get(url);
  if (r.status() === 409) await expect(page.getByText("Para descargarlo falta completar:")).toBeVisible();
  else {
    const u = (await r.json()).usuarios[0];
    expect(u.tipoUsuario).toBe("12");
    const [s] = [...u.servicios.consultas, ...u.servicios.procedimientos];
    expect([s.conceptoRecaudo, s.valorPagoModerador, s.codPrestador]).toEqual(["05", 0, "110010000001"]);
  }
  await page.context().clearCookies();
  await ingresar(page, "recepcion");
  expect((await page.request.get(url, { maxRedirects: 0 })).status()).not.toBe(200); // el diagnóstico no es para recepción
});
