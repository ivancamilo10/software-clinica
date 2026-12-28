import { expect, test, type Page } from "@playwright/test";
import { documentoUnico, ingresar } from "./ayudas";

/** Conversa en el simulador: pasa por el mismo código que un mensaje real de WhatsApp. */
const nuevoCelular = () => `30${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
async function decir(page: Page, texto: string, espera: RegExp) {
  const campo = page.getByLabel("Mensaje del paciente");
  await campo.fill(texto);
  await page.getByRole("button", { name: "Enviar mensaje" }).click();
  await expect(campo).toHaveValue("");
  await expect(page.getByLabel("Mensajes").locator("p.whitespace-pre-line").last()).toHaveText(espera);
}

test("de la pregunta a la cita, el recordatorio y la asesora con todo el contexto", async ({ page, browser, request }) => {
  const cel = nuevoCelular();
  await ingresar(page, "admin", `/chat/simulador?telefono=${cel}`);
  await decir(page, "Hola", /asistente virtual[\s\S]*1\. Agendar una cita/);
  const saludo = page.getByLabel("Mensajes").locator("p.whitespace-pre-line").last();
  await expect(saludo.locator("strong").first()).toHaveText("¿Cómo puedo ayudarte hoy?");
  await decir(page, "¿Dónde están ubicados?", /Cra\. 53 # 91-150/);
  // Nada de medicina por chat
  await decir(page, "¿Qué crema me aplico para esta mancha?", /no puedo dar diagnósticos/i);
  // Paciente nuevo: autorización y datos
  await decir(page, "Quiero agendar una cita", /Ley 1581/);
  await decir(page, "sí", /nombre y apellido/);
  await decir(page, "Berta Conversa Robles", /número de documento/);
  await decir(page, `CC ${documentoUnico()}`, /fecha de nacimiento/);
  await decir(page, "12/05/1988", /tus datos quedaron registrados[\s\S]*¿Qué servicio/i);
  await decir(page, "1", /Horarios disponibles/);
  await decir(page, "más", /Horarios disponibles/);
  await decir(page, "1", /¿Confirmas esta reserva\?/);
  await decir(page, "sí", /¡Tu cita quedó agendada!/i);
  await decir(page, "¿Cuándo es mi cita?", /Tus próximas citas\s*1\./);
  await decir(page, "quiero cambiar mi cita", /Horarios disponibles/);
  await decir(page, "2", /Resumen de tu cita/);
  await decir(page, "sí", /quedó reprogramada/);
  await decir(page, "confirmo", /asistencia quedó confirmada/i);
  await decir(page, "Quiero hablar con una asesora", /pasé la conversación completa a una asesora/);
  // El bot calla mientras espera a una persona
  const n = await page.getByLabel("Mensajes").locator("p.whitespace-pre-line").count();
  await decir(page, "¿Siguen ahí?", /¿Siguen ahí\?/);
  expect(await page.getByLabel("Mensajes").locator("p.whitespace-pre-line").count()).toBe(n + 1);

  // La asesora recibe el caso con el resumen, lo toma, responde y lo devuelve
  const asesora = await (await browser.newContext()).newPage();
  await ingresar(asesora, "asesora", "/chat?estado=espera");
  await asesora.getByRole("link", { name: /Berta Conversa/ }).click();
  const resumen = asesora.getByLabel("Resumen del caso");
  await expect(resumen).toContainText("Pidió hablar con una persona");
  await expect(resumen).toContainText("Berta Conversa Robles");
  await expect(resumen).toContainText("confirmado");
  await asesora.getByRole("button", { name: "Tomar la conversación" }).click();
  await expect(asesora.getByText("la atiende Karen Pérez")).toBeVisible();
  await asesora.getByPlaceholder("Escribe la respuesta…").fill("Hola Berta, con mucho gusto te ayudo. ¿Qué necesitas?");
  await asesora.getByRole("button", { name: "Enviar" }).click();
  await expect(asesora.getByLabel("Mensajes").getByText("con mucho gusto te ayudo")).toBeVisible();
  await asesora.getByRole("button", { name: "Devolver al asistente" }).click();
  await expect(asesora.getByText("la lleva el asistente")).toBeVisible();

  // La cita está en la agenda y su recordatorio quedó programado; la tarea programada exige el secreto
  await page.goto("/recordatorios");
  await expect(page.getByText("Berta Conversa Robles").first()).toBeVisible();
  expect((await request.get("/api/recordatorios")).status()).toBe(401);
  const r = await request.get("/api/recordatorios", { headers: { authorization: "Bearer cron-e2e" } });
  expect(r.status()).toBe(200);
  expect(Object.values(await r.json())).not.toContain("error");
});

test("urgencia y molestia pasan de inmediato a una persona, con prioridad", async ({ page }) => {
  await ingresar(page, "admin", `/chat/simulador?telefono=${nuevoCelular()}`);
  await decir(page, "Se me hinchó la cara y no puedo respirar", /llama al 123/);
  await page.goto(`/chat/simulador?telefono=${nuevoCelular()}`);
  await decir(page, "Pésima atención, llevo horas esperando", /Lamento lo que pasó/);
  await page.goto("/chat?estado=espera");
  await expect(page.locator("main ul.card:visible li").first()).toContainText("Urgente");
  // Supervisión lo detecta sin que nadie lea el chat
  await page.goto("/supervision");
  await page.getByRole("button", { name: "Analizar ahora" }).click();
  await expect(page.getByText("Paciente molesto").first()).toBeVisible();
  await expect(page.getByRole("row", { name: /Asistente automático/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Karen Pérez/ })).toBeVisible();
  await page.getByRole("button", { name: "Resumir ayer" }).click();
  await expect(page.getByText("Qué hacer").first()).toBeVisible();
  expect((await page.request.get("/supervision/exportar")).headers()["content-type"]).toContain("text/csv");
});

test("una respuesta frecuente no puede dar consejo médico", async ({ page }) => {
  await ingresar(page, "admin", "/chat/faq");
  await page.locator("summary", { hasText: "Agregar una pregunta" }).click();
  const f = page.locator("form").filter({ has: page.getByRole("button", { name: "Agregar pregunta" }) });
  await f.locator('input[name="nombre"]').fill("Manchas");
  await f.locator('input[name="palabras"]').fill("mancha oscura");
  await f.locator('textarea[name="respuesta"]').fill("Aplícate hidroquinona cada 12 horas.");
  await f.getByRole("button", { name: "Agregar pregunta" }).click();
  await expect(page.getByText(/parece un consejo médico/)).toBeVisible();
});

test("un celular para dos pacientes: el aviso se responde en el chat y se elige de quién es la cita", async ({ page, request }) => {
  const cel = nuevoCelular();
  for (const nombre of ["Marta", "Tomas"]) {
    await page.goto("/reservar");
    await page.getByRole("link", { name: /Sede Centro/ }).click();
    await page.locator('a[href*="&pro="]').first().click();
    await page.locator('label:has(input[name="inicio"])').last().click();
    await page.locator('input[name="documento"]').fill(documentoUnico());
    await page.locator('input[name="fechaNacimiento"]').fill("1990-05-10");
    await page.locator('input[name="nombres"]').fill(nombre);
    await page.locator('input[name="apellidos"]').fill("Celular Compartido");
    await page.locator('input[name="telefono"]').fill(cel);
    await page.locator('input[name="aceptaDatos"]').check();
    await page.locator('input[name="aceptaRecordatorios"]').check();
    await page.getByRole("button", { name: "Reservar cita" }).click();
    await expect(page).toHaveURL(/\?nuevo=1/);
  }
  // Con festivos y fin de semana la primera cita puede quedar a más de 48 horas: se amplía la ventana del cuestionario.
  await ingresar(page, "admin", "/recordatorios");
  const horas = page.locator('input[name="anamnesisHoras"]');
  await horas.fill("168");
  await page.locator("form", { has: horas }).getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Guardado", { exact: false }).first()).toBeVisible();
  await request.get("/api/recordatorios", { headers: { authorization: "Bearer cron-e2e" } });
  await page.goto(`/chat/simulador?telefono=${cel}`);
  await expect(page.getByLabel("Mensajes")).toContainText("Para confirmar tu asistencia, responde confirmo");
  await expect(page.getByLabel("Mensajes")).not.toContainText("/reservar/");
  await decir(page, "reprogramar", /¿Cuál cita quieres reprogramar/);
  await decir(page, "2", /Horarios disponibles/);
  await decir(page, "1", /Resumen de tu cita/);
  await decir(page, "sí", /quedó reprogramada/);
  await decir(page, "confirmo", /¿Cuál cita quieres confirmar\?[\s\S]*para (Marta|Tomas)/);
  await decir(page, "2", /asistencia quedó confirmada/i);
  // Cancelar también gana sobre el cuestionario previo pendiente, y pide confirmación
  await decir(page, "no puedo asistir", /¿Cuál cita quieres cancelar\?/);
  await decir(page, "1", /Vas a cancelar/);
  await decir(page, "sí", /cancelad/i);
  // Y en medio del cuestionario, «confirmo» sigue siendo de la cita
  await decir(page, "sí", /Te haré 8 preguntas/);
  await decir(page, "confirmo", /asistencia quedó confirmada/i);
});
