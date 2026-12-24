import { test, expect } from "@playwright/test";
import { cadenaPara } from "../src/db/cadena";
import { comprobar, leerLista } from "../src/lib/lista-servicios";
import { atiende, puede, ROLES, veTodasLasSedes } from "../src/lib/permisos";
import { repartir } from "../src/lib/copago";
import { festivosColombia, pascua } from "../src/lib/festivos";
import { sumarDias, rangoDia, edad, aMinutos, deMinutos, lunesDe, diaSemana } from "../src/lib/fechas";
import { totalConteo } from "../src/lib/arqueo";
import { hashPassword, verificarPassword } from "../src/lib/password";
import { enVistas, fmtCantidad, nombreZonaFacial, totales, zonaCercana, ZONAS_FACIALES } from "../src/lib/mapa-facial";
import { detectar, filaTitulos, leerCSV, leerDinero, leerFecha, revisar, separarFilas } from "../src/lib/importar-pacientes";
import { tiempoEntre } from "../src/lib/zonas-foto";
import { rutaInternaSegura } from "../src/lib/rutas";

test("en Vercel la base se usa por la entrada que admite muchas conexiones", () => {
  const u = (p: number, h = "aws-0-us-east-1.pooler.supabase.com") => `postgresql://postgres.abc:cl%40ve:5432x@${h}:${p}/postgres?sslmode=require`;
  expect(cadenaPara(u(5432), true)).toBe(u(6543));
  expect(cadenaPara(u(6543), true)).toBe(u(6543));
  expect(cadenaPara(u(5432), false)).toBe(u(5432)); // fuera de Vercel no se toca
  expect(cadenaPara(u(5432, "db.interna.com"), true)).toBe(u(5432, "db.interna.com"));
});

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
test.describe("mapa facial", () => {
  test("cada ancla cae en su propia zona y la derecha es la del paciente", () => {
    for (const z of ZONAS_FACIALES) for (const [x, y, w] of z.en) expect(zonaCercana(x, y, w), z.k).toBe(z.k);
    expect(nombreZonaFacial(zonaCercana(-0.36, -0.03, 0.26))).toBe("Masetero derecho");
    expect(nombreZonaFacial(zonaCercana(0.35, 0.34, 0.32))).toBe("Patas de gallo, lado izquierdo");
    expect(new Set(ZONAS_FACIALES.map((z) => z.k)).size).toBe(ZONAS_FACIALES.length);
  });
  const punto = (x: number, nx: number, nz: number, p: number, c: number, zona: string) => ({ x, y: 0.2, z: 0.4, n: [nx, 0, nz] as [number, number, number], p, c, zona });
  test("suma por producto y por zona sin errores de decimales", () => {
    const productos = [{ tipo: "toxina" as const, nombre: "A", lote: "1" }, { tipo: "relleno" as const, nombre: "B", lote: "2" }];
    const t = totales({ productos, puntos: [punto(0, 0, 1, 0, 4, "entrecejo"), punto(0, 0, 1, 0, 2.5, "frente"), punto(0, 0, 1, 1, 0.1, "menton"), punto(0, 0, 1, 1, 0.2, "menton")] });
    expect(t.map((x) => x.total)).toEqual([6.5, 0.3]);
    expect(t[1].zonas).toEqual([{ zona: "Mentón", puntos: 2, total: 0.3 }]);
    expect(fmtCantidad(t[0].total, "toxina")).toBe("6,5 U");
  });
  test("cada punto sale en una sola vista, dentro del dibujo", () => {
    const todos = ZONAS_FACIALES.flatMap((z) => z.en.map(([x, y, w, ...n]) => ({ x, y, z: w, n: n as [number, number, number] })));
    const vistas = enVistas(todos);
    expect(vistas.reduce((s, v) => s + v.puntos.length, 0)).toBe(todos.length);
    for (const v of vistas) for (const q of v.puntos) for (const c of [q.u, q.v]) expect(c > 0.02 && c < 0.98).toBe(true);
    expect(vistas.find((v) => v.puntos.some((q) => q.q.x === -0.36))!.k).toBe("derecha");
  });
});

test.describe("importar pacientes", () => {
  const HOY = "2026-12-23";
  test("reconoce columnas con tildes y encabezados previos, y no adivina «Saldo»", () => {
    expect(detectar(["Nombre del paciente", "N° Identificación", "Teléfono Celular", "Saldo", "Saldo a favor", "Por cobrar"])).toEqual(["nombreCompleto", "documento", "telefono", "", "saldo", "deuda"]);
    expect(filaTitulos([["Reporte de pacientes"], ["23/12/2026"], ["Nombres", "Apellidos", "Cédula"]])).toBe(2);
  });
  test("lee el dinero como se escribe en Colombia y como lo guarda Excel", () => {
    for (const [t, n] of [["$ 1.250.000", 1250000], ["1,250,000", 1250000], ["1250000", 1250000], ["1.250.000,50", 1250000.5], ["1250.5", 1250.5], ["350.000", 350000], ["", 0], ["-", 0], ["-5000", -5000]] as const) expect(leerDinero(t), t).toBe(n);
    expect(leerDinero("doscientos")).toBeNull();
  });
  test("lee fechas día/mes/año, ISO y el número de Excel; rechaza las que no existen", () => {
    expect(leerFecha("17/04/1988")).toBe("1988-04-17");
    expect(leerFecha("1988-04-17")).toBe("1988-04-17");
    expect(leerFecha("32250")).toBe("1988-04-17");
    expect(leerFecha("31/02/2000")).toBeNull();
  });
  test("separa nombres, limpia documentos y explica cada error", () => {
    const a = revisar({ nombreCompleto: "Ana María Pérez Gómez", documento: "C.C 1.045.678.901".replace("C.C", "CC"), saldo: "$ 200.000" }, HOY);
    expect(a.errores).toEqual({});
    expect(a.datos).toMatchObject({ nombres: "Ana María", apellidos: "Pérez Gómez", tipoDocumento: "CC", documento: "1045678901", saldo: 200000, deuda: 0 });
    expect(revisar({ nombreCompleto: "Pérez Gómez, Ana", documento: "12345" }, HOY).datos).toMatchObject({ nombres: "Ana", apellidos: "Pérez Gómez" });
    expect(Object.keys(revisar({ nombres: "Ana", email: "ana@", fechaNacimiento: "01/01/2030", deuda: "-5" }, HOY).errores).sort()).toEqual(["apellidos", "deuda", "documento", "email", "fechaNacimiento"]);
  });
  test("CSV con punto y coma, comillas y saltos de línea adentro", () => {
    expect(leerCSV('\ufeffNombre;Nota\r\n"Pérez; Ana";"dijo ""hola""\nadiós"\r\n\r\n')).toEqual([["Nombre", "Nota"], ["Pérez; Ana", 'dijo "hola"\nadiós']]);
  });
});

test("tiempo entre fotos, dicho en palabras", () => {
  for (const [b, t] of [["2026-01-01", "El mismo día"], ["2026-01-02", "1 día"], ["2026-02-12", "6 semanas"], ["2026-04-01", "3 meses"], ["2028-01-05", "2 años"]]) expect(tiempoEntre("2026-01-01", b)).toBe(t);
});

test.describe("lista de precios", () => {
  test("lee precios y duraciones como los escribe la gente", () => {
    const casos: [string, string, number | null, number | null][] = [
      ["láser manchas 650 mil", "Láser manchas", 650_000, null],
      ["Botox: $1.200.000 (45 min)", "Botox", 1_200_000, 45],
      ["- Ácido hialurónico 1 ml 1,2 millones", "Ácido hialurónico 1 ml", 1_200_000, null],
      ["Peeling\t30 min\t180000", "Peeling", 180_000, 30],
      ["1. Consulta 250k 1 hora", "Consulta", 250_000, 60],
      ["Rinomodelación 1 millón 500 mil", "Rinomodelación", 1_500_000, null],
      ["Paquete 6 sesiones láser axilas $ 540.000 pesos", "Paquete 6 sesiones láser axilas", 540_000, null],
      ["Valoración", "Valoración", null, null],
    ];
    for (const [t, nombre, precio, minutos] of casos) expect(leerLista(t), t).toEqual([{ nombre, precio, minutos }]);
  });
  test("una sola línea con varios servicios", () => {
    expect(leerLista("láser manchas 650 mil, botox 1.200.000").map((f) => f.precio)).toEqual([650_000, 1_200_000]);
    expect(leerLista("Limpieza, hidratación y mascarilla 180 mil")).toHaveLength(1);
  });
  test("un precio que no está escrito en la lista se borra", () => {
    const r = comprobar([{ nombre: "Láser", precio: 650000, minutos: 30 }, { nombre: "Botox", precio: 900000, minutos: 9999 }], "láser 650 mil\nbotox");
    expect(r).toEqual([{ nombre: "Láser", precio: 650_000, minutos: 30 }, { nombre: "Botox", precio: null, minutos: null }]);
  });
});

test("una tabla CSV guardada desde Excel, con todo en una celda, se separa sola", () => {
  const f = separarFilas([["#,N° Ficha,Nombre,Apellidos,Cliente,Identificación,Email,Tel 1"], ['1,,Ana,"Ruiz, Paz",Nombre Ana,10000 001,Ana@x.co,+573001112233']]);
  expect(detectar(f[0])).toEqual(["", "", "nombres", "apellidos", "nombreCompleto", "documento", "email", "telefono"]);
  expect(f[1]).toEqual(["1", "", "Ana", "Ruiz, Paz", "Nombre Ana", "10000 001", "Ana@x.co", "+573001112233"]);
  expect(separarFilas([["Nombre", "Documento"], ["Ana", "1"]])).toEqual([["Nombre", "Documento"], ["Ana", "1"]]);
});
