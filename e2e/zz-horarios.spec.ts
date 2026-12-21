// zz: cambia horarios, por eso corre al final.
import { expect, test } from "@playwright/test";
import { documentoUnico, FESTIVOS, idProfesional, ingresar, proximoDiaHabil, registrarPaciente, reservarPrimerHueco } from "./ayudas";

test("el horario se cambia libremente, pero no deja citas por fuera", async ({ page }) => {
  await ingresar(page, "admin");
  const pacienteId = await registrarPaciente(page, { nombres: "Nora", apellidos: "Horario", documento: documentoUnico() });
  const profesionalId = await idProfesional(page, "Hazem");
  await reservarPrimerHueco(page, profesionalId, proximoDiaHabil(9, FESTIVOS), pacienteId);

  await page.goto("/disponibilidad");
  const tarjeta = page.locator("article", { hasText: "Hazem" });
  await tarjeta.getByText("Agregar bloque de atención").click();
  const agregar = async (desde: string, hasta: string) => {
    await tarjeta.locator('input[name="desde"]').fill(desde);
    await tarjeta.locator('input[name="hasta"]').fill(hasta);
    await tarjeta.getByRole("button", { name: "Agregar", exact: true }).click();
  };

  // Un horario que deja fuera la cita se rechaza…
  await agregar("00:00", "23:55");
  await expect(page.getByText(/Horario (guardado|agregado)/)).toBeVisible();
  await page.goto("/disponibilidad");
  await tarjeta.getByText("Agregar bloque de atención").click();
  await agregar("00:00", "00:30");
  await expect(page.getByText(/No se puede: hay \d+ cita/)).toBeVisible();
});