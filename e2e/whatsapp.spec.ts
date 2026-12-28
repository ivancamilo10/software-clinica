import { createHmac } from "node:crypto";
import { test, expect, type Browser } from "@playwright/test";
import { ingresar } from "./ayudas";

const SECRETO = "secreto-e2e";
const telefono = `5730${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
const waId = `wamid.${Date.now()}`;

function carga(texto: string, id: string) {
  return JSON.stringify({
    entry: [{ changes: [{ value: { contacts: [{ wa_id: telefono, profile: { name: "Marta Prueba" } }], messages: [{ id, from: telefono, type: "text", text: { body: texto } }] } }] }],
  });
}
const sesionDe = async (browser: Browser, usuario: Parameters<typeof ingresar>[1]) => {
  const p = await (await browser.newContext()).newPage();
  await ingresar(p, usuario);
  return p.context().storageState();
};
const firmar = (cuerpo: string) => `sha256=${createHmac("sha256", SECRETO).update(cuerpo).digest("hex")}`;

test.describe("chat de WhatsApp", () => {
  test("el webhook exige firma válida y verificación", async ({ request }) => {
    const cuerpo = carga("hola", `${waId}-x`);
    expect((await request.post("/api/whatsapp", { data: cuerpo, headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=00" } })).status()).toBe(401);
    expect((await request.get("/api/whatsapp?hub.mode=subscribe&hub.verify_token=mal&hub.challenge=1")).status()).toBe(403);
    const ok = await request.get("/api/whatsapp?hub.mode=subscribe&hub.verify_token=verifica-e2e&hub.challenge=12345");
    expect(await ok.text()).toBe("12345");
  });

  test("llega un mensaje, responde el bot y una asesora contesta; el administrador lo ve", async ({ page, request, browser }) => {
    const entrante = carga("Hola, quiero información de un tratamiento láser", waId);
    const h = { "content-type": "application/json", "x-hub-signature-256": firmar(entrante) };
    expect((await request.post("/api/whatsapp", { data: entrante, headers: h })).status()).toBe(200);
    // WhatsApp reintenta: el mismo mensaje no se duplica
    expect((await request.post("/api/whatsapp", { data: entrante, headers: h })).status()).toBe(200);

    await ingresar(page, "recepcion");
    await page.goto("/chat");
    await page.getByRole("link", { name: /Marta Prueba/ }).first().click();
    await expect(page.getByText("Hola, quiero información de un tratamiento láser")).toHaveCount(1);
    await expect(page.getByText("Respuesta automática")).toBeVisible();

    await page.getByPlaceholder("Escribe la respuesta…").fill("Con gusto, ¿qué zona le interesa tratar?");
    await page.getByRole("button", { name: "Enviar" }).click();
    await expect(page.getByText("Con gusto, ¿qué zona le interesa tratar?")).toBeVisible();
    await expect(page.getByText(/no enviado \(WhatsApp sin conectar\)/).first()).toBeVisible();

    // El administrador ve qué respondió cada asesora
    const admin = await (await browser.newContext()).newPage();
    await ingresar(admin, "admin");
    await admin.goto("/chat/revision");
    await expect(admin.getByRole("cell", { name: /Recepción|recepcion/i }).first()).toBeVisible();
    await admin.goto("/chat");
    await admin.getByRole("link", { name: /Marta Prueba/ }).first().click();
    await expect(admin.getByLabel("Mensajes").getByText("Con gusto, ¿qué zona le interesa tratar?")).toBeVisible();
  });

  test("la nota de voz se transcribe y agenda; la foto pasa a una asesora y sólo se abre con permiso", async ({ page, request, playwright, baseURL, browser }) => {
    const tel = `5731${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
    const enviar = async (m: object, id: string) => {
      const c = JSON.stringify({ entry: [{ changes: [{ value: { contacts: [{ wa_id: tel, profile: { name: "Lina Voz" } }], messages: [{ id: `${waId}-${id}`, from: tel, ...m }] } }] }] });
      expect((await request.post("/api/whatsapp", { data: c, headers: { "content-type": "application/json", "x-hub-signature-256": firmar(c) } })).status()).toBe(200);
    };
    await enviar({ type: "audio", audio: { id: "audio-1", mime_type: "audio/ogg; codecs=opus" } }, "voz");
    await ingresar(page, "recepcion");
    await page.goto("/chat");
    await page.getByRole("link", { name: /Lina Voz/ }).first().click();
    const chat = page.getByLabel("Mensajes");
    await expect(chat.getByText("Nota de voz: «Hola, quiero agendar una cita»")).toBeVisible();
    await expect(chat.getByRole("link", { name: "Nota de voz.ogg" })).toBeVisible();
    await expect(chat.getByText(/autoriz/i).first()).toBeVisible(); // el asistente empezó a agendar

    await enviar({ type: "reaction", reaction: { emoji: "👍" } }, "reaccion");
    await enviar({ type: "image", image: { id: "foto-1", caption: "mira esta mancha" } }, "foto");
    await expect(chat.getByText("Foto: mira esta mancha")).toBeVisible({ timeout: 20_000 });
    await expect(chat.getByText(/ya lo compartí con una asesora/)).toBeVisible({ timeout: 20_000 });
    await expect(chat.getByText(/reaction/)).toHaveCount(0);
    await expect(page.getByLabel("Resumen del caso")).toBeVisible();

    const href = (await chat.getByRole("link", { name: "Foto.png" }).getAttribute("href"))!;
    const abierta = await page.request.get(href);
    expect(abierta.status()).toBe(200);
    expect(abierta.headers()["content-type"]).toBe("image/png");
    const sinSesion = await playwright.request.newContext({ baseURL });
    const ajena = await sinSesion.get(href, { maxRedirects: 0 });
    expect(ajena.status()).toBe(307); // sin sesión manda a ingresar
    expect(ajena.headers().location).toContain("/login");
    const medico = await playwright.request.newContext({ baseURL, storageState: await sesionDe(browser, "hragheb") });
    expect((await medico.get(href)).status()).toBe(403);
    await medico.dispose();
    await sinSesion.dispose();
  });

  test("el médico no ve el chat", async ({ page }) => {
    await ingresar(page, "hragheb");
    await page.goto("/chat");
    await expect(page.getByRole("heading", { name: "Sin permiso" })).toBeVisible();
  });
});
