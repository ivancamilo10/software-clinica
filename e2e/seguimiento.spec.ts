import { expect, test } from "@playwright/test";
import { ingresar } from "./ayudas";

test.use({ actionTimeout: 10_000 });

test("seguimiento: se le escribe, se anota la respuesta y lo que preocupa le llega a la doctora hasta que lo cierra", async ({ browser }) => {
  // La administradora define los días de cada servicio
  const admin = await (await browser.newContext()).newPage();
  await ingresar(admin, "admin", "/salas");
  const servicio = admin.locator("details").filter({ hasText: "Cuidados después de la atención" });
  await expect(servicio.first()).toBeAttached(); // la lista llega después que la página
  const n = await servicio.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const s = servicio.nth(i);
    await s.locator("summary").click();
    await s.getByLabel("Preguntarle cómo sigue").selectOption("dias");
    if (i === 0) {
      await s.getByLabel("Días después de la cita").fill("pronto");
      await s.getByRole("button", { name: "Guardar servicio" }).click();
      await expect(s.getByText(/separados por comas/)).toBeVisible();
    }
    await s.getByLabel("Días después de la cita").fill("1, 5, 10, 15, 20");
    await s.getByRole("button", { name: "Guardar servicio" }).click();
    await expect(s.getByText(/separados por comas/)).toHaveCount(0);
    await expect(s.getByRole("button", { name: "Guardar servicio" })).toBeEnabled();
  }

  // La asesora escribe y anota
  const page = await (await browser.newContext()).newPage();
  await ingresar(page, "recepcion", "/seguimiento");
  const region = (t: string) => page.locator("section").filter({ has: page.getByRole("heading", { name: new RegExp(`^${t}`) }) });
  const fila = region("Escribirles hoy").getByRole("listitem").filter({ hasText: "medicina general" }).filter({ has: page.getByRole("link", { name: "Escribirle" }) }).first();
  const paciente = (await fila.getByRole("link").first().textContent())!.trim();
  const enlace = fila.getByRole("link", { name: "Escribirle" });
  const href = decodeURIComponent((await enlace.getAttribute("href"))!);
  expect(href).toContain("https://wa.me/57");
  expect(href).not.toMatch(/láser|botox|toxina|biopsia|peeling|consulta/i); // no delata el tratamiento
  await page.context().route("https://wa.me/**", (r) => r.fulfill({ body: "ok" }));
  await enlace.click();
  const espera = region("Falta su respuesta").getByRole("listitem").filter({ hasText: paciente }).first();
  await expect(espera).toBeVisible();

  await espera.getByText("Que lo vea la doctora").click();
  await espera.getByRole("button", { name: "Guardar" }).click();
  await expect(espera.getByText(/Escribe qué contó el paciente/)).toBeVisible();
  await espera.getByText("Que lo vea la doctora").click();
  await espera.getByLabel("Qué contó").fill("Le salieron dos ampollas ayer");
  await espera.getByRole("button", { name: "Guardar" }).click();
  await expect(region("Para la doctora").getByText("Le salieron dos ampollas ayer")).toBeVisible();
  await expect(page.getByRole("button", { name: "Marcar como atendido" })).toHaveCount(0); // la asesora no lo cierra

  // Le sale en su día a la administradora y a quien lo atendió, que es quien lo cierra
  await admin.goto("/");
  await expect(admin.getByRole("heading", { name: "Lo de hoy en un minuto" })).toBeVisible();
  if (process.env.CAPTURA) await admin.screenshot({ path: `${process.env.CAPTURA}-dia.png`, fullPage: true });
  await admin.getByRole("link", { name: /necesita que lo revises/ }).click();
  await expect(admin.getByText("Le salieron dos ampollas ayer")).toBeVisible();
  await expect(admin.getByRole("button", { name: "Marcar como atendido" })).toHaveCount(0); // no es su paciente

  const doc = await (await browser.newContext()).newPage();
  await ingresar(doc, "hragheb");
  await doc.getByRole("link", { name: /necesita que lo revises/ }).click();
  await expect(doc.getByText("Le salieron dos ampollas ayer")).toBeVisible();
  if (process.env.CAPTURA) await doc.screenshot({ path: `${process.env.CAPTURA}-seg.png`, fullPage: false });
  await doc.getByLabel("Qué se hizo").fill("La llamé, viene hoy a control");
  await doc.getByRole("button", { name: "Marcar como atendido" }).click();
  await expect(doc.getByRole("heading", { name: /Para la doctora/ })).toHaveCount(0);
  await expect(doc.getByText(/La llamé, viene hoy a control/)).toBeVisible();
  await doc.goto("/");
  await expect(doc.locator("a:visible", { hasText: /necesita que lo revises/ })).toHaveCount(0);

  // El resumen es del consultorio médico: la asesora no lo ve; el contador no entra al seguimiento
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Lo de hoy en un minuto" })).toHaveCount(0);
  const contador = await (await browser.newContext()).newPage();
  await ingresar(contador, "contador", "/seguimiento");
  await expect(contador.getByRole("heading", { level: 1, name: "Seguimiento" })).toHaveCount(0);
});
