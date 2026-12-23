/** Conexión por QR contra un puente falso con el mismo contrato de WAHA. Corre aparte: PW_QR=1 npx playwright test qr */
import { createHmac } from "node:crypto";
import { createServer, type Server } from "node:http";
import { expect, test } from "@playwright/test";
import { ingresar } from "./ayudas";

const CLAVE = "clave-e2e";
const SECRETO = createHmac("sha256", CLAVE).update("avisos-de-whatsapp").digest("hex");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const enviados: { ruta: string; cuerpo: Record<string, unknown> }[] = [];
let estado = "";
let config: { webhooks: { url: string; events: string[]; hmac: { key: string } }[] } | null = null;
let servidor: Server;

test.skip(!process.env.PW_QR, "necesita PW_QR=1");
test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  servidor = createServer(async (req, res) => {
    let crudo = "";
    for await (const x of req) crudo += x;
    const ruta = req.url!.split("?")[0];
    const json = (s: number, o: unknown) => res.writeHead(s, { "content-type": "application/json" }).end(JSON.stringify(o));
    if (req.headers["x-api-key"] !== CLAVE) return json(401, {});
    const cuerpo = crudo ? JSON.parse(crudo) : {};
    if (ruta === "/api/sessions/default" && req.method === "GET") return estado ? json(200, { name: "default", status: estado, me: estado === "WORKING" ? { id: "573009998877@c.us", pushName: "Citas" } : null }) : json(404, {});
    if (ruta === "/api/sessions" && req.method === "POST") {
      config = cuerpo.config;
      estado = "SCAN_QR_CODE";
      return json(201, {});
    }
    if (ruta === "/api/sessions/default/logout") {
      estado = "SCAN_QR_CODE";
      return json(201, {});
    }
    if (ruta === "/api/default/auth/qr") return res.writeHead(200, { "content-type": "image/png" }).end(PNG);
    if (ruta === "/api/contacts/check-exists") return json(200, { numberExists: !req.url!.includes("3110000000"), chatId: `${new URL(req.url!, "http://x").searchParams.get("phone")}@c.us` });
    if (ruta.startsWith("/api/default/lids/")) return json(200, { lid: "111222333@lid", pn: "573155554433@c.us" });
    if (ruta === "/api/files/default/nota.oga") return res.writeHead(200, { "content-type": "audio/ogg" }).end("voz");
    if (ruta === "/api/sendText" || ruta === "/api/sendFile") {
      if (estado !== "WORKING") return json(422, {});
      enviados.push({ ruta, cuerpo });
      return json(201, { id: `true_${cuerpo.chatId}_ENV${enviados.length}` });
    }
    return json(404, {});
  });
  await new Promise<void>((f) => servidor.listen(Number(process.env.PW_PUERTO ?? 3200) + 1000, f));
});
test.afterAll(() => new Promise<void>((f) => void servidor.close(() => f())));

const ahora = () => Math.floor(Date.now() / 1000);
const aviso = (event: string, payload: object) => {
  const data = JSON.stringify({ event, session: "default", payload });
  return { data, headers: { "content-type": "application/json", "x-webhook-hmac": createHmac("sha512", SECRETO).update(data).digest("hex") } };
};
const a = (chat: string) => enviados.filter((e) => e.cuerpo.chatId === chat).map((e) => String(e.cuerpo.text ?? e.cuerpo.caption));

test("el administrador muestra el QR, conecta y prueba el número", async ({ page }) => {
  await ingresar(page, "admin");
  await page.goto("/chat/conexion");
  await page.getByRole("button", { name: "Mostrar código QR" }).click();
  await expect(page.getByAltText("Código QR para vincular WhatsApp")).toBeVisible();
  if (process.env.VER) await page.screenshot({ path: "/tmp/shots/qr1.png", fullPage: true });
  expect(config!.webhooks[0]).toMatchObject({ events: ["message.any", "message.ack"], hmac: { key: SECRETO } });
  expect(config!.webhooks[0].url).toMatch(/\/api\/whatsapp\/puente$/);
  await page.goto("/chat");
  await expect(page.getByText(/WhatsApp está desconectado/)).toBeVisible();

  estado = "WORKING";
  await page.goto("/chat/conexion");
  await expect(page.getByText("+573009998877, Citas")).toBeVisible();
  if (process.env.VER) await page.screenshot({ path: "/tmp/shots/qr2.png", fullPage: true });
  await page.getByLabel("Celular").fill("311 000 0000");
  await page.getByRole("button", { name: "Enviar prueba" }).click();
  await expect(page.getByText("Ese número no tiene WhatsApp.")).toBeVisible();
  await page.getByLabel("Celular").fill("300 123 4567");
  await page.getByRole("button", { name: "Enviar prueba" }).click();
  await expect(page.getByText(/^Enviado\./)).toBeVisible();
  expect(a("573001234567@c.us")).toHaveLength(1);
});

test("un paciente escribe por WhatsApp y su cita queda en la agenda", async ({ page, request }) => {
  const chat = "573144445566@c.us";
  let n = 0;
  const escribir = async (body: string) => {
    const antes = a(chat).length;
    const m = aviso("message.any", { id: `false_${chat}_PAC${++n}`, timestamp: ahora(), fromMe: false, source: "app", body, _data: { Info: { PushName: "Rosa QR" } } });
    expect((await request.post("/api/whatsapp/puente", m)).status()).toBe(200);
    expect((await request.post("/api/whatsapp/puente", m)).status()).toBe(200); // reintento: no se duplica
    await expect.poll(() => a(chat).length, { timeout: 15_000 }).toBeGreaterThan(antes);
    return a(chat).at(-1)!;
  };
  expect(await escribir("Hola, quiero agendar una cita")).toMatch(/autoriz/i);
  await escribir("sí");
  await escribir("Rosa Elena Quintero Ruiz");
  await escribir(`CC ${String(Date.now()).slice(-9)}`);
  await escribir("15/03/1990");
  for (let i = 0; i < 4 && !/quedó agendada|cita agendada|¡?Listo/i.test(a(chat).at(-1)!); i++) await escribir(/confirm/i.test(a(chat).at(-1)!) ? "sí" : "1");
  if (process.env.VER) console.log(a(chat).join("\n----\n"));

  // La cita existe en la ficha del paciente, no sólo en lo que dice el asistente.
  await ingresar(page, "recepcion");
  await page.goto("/pacientes?q=Quintero");
  await page.getByRole("link", { name: /Quintero/ }).first().click();
  await expect(page.getByText(/WhatsApp/).first()).toBeVisible();
  await page.goto("/chat");
  await page.getByRole("link", { name: /Rosa/ }).first().click();
  await expect(page.getByRole("link", { name: "Reprogramar" })).toBeVisible(); // próxima cita real del paciente
});

test("si contestan desde el celular, el asistente se calla; el celular oculto se resuelve", async ({ page, request }) => {
  const chat = "573155554433@c.us"; // WhatsApp lo entrega como 111222333@lid
  const poner = (p: object) => request.post("/api/whatsapp/puente", aviso("message.any", { timestamp: ahora(), ...p }));
  await poner({ id: "false_111222333@lid_L1", fromMe: false, body: "hola", _data: { Info: { PushName: "Lid Prueba" } } });
  await expect.poll(() => a(chat).length).toBe(1);
  await poner({ id: "true_111222333@lid_API", fromMe: true, source: "api", body: "eco del asistente" });
  await poner({ id: "true_111222333@lid_CEL", fromMe: true, source: "app", body: "Hola, te atiende Laura" });
  await poner({ id: "false_111222333@lid_L2", fromMe: false, body: "quiero agendar" });
  await poner({ id: "false_111222333@lid_VIEJO", fromMe: false, body: "mensaje de hace días", timestamp: ahora() - 200_000 });
  await poner({ id: "false_120363@g.us_G1_57@c.us", fromMe: false, body: "mensaje de grupo" });
  await poner({ id: "false_111222333@lid_V1", fromMe: false, body: "", hasMedia: true, media: { url: "http://interno:3000/api/files/default/nota.oga", mimetype: "audio/ogg; codecs=opus" } });
  await request.post("/api/whatsapp/puente", aviso("message.ack", { id: "true_111222333@lid_CEL", fromMe: true, ack: 3 }));

  await ingresar(page, "recepcion");
  await page.goto("/chat");
  await expect(page.getByText(/mensaje de grupo|WhatsApp está desconectado/)).toHaveCount(0);
  await page.getByRole("link", { name: /Lid Prueba/ }).first().click();
  const m = page.getByLabel("Mensajes");
  await expect(m.getByText("Hola, te atiende Laura")).toBeVisible();
  await expect(m.getByText("Desde el celular")).toBeVisible();
  await expect(m.getByText(/leído/)).toBeVisible();
  await expect(m.getByText(/eco del asistente|hace días/)).toHaveCount(0);
  await expect(m.getByText("Nota de voz: «Hola, quiero agendar una cita»")).toBeVisible({ timeout: 20_000 });
  expect(a(chat)).toHaveLength(1); // no volvió a hablar
});

test("varios mensajes seguidos se contestan en orden, sin repetir el paso", async ({ request }) => {
  const chat = "573177778899@c.us";
  const poner = (id: string, body: string) => request.post("/api/whatsapp/puente", aviso("message.any", { id: `false_${chat}_${id}`, timestamp: ahora(), fromMe: false, body }));
  await poner("S0", "quiero agendar una cita");
  await expect.poll(() => a(chat).length).toBe(1);
  await poner("S1", "sí");
  await Promise.all([poner("S2", "Marta Lucía Pérez"), poner("S3", "Marta Lucía Pérez")]);
  await expect.poll(() => a(chat).length, { timeout: 15_000 }).toBe(4);
  expect(a(chat).filter((t) => /nombre completo/.test(t))).toHaveLength(1);
  expect(a(chat).filter((t) => /Gracias, Marta/.test(t))).toHaveLength(1);
});

test("sin firma válida no entra nada, y sólo el administrador abre la conexión", async ({ page, request }) => {
  const m = aviso("message.any", { id: "false_573100000000@c.us_X", body: "hola" });
  expect((await request.post("/api/whatsapp/puente", { ...m, headers: { ...m.headers, "x-webhook-hmac": "00" } })).status()).toBe(401);
  await ingresar(page, "recepcion");
  await page.goto("/chat/conexion");
  await expect(page.getByRole("heading", { name: "Sin permiso" })).toBeVisible();
});
