import { expect, test, type Page } from "@playwright/test";
import { ingresar } from "./ayudas";

test.use({ actionTimeout: 10_000 });

const fotos = async (page: Page) => {
  await page.goto("/pacientes?q=000000");
  await page.getByRole("link", { name: /Paciente de Prueba/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Paciente de Prueba" })).toBeVisible();
  const id = Number(page.url().match(/pacientes\/(\d+)/)![1]);
  await page.goto(`/pacientes/${id}/fotos`);
  return id;
};
/** Un óvalo de (x0, y0) a (x1, y1), en fracciones de la foto. */
const ovalo = async (page: Page, [x0, y0, x1, y1]: number[]) => {
  const foto = page.getByRole("region", { name: "Medir el cambio" }).getByRole("img", { name: "Antes", exact: true });
  await foto.scrollIntoViewIfNeeded();
  const r = (await foto.boundingBox())!;
  await page.mouse.move(r.x + r.width * x0, r.y + r.height * y0);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * x1, r.y + r.height * y1, { steps: 6 });
  await page.mouse.up();
};

test("la doctora iguala las fotos, mide el cambio, lo guarda y lo puede anular", async ({ page }) => {
  await ingresar(page, "admin");
  const id = await fotos(page);
  // Sin acceso a la historia no se mide: sólo se igualan
  if (await page.getByRole("button", { name: "Igualar encuadre y luz" }).isVisible()) {
    await page.goto(`/pacientes/${id}/dermatologia`);
    await page.getByLabel(/motivo/i).last().fill("Revisión de la historia de prueba");
    await page.getByRole("button", { name: /acceder|abrir|solicitar/i }).click();
    await expect(page.getByRole("heading", { name: "Ficha dermatológica" })).toBeVisible();
    await page.goto(`/pacientes/${id}/fotos`);
  }
  await page.getByRole("button", { name: "Igualar y medir el cambio" }).click();
  await expect(page.getByText("La foto guardada no cambia.")).toBeVisible();
  await page.getByRole("button", { name: "Originales" }).click();
  await expect(page.getByText("Así se tomaron las fotos.")).toBeVisible();
  await page.getByRole("button", { name: "Ajustadas" }).click();

  await ovalo(page, [0.315, 0.46, 0.485, 0.64]);
  await expect(page.getByText(/La mancha se nota \d+ % menos\./)).toBeVisible();
  await ovalo(page, [0.52, 0.46, 0.685, 0.64]);
  const oval = page.getByRole("group", { name: /^Óvalo/ });
  await expect(oval).toHaveCount(2);
  // También con el teclado
  await oval.nth(1).press("Delete");
  await expect(oval).toHaveCount(1);
  const izquierda = () => oval.first().evaluate((e) => e.style.left);
  const antes = await izquierda();
  await oval.first().press("ArrowRight");
  expect(await izquierda()).not.toBe(antes);

  await page.getByLabel("Tu interpretación (opcional)").fill("Mejoría esperada a las seis semanas.");
  await page.getByRole("button", { name: "Guardar en la historia" }).click();
  await expect(page.getByText("Guardado en la historia.")).toBeVisible();
  const lista = page.getByRole("listitem").filter({ hasText: "Mejoría esperada a las seis semanas." });
  await expect(lista).toHaveCount(1);

  await page.goto(`/pacientes/${id}/historia`);
  await expect(page.getByRole("heading", { name: "Comparación medida de fotos" })).toBeVisible();
  const pdf = await page.request.get(`/pacientes/${id}/historia/pdf`);
  expect([pdf.status(), pdf.headers()["content-type"]]).toEqual([200, "application/pdf"]);

  await page.goto(`/pacientes/${id}/fotos`);
  await lista.getByText("Anular", { exact: true }).click();
  await lista.getByLabel("Motivo").fill("Óvalo mal ubicado");
  await lista.getByRole("button", { name: "Anular esta comparación" }).click();
  await expect(lista.getByText(/Anulada por .*Óvalo mal ubicado/)).toBeVisible(); // no se borra
});

test("la asesora iguala las fotos pero no mide ni ve lo medido", async ({ page }) => {
  await ingresar(page, "recepcion");
  await fotos(page);
  await page.getByRole("button", { name: "Igualar encuadre y luz" }).click();
  await expect(page.getByText("La foto guardada no cambia.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Medir el cambio" })).toHaveCount(0);
  await expect(page.getByText("Comparaciones guardadas")).toHaveCount(0);
});
