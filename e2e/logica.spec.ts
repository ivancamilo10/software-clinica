import { test, expect } from "@playwright/test";
import { atiende, puede, ROLES, veTodasLasSedes } from "../src/lib/permisos";
import { repartir } from "../src/lib/copago";
import { festivosColombia, pascua } from "../src/lib/festivos";
import { sumarDias, rangoDia, edad, aMinutos, deMinutos, lunesDe, diaSemana } from "../src/lib/fechas";
import { totalConteo } from "../src/lib/arqueo";
import { hashPassword, verificarPassword } from "../src/lib/password";
import { rutaInternaSegura } from "../src/lib/rutas";

test.describe("redirecciones tras ingresar", () => {
  test("acepta rutas internas", () => {
    for (const r of ["/", "/pacientes", "/agenda?fecha=2026-12-18", "/pacientes/12/consulta"]) expect(rutaInternaSegura(r)).toBe(r);
  });
  test("rechaza todo lo que pueda sacar al usuario de la clínica", () => {
    for (const r of ["https://x.com", "//x.com", "/\\x.com", "\\\\x.com", "/\t/x.com", "/\n/x.com", "javascript:alert(1)", "", null, undefined, "x"])
      expect(rutaInternaSegura(r), String(r)).toBe("/");
  });
});

/** Reglas de negocio puras (sin navegador ni base de datos). */

test.describe("permisos por rol", () => {
  test("sólo escribe evoluciones quien tiene ficha de profesional", () => {
    const sin = ROLES.filter((rol) => atiende({ rol, profesionalId: null }));
    const con = ROLES.filter((rol) => atiende({ rol, profesionalId: 1 }));
    expect(sin).toEqual([]); // administrar no da permiso para escribir en la historia
    expect(con).toEqual(["admin", "medico"]);
  });
  test("recepción hace arqueo ciego y no ve historias, convenios ni honorarios", () => {
    for (const p of ["verEsperado", "historia", "convenios", "honorarios", "facturacion", "usuarios"] as const) expect(puede("recepcion", p)).toBe(false);
    for (const p of ["agendar", "caja", "pacientes", "packs"] as const) expect(puede("recepcion", p)).toBe(true);
  });
  test("el contador no toca la parte clínica ni la agenda", () => {
    for (const p of ["agenda", "agendar", "historia", "pacientes", "consultar"] as const) expect(puede("contador", p)).toBe(false);
  });
  test("el médico no maneja dinero", () => {
    for (const p of ["caja", "egresos", "convenios", "facturacion", "honorarios", "packs"] as const) expect(puede("medico", p)).toBe(false);
  });
  test("la administración es exclusiva del administrador; la auditoría también la lee el auditor", () => {
    for (const p of ["usuarios", "profesionales", "organizacion", "configuracion"] as const) expect(ROLES.filter((r) => puede(r, p))).toEqual(["admin"]);
    expect(ROLES.filter((r) => puede(r, "auditoria"))).toEqual(["admin", "auditor"]);
    expect(ROLES.filter(veTodasLasSedes)).toEqual(["admin", "auditor"]);
  });
});

test.describe("reparto de copagos", () => {
  test("cuota fija + porcentaje", () => {
    expect(repartir(100_000, 5_000, 10)).toEqual({ paciente: 15_000, aseguradora: 85_000 });
  });
  test("el paciente nunca paga más que el precio", () => {
    expect(repartir(4_000, 5_000, 0)).toEqual({ paciente: 4_000, aseguradora: 0 });
    expect(repartir(50_000, 10_000, 100)).toEqual({ paciente: 50_000, aseguradora: 0 });
  });
  test("sin copago, todo a la aseguradora; redondeo a pesos", () => {
    expect(repartir(80_000, 0, 0)).toEqual({ paciente: 0, aseguradora: 80_000 });
    expect(repartir(33_333, 0, 10)).toEqual({ paciente: 3_333, aseguradora: 30_000 });
  });
});

test.describe("festivos de Colombia", () => {
  test("domingo de Pascua", () => {
    const ymd = (d: Date) => d.toISOString().slice(0, 10);
    expect(ymd(pascua(2025))).toBe("2025-04-20");
    expect(ymd(pascua(2026))).toBe("2026-04-05");
    expect(ymd(pascua(2027))).toBe("2027-03-28");
  });
  test("calendario 2026 completo (Ley Emiliani)", () => {
    expect(festivosColombia(2026).map((f) => f.fecha)).toEqual([
      "2026-01-01", "2026-01-12", "2026-03-23", "2026-04-02", "2026-04-03", "2026-05-01", "2026-05-18",
      "2026-06-08", "2026-06-15", "2026-06-29", "2026-07-20", "2026-08-07", "2026-08-17", "2026-10-12",
      "2026-11-02", "2026-11-16", "2026-12-08", "2026-12-25",
    ]);
  });
  test("dos festivos el mismo lunes se unen (2025-06-30)", () => {
    const f = festivosColombia(2025).filter((x) => x.fecha === "2025-06-30");
    expect(f).toHaveLength(1);
    expect(f[0].nombre).toContain(" y ");
  });
  test("los trasladables siempre caen lunes", () => {
    for (const y of [2025, 2026, 2027, 2028])
      for (const f of festivosColombia(y).filter((x) => /Reyes|San José|San Pedro|Asunción|Raza|Todos los Santos|Cartagena|Ascensión|Corpus|Sagrado/.test(x.nombre)))
        expect(diaSemana(f.fecha), `${f.nombre} ${f.fecha}`).toBe(1);
  });
});

test.describe("fechas en hora de Colombia", () => {
  test("sumar días cruza meses y años", () => {
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(sumarDias("2026-03-01", -1)).toBe("2026-02-28");
  });
  test("el día empieza a medianoche de Bogotá (05:00 UTC)", () => {
    const { inicio, fin } = rangoDia("2026-12-16");
    expect(inicio.toISOString()).toBe("2026-12-16T05:00:00.000Z");
    expect(fin.getTime() - inicio.getTime()).toBe(86_400_000);
  });
  test("lunes de la semana y minutos", () => {
    expect(lunesDe("2026-12-20")).toBe("2026-12-14");
    expect(lunesDe("2026-12-14")).toBe("2026-12-14");
    expect(aMinutos("07:30")).toBe(450);
    expect(deMinutos(450)).toBe("07:30");
  });
  test("edad", () => {
    expect(edad(null)).toBeNull();
    const hace30 = `${Number(new Date().getFullYear()) - 30}-01-01`;
    expect(edad(hace30)).toBe(30);
  });
});

test.describe("arqueo y contraseñas", () => {
  test("total del conteo de billetes y monedas", () => {
    expect(totalConteo({ 100000: 2, 50000: 1, 1000: 3, 50: 4 })).toBe(253_200);
    expect(totalConteo({})).toBe(0);
  });
  test("hash con sal: verifica la correcta y rechaza la incorrecta", async () => {
    const h1 = await hashPassword("una-clave-larga");
    const h2 = await hashPassword("una-clave-larga");
    expect(h1).not.toBe(h2);
    expect(await verificarPassword("una-clave-larga", h1)).toBe(true);
    expect(await verificarPassword("otra-clave-larga", h1)).toBe(false);
  });
});