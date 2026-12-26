import { createServer, type Server } from "node:http";
import { expect, test, type Page } from "@playwright/test";
import { documentoUnico, FESTIVOS, idProfesional, ingresar, proximoDiaHabil, registrarPaciente, reservarPrimerHueco } from "./ayudas";

test.use({ actionTimeout: 10_000 });

const abrir = async (page: Page) => {
  await page.getByRole("button", { name: "Agente de IA", exact: true }).click();
  const panel = page.getByRole("region", { name: "Agente de IA" });
  await expect(panel.getByText("¿Qué necesitas?")).toBeVisible();
  return panel;
};
const pedir = async (panel: ReturnType<Page["getByRole"]>, texto: string) => {
  await panel.getByLabel("Tu pedido").fill(texto);
  await panel.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(panel.getByRole("log")).toHaveAttribute("aria-busy", "false");
};
const foto = async (page: Page, n: string) => process.env.CAPTURA && page.screenshot({ path: `${process.env.CAPTURA}-${n}.png` });

test("varias cosas en un mensaje: se confirman juntas y quedan hechas", async ({ page }) => {
  await ingresar(page, "admin");
  const n = documentoUnico();
  const cual = `Varias ${n.slice(-4)}`;
  await registrarPaciente(page, { nombres: "Rosalba", apellidos: cual, documento: n });
  await page.goto("/");
  const panel = await abrir(page);
  await expect(panel.getByText(/^(Hoy|Ya pas)/).first()).toBeVisible(); // la recibe con el día
  await foto(page, "inicio");
  await pedir(panel, `recuérdame llamar a Rosalba ${cual} y pedirle la foto; apaga los cobros y enciende los saludos de cumpleaños`);
  await expect(panel.getByText("Entendí 3 cosas.")).toBeVisible();
  await expect(panel.getByText("Hacer estas 2 cosas")).toBeVisible();
  await expect(panel.getByText("«Saldo pendiente» ya está apagado.")).toBeVisible();
  await foto(page, "varias");
  await panel.getByRole("button", { name: "Hacer todo" }).click();
  await expect(panel.getByText("Las 2 cosas quedaron hechas.")).toBeVisible();
  await foto(page, "hechas");
  await page.goto("/automatizaciones");
  await expect(page.getByRole("switch", { name: /Feliz cumpleaños/ })).toBeChecked();
  await page.goto("/tareas");
  await expect(page.locator("main:visible")).toContainText("y pedirle la foto");
});

test("cerrar un día y avisarles a los que tenían cita; repetirlo no les escribe dos veces", async ({ page }) => {
  await ingresar(page, "admin");
  const n = documentoUnico();
  const id = await registrarPaciente(page, { nombres: "Matilde", apellidos: `Avisada ${n.slice(-4)}`, documento: n, whatsapp: `300${n.slice(-7)}` });
  const dia = proximoDiaHabil(25, FESTIVOS);
  await reservarPrimerHueco(page, await idProfesional(page, "Hazem"), dia, id);
  await page.goto("/");
  const panel = await abrir(page);
  const [a, m, d] = dia.split("-").map(Number);
  await pedir(panel, `no voy a atender el ${d}/${m}/${a}`);
  await panel.getByRole("button", { name: /Hazem/ }).click();
  await expect(panel.getByText(/Ojo: ya hay/)).toBeVisible();
  await panel.getByRole("button", { name: "Cerrar la agenda" }).click();
  await panel.getByRole("button", { name: /Escribirle/ }).click();
  await expect(panel.getByText(/no podremos atenderte/)).toBeVisible();
  await foto(page, "avisar");
  await panel.getByRole("button", { name: /^Enviar (el|los)/ }).click();
  await expect(panel.getByText(/(va|van) en camino/)).toBeVisible();
  await pedir(panel, `avísales a los del ${d}/${m}/${a} que no hay consulta`);
  await panel.getByRole("button", { name: /Hazem/ }).last().click();
  await panel.getByRole("button", { name: /^Enviar (el|los)/ }).click();
  await expect(panel.getByText(/Ya se les había avisado/)).toBeVisible();
});

test("la demora pregunta cuánto; la asesora no toca automatizaciones", async ({ page }) => {
  await ingresar(page, "recepcion");
  const panel = await abrir(page);
  await pedir(panel, "enciende los saludos de cumpleaños");
  await expect(panel.getByText("Tu usuario no tiene permiso para eso.")).toBeVisible();
  await pedir(panel, "la doctora va tarde");
  await panel.getByRole("button", { name: /Andrea/ }).click();
  await expect(panel.getByText("¿Cuánto se demora?")).toBeVisible();
  await panel.getByRole("button", { name: "30 minutos" }).click();
  await expect(panel.getByText(/Así les diría|no queda nadie por atender|hay que llamar/).first()).toBeVisible();
});

test("por urgencia la doctora atiende en un festivo; la asesora no", async ({ page }) => {
  await ingresar(page, "admin");
  const n = documentoUnico();
  const cual = `Urgente ${n.slice(-4)}`;
  const id = await registrarPaciente(page, { nombres: "Eugenia", apellidos: cual, documento: n });
  const hazem = await idProfesional(page, "Hazem");
  const manana = new Date(Date.now() - 5 * 3_600_000 + 86_400_000).toISOString().slice(0, 10);
  const festivo = FESTIVOS.find((f) => f > manana)!;
  await page.goto(`/agenda/nuevo?profesional=${hazem}&fecha=${festivo}&paciente=${id}`);
  await expect(page.getByText(/No se atiende este día/)).toBeVisible();
  await page.getByRole("link", { name: "Atender por urgencia" }).click();
  await expect(page.getByRole("heading", { name: "Atender por urgencia" })).toBeVisible();
  await page.locator('input[name="inicio"]:visible').fill(`${festivo}T20:30`);
  await foto(page, "urgencia");
  await page.getByRole("button", { name: "Guardar la urgencia" }).click();
  await expect(page).toHaveURL(new RegExp(`/agenda\\?fecha=${festivo}`));
  await expect(page.locator("main:visible")).toContainText(`Eugenia ${cual}`);
  await expect(page.locator("main:visible")).toContainText(/urgencia/i);

  await page.goto("/");
  const panel = await abrir(page);
  const [a, m, d] = festivo.split("-").map(Number);
  await pedir(panel, `atiendo a Eugenia ${cual} por urgencia el ${d}/${m}/${a} a las 9 de la noche`);
  await panel.getByRole("button", { name: /Hazem/ }).click();
  await expect(panel.getByText(/La abro sólo para esta urgencia/)).toBeVisible();
  await panel.getByRole("button", { name: "Guardar la urgencia" }).click();
  await expect(panel.getByText("Listo, la cita quedó en la agenda.")).toBeVisible();

  await page.context().clearCookies();
  await ingresar(page, "recepcion");
  await page.goto(`/agenda/nuevo?profesional=${hazem}&fecha=${festivo}&paciente=${id}&urgencia=1`);
  await expect(page.getByText(/No se atiende este día/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Atender por urgencia" })).toHaveCount(0);
});

test.describe("voz natural", () => {
  test.use({ deviceScaleFactor: process.env.CAPTURA ? 2 : 1, viewport: { width: 1280, height: process.env.CAPTURA ? 960 : 720 } });
  let servidor: Server;
  const pedidos: { ruta: string; clave: string; texto: string }[] = [];
  test.beforeAll(async ({}, info) => {
    // Un segundo de tono en WAV: el navegador lo reconoce por el contenido.
    const datos = Buffer.alloc(16_000);
    for (let i = 0; i < 8000; i++) datos.writeInt16LE(Math.round(2000 * Math.sin(i / 5)), i * 2);
    const c = Buffer.alloc(44);
    c.write("RIFF", 0); c.writeUInt32LE(36 + datos.length, 4); c.write("WAVEfmt ", 8); c.writeUInt32LE(16, 16); c.writeUInt16LE(1, 20); c.writeUInt16LE(1, 22);
    c.writeUInt32LE(8000, 24); c.writeUInt32LE(16_000, 28); c.writeUInt16LE(2, 32); c.writeUInt16LE(16, 34); c.write("data", 36); c.writeUInt32LE(datos.length, 40);
    servidor = createServer((q, r) => {
      let b = "";
      q.on("data", (x) => (b += x));
      q.on("end", () => {
        pedidos.push({ ruta: q.url!, clave: String(q.headers["xi-api-key"]), texto: (JSON.parse(b) as { text: string }).text });
        // Como el plan gratuito: la voz de la biblioteca no se puede usar.
        if (q.url!.includes("TEevG4Ehpd4VIaH8XaAu")) return void r.writeHead(402, { "Content-Type": "application/json" }).end(JSON.stringify({ detail: { status: "payment_required" } }));
        r.writeHead(200, { "Content-Type": "audio/mpeg" }).end(Buffer.concat([c, datos]));
      });
    });
    await new Promise<void>((ok) => servidor.listen(Number(new URL(info.project.use.baseURL!).port) + 2000, ok));
  });
  test.afterAll(() => new Promise<void>((ok) => void servidor.close(() => ok())));

  test("saluda sola una vez al día, con los datos de la pantalla y sin nombrar pacientes", async ({ page }) => {
    expect((await page.request.get("/api/voz", { maxRedirects: 0 })).status()).not.toBe(200); // sin sesión no hay audio
    await ingresar(page, "admin");
    const parar = page.getByRole("button", { name: "Parar la voz" });
    await expect(async () => {
      if (!pedidos.length) await page.getByRole("heading", { level: 1 }).click(); // por si el navegador espera un toque
      expect(pedidos).toHaveLength(2); // la colombiana no se pudo; salió la básica
    }).toPass();
    await expect(parar).toHaveCount(0); // terminó de sonar
    expect(pedidos[1]).toMatchObject({ clave: "clave-e2e" });
    expect(pedidos[1].texto).toMatch(/^\[excited\] ¡Buen[oa]s .*citas?.*!$/);
    // Dice lo mismo que se ve en pantalla: ni un número inventado.
    const enPantalla = (await page.getByRole("main").innerText()).replace(/\s+/g, " ");
    const citas = /Hoy tienes (\d+|una) citas?|Ya pas(?:ó|aron) (?:la|las \d+) citas? de hoy|Hoy no tienes citas/;
    expect(citas.exec(pedidos[1].texto)?.[0]).toBeTruthy();
    expect(enPantalla).toContain(citas.exec(pedidos[1].texto)![0]);
    expect(pedidos[1].texto).not.toMatch(/Suárez|Díaz|Santiago|\d:\d/);

    // Al volver a entrar el mismo día no suena sola otra vez.
    const otra = page.waitForResponse((r) => r.url().endsWith("/api/voz"));
    await page.reload();
    await page.getByRole("heading", { level: 1 }).click();
    expect((await otra).status()).toBe(204);

    // «Escuchar» está siempre, y repetir el mismo resumen no gasta créditos.
    const main = page.getByRole("main");
    await foto(page, "voz");
    for (let i = 0; i < 2; i++) {
      await main.getByRole("button", { name: "Escuchar" }).click();
      await expect(main.getByRole("button", { name: "Parar" })).toBeVisible();
      await expect(main.getByRole("button", { name: "Escuchar" })).toBeVisible();
    }
    expect(pedidos).toHaveLength(2);
  });

  test("a la asesora no le sale la voz en ninguna parte", async ({ page }) => {
    await ingresar(page, "recepcion");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const panel = await abrir(page);
    await pedir(panel, "ponme al día");
    await expect(page.getByRole("button", { name: "Escuchar" })).toHaveCount(0);
    expect((await page.request.get("/api/voz")).status()).toBe(403);
  });
});
