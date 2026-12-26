import { expect, test, type Page } from "@playwright/test";
import { ingresar } from "./ayudas";
import { hoyISO, horaHHMM } from "../src/lib/fechas";

test.use({ actionTimeout: 10_000 });
const captura = (page: Page, n: string) => (process.env.CAPTURA ? page.screenshot({ path: `${process.env.CAPTURA}-${n}.png` }) : null);

test("servicio con fecha de volver: sale en tareas con un mensaje que no nombra el tratamiento", async ({ page, request }) => {
  await ingresar(page, "admin", "/salas");
  const s = page.locator("details").filter({ hasText: "Cuidados después de la atención" });
  await expect(s.first()).toBeAttached();
  const n = await s.count();
  for (let i = 0; i < n; i++) {
    const f = s.nth(i);
    await f.locator("summary").click();
    await f.getByLabel(/Invitarlo a volver/).fill("14");
    await f.getByRole("button", { name: "Guardar servicio" }).click();
    await expect(f.getByRole("button", { name: "Guardar servicio" })).toBeEnabled();
  }
  await page.goto("/tareas");
  const bloque = page.locator("section").filter({ has: page.getByRole("heading", { name: /^Les toca volver \([1-9]/ }) });
  await expect(bloque).toBeVisible();
  if (!(await bloque.getByRole("link", { name: "WhatsApp" }).count())) {
    // Los datos de ejemplo son al azar: a veces ninguno ha autorizado mensajes, y entonces no se ofrece escribirle.
    await expect(bloque.getByText("No ha autorizado mensajes").first()).toBeVisible();
    const ficha = await bloque.getByRole("link", { name: "Abrir" }).first().getAttribute("href");
    await page.goto(`${ficha}/editar`);
    await page.locator('input[name="telefono"]').fill("300 000 0099");
    await page.getByLabel("Recordatorios de citas").selectOption("whatsapp");
    await page.getByLabel(/autoriza recibir mensajes/).check();
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await page.waitForURL((u) => !u.pathname.endsWith("/editar"));
    await page.goto("/tareas");
  }
  const href = decodeURIComponent((await bloque.getByRole("link", { name: "WhatsApp" }).first().getAttribute("href"))!);
  expect(href).toMatch(/Se acerca la fecha de tu control/);
  expect(href).not.toMatch(/láser|toxina|peeling|medicina general/i);

  // Opinión: se enciende con el enlace de Google, y no se repite
  await page.goto("/encuestas");
  await page.getByText("Pedir la opinión automáticamente").click();
  await page.getByLabel(/Escribirle por WhatsApp a cada paciente/).check();
  await page.getByLabel(/Enlace para reseñas/).fill("https://malo.com/review");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText(/pega el enlace de reseñas que te da Google/i)).toBeVisible();
  await page.getByLabel(/Escribirle por WhatsApp a cada paciente/).check();
  await page.getByLabel(/Enlace para reseñas/).fill("https://g.page/r/prueba/review");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Guardado.")).toBeVisible();
  const cron = () => request.get("/api/recordatorios", { headers: { authorization: "Bearer cron-e2e" } }).then((r) => r.json());
  const h = Number(horaHHMM(new Date()).slice(0, 2));
  const [a, b] = [await cron(), await cron()];
  if (h >= 8 && h < 18) expect(a.volver + a.opiniones).toBeGreaterThan(0);
  else expect([a.volver, a.opiniones]).toEqual([0, 0]);
  expect([b.volver, b.opiniones]).toEqual([0, 0]);

  // Quien responde, con cualquier puntaje, ve la opción de reseñar
  await page.goto("/encuestas");
  await page.getByRole("button", { name: "Generar enlaces pendientes" }).click();
  const enlace = decodeURIComponent((await page.getByRole("link", { name: "Enviar por WhatsApp" }).first().getAttribute("href"))!).match(/\/encuesta\/[a-f0-9]{32}/)![0];
  await page.goto(enlace);
  await page.getByText("2", { exact: true }).first().click();
  await page.getByRole("button", { name: "Enviar opinión" }).click();
  await expect(page.getByRole("link", { name: "Escribir una reseña en Google" })).toHaveAttribute("href", "https://g.page/r/prueba/review");
});

test("el paciente escribe «ya llegué», queda en sala y la pantalla lo llama sin su apellido", async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await (await browser.newContext({ deviceScaleFactor: process.env.CAPTURA ? 2 : 1 })).newPage();
  await ingresar(page, "admin", "/agenda?vista=lista");
  const fila = page.locator("form", { has: page.getByRole("button", { name: "Llegó" }) }).first().locator("xpath=ancestor::*[.//a[contains(@href,'/pacientes/')]][1]");
  const ficha = (await fila.locator("a[href*='/pacientes/']").first().getAttribute("href"))!.match(/\/pacientes\/\d+/)![0];
  const cel = `30${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
  await page.goto(`${ficha}/editar`);
  await page.locator('input[name="telefono"]').fill(cel);
  const wa = page.locator('input[name="telefonoWhatsapp"]');
  if (await wa.count()) await wa.fill(cel);
  const nombres = (await page.locator('input[name="nombres"]').inputValue()).split(" ")[0];
  const apellidos = await page.locator('input[name="apellidos"]').inputValue();
  await page.getByRole("button", { name: /Guardar/ }).first().click();
  await expect(page).toHaveURL(new RegExp(`${ficha}$`));

  // La pantalla se prepara y se deja abierta
  await page.goto("/pantalla");
  await page.getByLabel("Mensajes").fill("Pregunta por el cuidado de tu piel después del láser.");
  await page.getByLabel(/^WhatsApp de la consulta/).fill("3001112233");
  await page.getByLabel(/Mostrar los casos de la vitrina/).check();
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Guardado.")).toBeVisible();
  const tv = await page.context().newPage();
  await tv.setViewportSize({ width: 1600, height: 900 });
  const lista = tv.waitForResponse(/sala-de-espera\/estado/);
  await tv.goto("/sala-de-espera");
  await lista;
  await expect(tv.getByText("¿Ya llegaste? Avísanos")).toBeVisible();
  await expect(tv.getByAltText(/Ya llegué/)).toBeVisible();
  await captura(tv, "tv-qr");

  // Llega y avisa por WhatsApp
  await page.goto(`/chat/simulador?telefono=${cel}`);
  await page.getByLabel("Mensaje del paciente").fill("ola ya llegue");
  await page.getByRole("button", { name: "Enviar mensaje" }).click();
  await expect(page.getByLabel("Mensajes").getByText(/Ya saben que llegaste a tu cita/)).toBeVisible();
  await page.goto("/agenda?vista=lista");
  const suya = page.locator("form", { has: page.getByRole("button", { name: "Pasó a consulta" }) });
  const deEl = page.locator("div,li").filter({ has: page.locator(`a[href='${ficha}']`) }).filter({ has: suya }).last();
  await deEl.getByRole("button", { name: "Pasó a consulta" }).first().click();
  const llamado = tv.getByRole("status");
  await expect(llamado).toContainText(`${nombres} ${apellidos[0]}.`, { timeout: 15_000 });
  await expect(llamado).toContainText("Puedes pasar");
  await expect(tv.getByText(apellidos)).toHaveCount(0);
  await captura(tv, "tv-llamado");
  await expect(tv.getByText("Pasó a consulta")).toBeVisible({ timeout: 20_000 });
  await tv.waitForTimeout(500);
  await captura(tv, "tv-lamina");
  await tv.setViewportSize({ width: 768, height: 1024 });
  await captura(tv, "tv-vertical");
  await expect(tv.getByText("Los resultados varían en cada persona", { exact: false })).toBeVisible({ timeout: 40_000 });
  await tv.waitForTimeout(1_800);
  await captura(tv, "tv-caso-vertical");
  await tv.setViewportSize({ width: 1600, height: 900 });
  await captura(tv, "tv-caso");
  if (process.env.CAPTURA) {
    await page.goto("/pantalla");
    await expect(page.getByLabel("Mensajes")).toBeVisible();
    await captura(page, "pantalla");
  }

  // Sin cita hoy: lo atiende una persona
  await page.goto(`/chat/simulador?telefono=30${Math.floor(10_000_000 + Math.random() * 89_999_999)}`);
  await page.getByLabel("Mensaje del paciente").fill("Ya llegué");
  await page.getByRole("button", { name: "Enviar mensaje" }).click();
  await expect(page.getByLabel("Mensajes").getByText(/No encuentro una cita para hoy/)).toBeVisible();
});

test("resultados del mes y pasaporte estético: PDF para quien atiende; la asesora no entra", async ({ browser }) => {
  const page = await (await browser.newContext({ deviceScaleFactor: process.env.CAPTURA ? 2 : 1 })).newPage();
  await ingresar(page, "admin", "/resultados");
  let mes = hoyISO().slice(0, 7);
  // El mes ya cargó cuando dice que no hay nadie o deja descargar: antes de eso no se sabe si hay que seguir buscando.
  const pdf = page.getByRole("link", { name: "Descargar PDF" }).filter({ visible: true }).first();
  const cargado = () => expect(pdf.or(page.getByText(/Nadie tiene todavía foto/).filter({ visible: true }).first()).first()).toBeVisible();
  await cargado();
  for (let i = 0; i < 8 && !(await pdf.isVisible()); i++) {
    await page.getByRole("link", { name: "Mes anterior" }).click();
    await page.waitForURL((u) => (u.searchParams.get("mes") ?? mes) !== mes);
    mes = new URL(page.url()).searchParams.get("mes")!;
    await cargado();
  }
  await expect(page.getByRole("link", { name: "Descargar PDF" })).toBeVisible();
  await captura(page, "resultados");
  const fs = await import("node:fs");
  for (const extra of ["", "&nombres=no"]) {
    const r = await page.request.get(`/resultados/pdf?mes=${mes}${extra}`);
    expect(r.status()).toBe(200);
    const pdf = await r.body();
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
    if (process.env.CAPTURA) fs.writeFileSync(`${process.env.CAPTURA}-resultados${extra ? "-sin" : ""}.pdf`, pdf);
  }
  expect((await page.request.get("/resultados/pdf?mes=2020-01")).status()).toBe(404);

  await page.goto("/pacientes?q=000000");
  const id = (await page.getByRole("link", { name: /Paciente de Prueba/ }).first().getAttribute("href"))!.match(/\d+/)![0];
  const p = await page.request.get(`/pacientes/${id}/pasaporte/pdf`);
  const asesora = await (await browser.newContext({ deviceScaleFactor: process.env.CAPTURA ? 2 : 1 })).newPage();
  await ingresar(asesora, "recepcion");
  expect((await asesora.request.get(`/pacientes/${id}/pasaporte/pdf`)).status()).toBe(403);
  const negado = await asesora.request.get(`/resultados/pdf?mes=${mes}`);
  expect((await negado.body()).subarray(0, 4).toString()).not.toBe("%PDF");
  await expect(asesora.getByRole("link", { name: "Resultados del mes" })).toHaveCount(0);
  if (p.status() === 403) return; // la administradora de la demostración no atiende
  expect((await p.body()).subarray(0, 4).toString()).toBe("%PDF");
  if (process.env.CAPTURA) fs.writeFileSync(`${process.env.CAPTURA}-pasaporte.pdf`, await p.body());
});
