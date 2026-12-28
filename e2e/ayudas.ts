import { expect, type Page } from "@playwright/test";

/** Clave de los usuarios de DEMOSTRACIÓN (la misma CLAVE_DEMO de scripts/seed.ts). Sólo existe en la base de pruebas. */
export const CLAVE_DEMO = "clinica-demo-2026";

export type UsuarioDemo = "admin" | "recepcion" | "contador" | "auditor" | "asesora" | "hragheb" | "rsalem" | "duena"; // duena la crea historia.spec

export async function ingresar(page: Page, usuario: UsuarioDemo, siguiente = "/") {
  await page.goto(`/login?siguiente=${encodeURIComponent(siguiente)}`);
  await page.getByPlaceholder("Ej. recepcion").fill(usuario);
  await page.locator('input[name="password"]').fill(CLAVE_DEMO);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** Próximo día hábil (lun–vie) desde mañana, en formato YYYY-MM-DD de Colombia, saltando los de la lista. */
export function proximoDiaHabil(desdeDias = 1, evitar: string[] = []) {
  for (let i = desdeDias; i < desdeDias + 30; i++) {
    const d = new Date(Date.now() + i * 86_400_000);
    const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(d);
    const dia = new Date(`${ymd}T12:00:00Z`).getUTCDay();
    if (dia >= 1 && dia <= 5 && !evitar.includes(ymd)) return ymd;
  }
  throw new Error("sin día hábil");
}

/** Documento único por ejecución, para no chocar con pacientes de otras pruebas. */
export const documentoUnico = () => String(Date.now()).slice(-10);
/** Festivos de este año y el siguiente (para no elegir días sin atención). */
import { festivosColombia } from "../src/lib/festivos";
const anio = new Date().getFullYear();
export const FESTIVOS = [...festivosColombia(anio), ...festivosColombia(anio + 1)].map((f) => f.fecha);

/** Registra un paciente desde la pantalla y devuelve su id. */
export async function registrarPaciente(page: Page, datos: { nombres: string; apellidos: string; documento: string; whatsapp?: string }) {
  await page.goto("/pacientes/nuevo");
  if (datos.whatsapp) {
    await page.locator('input[name="telefono"]').fill(datos.whatsapp);
    await page.locator('select[name="canalRecordatorio"]').selectOption("whatsapp");
    await page.locator('input[name="autoriza"]').check();
  }
  await page.locator('input[name="nombres"]').fill(datos.nombres);
  await page.locator('input[name="primerApellido"]').fill(datos.apellidos);
  await page.locator('input[name="documento"]').fill(datos.documento);
  await page.getByRole("button", { name: "Registrar paciente" }).click();
  await expect(page).toHaveURL(/\/pacientes\/\d+$/);
  return Number(page.url().split("/").pop());
}

/** Id de un profesional según el selector de la agenda. */
export async function idProfesional(page: Page, nombre: string) {
  await page.goto("/agenda/nuevo");
  const v = await page.locator('select[name="profesional"] option', { hasText: nombre }).getAttribute("value");
  return Number(v);
}

/** Abre la pantalla de nuevo turno con profesional, día y paciente ya elegidos. */
export async function abrirNuevoTurno(page: Page, profesionalId: number, fecha: string, pacienteId: number) {
  await page.goto(`/agenda/nuevo?profesional=${profesionalId}&fecha=${fecha}&paciente=${pacienteId}`);
}

/** Reserva el primer hueco libre y devuelve su valor (YYYY-MM-DDTHH:MM). */
export async function reservarPrimerHueco(page: Page, profesionalId: number, fecha: string, pacienteId: number) {
  await abrirNuevoTurno(page, profesionalId, fecha, pacienteId);
  const hueco = page.locator('label[title="Libre"]').first();
  const valor = await hueco.locator('input[name="inicio"]').getAttribute("value");
  await hueco.click();
  await page.getByRole("button", { name: "Reservar turno" }).click();
  await expect(page).toHaveURL(new RegExp(`/agenda\\?fecha=${fecha}`));
  return valor!;
}

/** Traza una firma en el cuadro de la página. */
export async function firmar(page: Page) {
  const lienzo = page.getByLabel("Cuadro de firma");
  await lienzo.scrollIntoViewIfNeeded();
  const c = (await lienzo.boundingBox())!;
  await page.mouse.move(c.x + 30, c.y + 60);
  await page.mouse.down();
  await page.mouse.move(c.x + 120, c.y + 30, { steps: 6 });
  await page.mouse.move(c.x + 190, c.y + 80, { steps: 6 });
  await page.mouse.up();
}
