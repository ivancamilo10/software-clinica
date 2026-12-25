import { expect, test, type Page } from "@playwright/test";
import { documentoUnico, FESTIVOS, ingresar, proximoDiaHabil, registrarPaciente } from "./ayudas";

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

test.describe("ayudante", () => {
  test("da una cita conversando, sólo después de confirmarla, y luego marca y cancela", async ({ page }) => {
    await ingresar(page, "recepcion");
    const documento = documentoUnico();
    await registrarPaciente(page, { nombres: "Violeta", apellidos: "Zuñiga Ayudante", documento });
    const dia = proximoDiaHabil(3, FESTIVOS);
    const [, m, d] = dia.split("-").map(Number);

    const panel = await abrir(page);
    await pedir(panel, `Agenda a violeta zuñiga el ${d}/${m}`);
    // Falta el servicio: lo pregunta con botones
    await expect(panel.getByText(/¿Qué servicio para Violeta/)).toBeVisible();
    await panel.getByRole("button", { name: /medicina general/i }).first().click();
    await expect(panel.getByText(/elige una hora/)).toBeVisible();
    await panel.getByRole("button", { name: /\d:\d{2}/ }).first().click();
    await expect(panel.getByText("Revisa los datos antes de guardar.")).toBeVisible();

    // Todavía no existe
    await page.goto(`/agenda?fecha=${dia}&vista=lista`);
    await expect(page.getByText("Violeta Zuñiga Ayudante")).toHaveCount(0);

    const p2 = await abrir(page);
    await pedir(p2, `Agenda a violeta zuñiga el ${d}/${m}`);
    await p2.getByRole("button", { name: /medicina general/i }).first().click();
    await p2.getByRole("button", { name: /\d:\d{2}/ }).first().click();
    await p2.getByRole("button", { name: "Dar la cita" }).click();
    await expect(p2.getByText("Listo, la cita quedó en la agenda.")).toBeVisible();

    await pedir(p2, "¿cuándo viene Violeta?");
    await expect(p2.getByText(/tiene 1 cita próxima/)).toBeVisible();
    // Sigue hablando de ella sin repetir el nombre
    await pedir(p2, "¿cuánto debe?");
    await expect(p2.getByText(/Violeta Zuñiga Ayudante no debe nada/)).toBeVisible();
    await pedir(p2, `muévela para el ${d}/${m}`);
    await p2.getByRole("button", { name: /\d:\d{2}/ }).first().click();
    await p2.getByRole("button", { name: "Mover la cita" }).click();
    await expect(p2.getByText("Listo, la cita quedó en la nueva hora.")).toBeVisible();
    // Un nombre desconocido no se cambia en silencio por el de ella
    await pedir(p2, "¿cuándo viene Xiomarita?");
    await expect(p2.getByText(/¿De qué paciente\?/)).toBeVisible();
    await pedir(p2, "¿cuándo viene Violeta?");
    await pedir(p2, "confírmala");
    await p2.getByRole("button", { name: "Confirmar la cita" }).click();
    await expect(p2.getByText("Listo, la cita quedó confirmada.")).toBeVisible();
    await pedir(p2, `cancela la cita de ${documento}`);
    await p2.getByRole("button", { name: "Cancelar la cita" }).click();
    await expect(p2.getByText("Listo, la cita quedó cancelada.")).toBeVisible();
    await pedir(p2, "¿cuándo viene Violeta?");
    await expect(p2.getByText(/no tiene citas próximas/)).toBeVisible();
  });

  test("crea una tarea y prepara un mensaje; pregunta lo que falta", async ({ page }) => {
    await ingresar(page, "recepcion");
    await registrarPaciente(page, { nombres: "Rubiela", apellidos: "Tarea Ayudante", documento: documentoUnico() });
    const panel = await abrir(page);
    await pedir(panel, "Crea una tarea para Rubiela");
    await expect(panel.getByText(/¿Qué hay que hacer con Rubiela/)).toBeVisible();
    await pedir(panel, "llamarla para saber cómo sigue");
    await panel.getByRole("button", { name: "Crear la tarea" }).click();
    await expect(panel.getByText("Listo, la tarea quedó creada.")).toBeVisible();
    await panel.getByRole("link", { name: "Ver tareas" }).click();
    await expect(page.getByText("Llamarla para saber cómo sigue").filter({ visible: true }).first()).toBeVisible();

    // No autorizó mensajes: no se prepara
    await pedir(panel, "escríbele a Rubiela que su pedido llegó");
    await expect(panel.getByText(/no ha autorizado que le escribamos/)).toBeVisible();
  });

  test("registra a alguien, lo anota en espera, pone un aviso y cierra una tarea; aunque se escriba mal", async ({ page }) => {
    test.setTimeout(90_000);
    await ingresar(page, "recepcion");
    const documento = documentoUnico();
    const panel = await abrir(page);
    await pedir(panel, `rejistra a Yolima Quesedo Rúa, cedula ${documento}, celular 300 456 7788`);
    await expect(panel.getByText("Apellidos: Quesedo Rúa")).toBeVisible();
    await panel.getByRole("button", { name: "Registrar al paciente" }).click();
    await expect(panel.getByText(/Listo, quedó registrado/)).toBeVisible();
    // El mismo documento no se repite
    await pedir(panel, `registra a Yolima Quesedo Rúa, cédula ${documento}`);
    await expect(panel.getByText("Ese documento ya es de Yolima Quesedo Rúa.")).toBeVisible();

    // «kezedo»: se reconoce el apellido por cómo suena
    await pedir(panel, "anota a yolima kezedo en la lizta de espera");
    await panel.getByRole("button", { name: "Anotar en la lista" }).click();
    await expect(panel.getByText("Listo, quedó en la lista de espera.")).toBeVisible();
    await pedir(panel, "kien esta en lista de espera");
    await expect(panel.getByRole("log").getByRole("link", { name: "Yolima Quesedo Rúa" }).last()).toBeVisible();

    await pedir(panel, "ponle una alerta a Yolima: siempre llega tarde");
    await panel.getByRole("button", { name: "Poner el aviso" }).click();
    await expect(panel.getByText("Listo, el aviso quedó en su ficha.")).toBeVisible();
    await pedir(panel, "que debo saver de yolima");
    await expect(panel.getByText("no ha venido todavía", { exact: false })).toBeVisible();
    await expect(panel.getByText("Siempre llega tarde").last()).toBeVisible();

    await pedir(panel, "recuerdame pedirle los examenes a yolima");
    await panel.getByRole("button", { name: "Crear la tarea" }).click();
    await expect(panel.getByText("Listo, la tarea quedó creada.")).toBeVisible();
    await pedir(panel, "ya hice la tarea de yolima");
    await panel.getByRole("button", { name: "Marcar como hecha" }).click();
    await expect(panel.getByText("Listo, la tarea quedó hecha.")).toBeVisible();
    await pedir(panel, "ya hice la tarea de yolima");
    await expect(panel.getByText("no tiene tareas por hacer", { exact: false })).toBeVisible();

    // Sale de la lista para no quedar de primera en las otras pruebas
    await page.goto("/huecos");
    const quitar = page.getByRole("button", { name: "Quitar a Yolima Quesedo Rúa de la lista" });
    await quitar.click();
    await expect(quitar).toHaveCount(0);
  });

  test("registra un gasto y cierra la agenda de un día", async ({ page }) => {
    await ingresar(page, "admin");
    const panel = await abrir(page);
    await pedir(panel, "registra un gasto");
    await pedir(panel, "mejor no");
    await expect(panel.getByText("Listo, lo dejamos así. ¿Algo más?")).toBeVisible();
    await pedir(panel, "registra un gazto de 83 mil en guantes de prueba");
    await panel.getByRole("button", { name: "Transferencia", exact: true }).click();
    await panel.getByRole("button", { name: "Registrar el gasto" }).click();
    await expect(panel.getByText("Listo, el gasto quedó registrado.")).toBeVisible();

    const dia = proximoDiaHabil(60, FESTIVOS);
    const [a, m, d] = dia.split("-").map(Number);
    await pedir(panel, `bloquea el ${d}/${m}/${a} de 2 a 5`);
    if (await panel.getByText("¿La agenda de quién?").isVisible()) await panel.getByRole("log").locator("button").first().click();
    await expect(panel.getByText("De 14:00 a 17:00")).toBeVisible();
    await panel.getByRole("button", { name: "Cerrar la agenda" }).click();
    await expect(panel.getByText("Listo, la agenda quedó cerrada en ese tiempo.")).toBeVisible();
    await page.goto("/caja");
    await expect(page.locator("main:visible")).toContainText("Guantes de prueba"); // la lista está plegada
    await page.goto("/disponibilidad");
    await expect(page.getByText("Sin consulta").filter({ visible: true }).first()).toBeVisible();
  });

  for (const usuario of ["admin", "recepcion", "hragheb", "contador", "auditor"] as const)
    test(`todo lo que ofrece la lista responde: ${usuario}`, async ({ page }) => {
      test.setTimeout(120_000);
      await ingresar(page, usuario);
      const panel = await abrir(page);
      const log = panel.getByRole("log");
      await pedir(panel, "ke puedes hacer");
      await expect(log.getByRole("heading", { name: "Agenda", exact: true }).or(log.getByRole("heading", { name: "Dinero y productos" })).first()).toBeVisible();
      const nombres = await log.locator("section").getByRole("button").allTextContents();
      expect(nombres.length).toBeGreaterThan(3);
      expect(nombres.includes("Cuánto entró este mes")).toBe(usuario === "admin");
      if (usuario !== "admin") expect(nombres).not.toContain("Cuánto entró este mes");
      for (const n of nombres) {
        await log.locator("section").getByRole("button", { name: n, exact: true }).click();
        await expect(log).toHaveAttribute("aria-busy", "false");
        await expect(log.getByRole("alert"), n).toHaveCount(0);
        await expect(log.getByText("No tienes permiso"), n).toHaveCount(0);
        await expect(log.getByText("Tu usuario no tiene permiso"), n).toHaveCount(0);
        await expect(log.locator("ol > li").last(), n).toHaveText(/\S{3,}/);
        // Aunque esté preguntando algo, se puede cambiar de tema
        await pedir(panel, "¿qué puedes hacer?");
      }
    });

  test("respeta los permisos y no da consejos médicos", async ({ page }) => {
    await ingresar(page, "recepcion");
    let panel = await abrir(page);
    await expect(panel.getByRole("button", { name: "Citas de mañana", exact: true })).toBeVisible();
    await expect(panel.getByRole("button", { name: "¿Cuánto entró este mes?" })).toHaveCount(0);
    await pedir(panel, "¿cuánto facturamos este mes?");
    await expect(panel.getByText("Los totales de la clínica sólo los ve la administración.")).toBeVisible();
    await expect(panel.getByRole("log")).not.toContainText("$");
    await pedir(panel, "reporte de ventas del mes");
    await expect(panel.getByText("Los totales de la clínica sólo los ve la administración.")).toHaveCount(2);
    await expect(panel.getByRole("log")).not.toContainText("$");
    await pedir(panel, "¿qué crema le receto a Laura para el acné?");
    await expect(panel.getByText(/Eso lo decide la médica/)).toBeVisible();
    await pedir(panel, "como te llamas");
    await expect(panel.getByText(/Soy la agente de IA de la Dra\. Angélica Gnecco/).last()).toBeVisible();
    await pedir(panel, "¿cómo registro un pago?");
    await expect(panel.getByRole("link", { name: "Ir a caja" })).toBeVisible();

    await page.context().clearCookies();
    await ingresar(page, "contador");
    panel = await abrir(page);
    await pedir(panel, "¿qué citas hay hoy?");
    await expect(panel.getByText("Tu usuario no tiene permiso para eso.")).toBeVisible();

    await page.context().clearCookies();
    await ingresar(page, "admin");
    panel = await abrir(page);
    await panel.getByRole("button", { name: "¿Cuánto entró este mes?" }).click();
    await expect(panel.getByText(/entraron \$/)).toBeVisible();
  });

  test("en el celular ocupa la pantalla y todos los pedidos del comienzo responden", async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await ingresar(page, "admin");
    const panel = await abrir(page);
    // Entra deslizándose: se mide cuando termina
    await expect.poll(async () => Object.values((await panel.boundingBox())!).slice(0, 3).map(Math.round)).toEqual([0, 0, 390]);
    const nombres = await panel.getByRole("log").getByRole("button").allTextContents();
    expect(nombres.length).toBeGreaterThan(6);
    for (const n of nombres) {
      await panel.getByRole("button", { name: n, exact: true }).click();
      await expect(panel.getByRole("log")).toHaveAttribute("aria-busy", "false");
      await expect(panel.getByRole("alert"), n).toHaveCount(0);
      await expect(panel.getByRole("log").locator("li p").nth(1), n).toHaveText(/\S/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      await panel.getByRole("button", { name: "Nuevo chat" }).click();
    }
    await panel.getByRole("button", { name: "Cerrar el agente" }).click();
    await expect(panel).toHaveCount(0);
  });
});
