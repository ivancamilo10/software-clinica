import { test, expect } from "@playwright/test";
import { CLAVE_DEMO, ingresar } from "./ayudas";

test.describe("ingreso y sesión", () => {
  test("rechaza una contraseña incorrecta sin revelar si el usuario existe", async ({ page }) => {
    for (const usuario of ["recepcion", "no-existe"]) {
      await page.goto("/login");
      await page.getByPlaceholder("Ej. recepcion").fill(usuario);
      await page.locator('input[name="password"]').fill("clave-equivocada");
      await page.getByRole("button", { name: "Ingresar" }).click();
      await expect(page.getByText("Usuario o contraseña incorrectos.")).toBeVisible();
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("sin sesión, una página interna lleva al ingreso y vuelve a ella después", async ({ page }) => {
    await page.goto("/pacientes");
    await expect(page).toHaveURL(/\/login\?siguiente=%2Fpacientes/);
    await page.getByPlaceholder("Ej. recepcion").fill("recepcion");
    await page.locator('input[name="password"]').fill(CLAVE_DEMO);
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page).toHaveURL(/\/pacientes$/);
  });

  test("no redirige a otros sitios tras el ingreso (redirección abierta)", async ({ page }) => {
    for (const siguiente of ["https://ejemplo.com", "//ejemplo.com", "/\\ejemplo.com", "/%5Cejemplo.com"]) {
      await page.context().clearCookies();
      await ingresar(page, "recepcion", siguiente);
      expect(new URL(page.url()).host, `siguiente=${siguiente}`).toBe(`localhost:${process.env.PW_PUERTO ?? 3200}`);
    }
  });

  test("la cookie de sesión es HttpOnly y SameSite", async ({ page, context }) => {
    await ingresar(page, "recepcion");
    const c = (await context.cookies()).find((x) => x.name === "clinica_sesion");
    expect(c?.httpOnly).toBe(true);
    expect(c?.sameSite).not.toBe("None");
  });

  test("cada usuario puede cambiar su foto y sólo se sirve con sesión", async ({ page }) => {
    await ingresar(page, "recepcion", "/cuenta");
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0c8AAAAASUVORK5CYII=", "base64");
    await page.locator('input[name="fotoPerfil"]').setInputFiles({ name: "perfil.png", mimeType: "image/png", buffer: png });
    await page.getByRole("button", { name: "Guardar foto de perfil" }).click();
    await expect(page).toHaveURL(/\/cuenta\?ok=foto/);

    const imagenes = page.locator('img[src="/api/cuenta/foto"]');
    await expect(imagenes).toHaveCount(2);
    await expect(imagenes.last()).toBeVisible();
    const respuesta = await page.request.get("/api/cuenta/foto");
    expect(respuesta.status()).toBe(200);
    expect(respuesta.headers()["content-type"]).toBe("image/png");
    const navegador = page.context().browser();
    if (!navegador) throw new Error("El navegador no está disponible.");
    const visitante = await navegador.newContext();
    try {
      expect(await visitante.cookies()).toHaveLength(0);
      const sinSesion = await visitante.request.get(new URL("/api/cuenta/foto", page.url()).toString(), { maxRedirects: 0 });
      expect(sinSesion.status()).toBe(307);
      expect(sinSesion.headers().location).toContain("/login");
    } finally {
      await visitante.close();
    }

    await page.locator('input[name="fotoPerfil"]').setInputFiles({
      name: "no-es-imagen.png",
      mimeType: "image/png",
      buffer: Buffer.from("<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>"),
    });
    await page.getByRole("button", { name: "Guardar foto de perfil" }).click();
    await expect(page.getByText("El archivo no es una imagen JPG, PNG o WebP válida.")).toBeVisible();

    await page.locator('input[name="fotoPerfil"]').setInputFiles({
      name: "demasiado-grande.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.alloc(700 * 1024 + 1),
    });
    await page.getByRole("button", { name: "Guardar foto de perfil" }).click();
    await expect(page.getByText("La foto debe pesar como máximo 700 KB.")).toBeVisible();
  });

  test("cerrar sesión invalida el acceso", async ({ page }) => {
    await ingresar(page, "recepcion");
    await page.locator("details > summary").last().click();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/caja");
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("permisos por rol en las pantallas", () => {
  const casos: [Parameters<typeof ingresar>[1], string][] = [
    ["recepcion", "/usuarios"],
    ["recepcion", "/convenios"],
    ["recepcion", "/honorarios"],
    ["recepcion", "/auditoria"],
    ["contador", "/agenda/nuevo"],
    ["contador", "/pacientes"],
    ["hragheb", "/caja"],
    ["hragheb", "/facturacion"],
    ["hragheb", "/usuarios"],
  ];
  for (const [usuario, ruta] of casos)
    test(`${usuario} no entra a ${ruta}`, async ({ page }) => {
      await ingresar(page, usuario, ruta);
      await expect(page.getByRole("heading", { name: "Sin permiso" })).toBeVisible();
    });

  test("el menú lateral sólo muestra lo permitido al médico", async ({ page }) => {
    await ingresar(page, "hragheb");
    const nav = page.locator("aside nav");
    await expect(nav.getByText("Agenda", { exact: true })).toBeVisible();
    await expect(nav.getByText("Caja", { exact: true })).toHaveCount(0);
    await expect(nav.getByText("Usuarios", { exact: true })).toHaveCount(0);
  });
});
test("el instalador del servidor de WhatsApp se descarga sin entrar y no lleva claves", async ({ request }) => {
  for (const f of ["instalar.sh", "docker-compose.yml", "Caddyfile"]) {
    const r = await request.get(`/puente/${f}`, { maxRedirects: 0 });
    expect(r.status(), f).toBe(200);
    expect(await r.text()).not.toMatch(/(CLAVE|SECRET|API_KEY)[=:] *["']?[0-9a-f]{16}/);
  }
  expect((await request.get("/chat/conexion", { maxRedirects: 0 })).status()).toBe(307);
});
