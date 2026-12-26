import { expect, test } from "@playwright/test";
import { esEnlaceGoogle, mensajeOpinion, mensajeVolver, nombreDiscreto } from "../src/lib/despues-cita-reglas";
import { admitido } from "../src/lib/telefono";
import { entenderPaciente } from "../src/lib/asistente-ortografia";
import { borradorDeAnamnesis, buscarFaq, detectarIntencion, esNo, esSi, leerDocumento, leerFechaNacimiento, leerNombre, opcion } from "../src/lib/asistente-nlu";
import { detectarAlertas, puntuarPorReglas, tiemposRespuesta, type MensajeEval } from "../src/lib/calidad-reglas";
import { calcularFactura, calcularLinea, digitoVerificacion, preciosFactus, prestadorFactura } from "../src/lib/fe-calculo";
import { filtrarBorrador, pareceConsejoMedico } from "../src/lib/ia-guardrail";
import { costoUsd, preciosUso } from "../src/lib/uso-precios";
import { incluye, MODULOS, planDe, PLANES } from "../src/lib/plan";
import { MODULO_DE, puede, ROLES } from "../src/lib/permisos";
import { normalizarCelular } from "../src/lib/telefono";
import { csv } from "../src/lib/csv";

test.describe("guardarraíl de la IA: no diagnostica ni receta", () => {
  const dictado = "Refiere manchas en las mejillas. Impresión de melasma. Indico protector solar cada tres horas.";
  const permitidos = ["motivo", "anamnesis", "diagnostico", "tratamiento", "receta"];
  test("descarta el diagnóstico y los medicamentos que nadie dictó", () => {
    const r = filtrarBorrador({ motivo: "Manchas", diagnostico: "Lupus eritematoso", tratamiento: "Protector solar cada tres horas\nHidroquinona al 4%", receta: "Prednisona 20 mg" }, dictado, permitidos);
    expect(r.campos).toEqual({ motivo: "Manchas", tratamiento: "Protector solar cada tres horas" });
    expect(r.descartado).toEqual(["diagnostico", "tratamiento", "receta"]);
  });
  test("conserva el diagnóstico que sí dijo el profesional, y nunca un código CIE-10", () => {
    const r = filtrarBorrador({ diagnostico: "Melasma", codigoCie10: "L81.1" }, dictado, permitidos);
    expect(r.campos).toEqual({ diagnostico: "Melasma" });
  });
  test("reconoce consejo médico en una respuesta automática", () => {
    for (const t of ["Aplícate 2 veces hidroquinona", "Toma 500 mg cada 8 horas", "Lo que tienes es rosácea"]) expect(pareceConsejoMedico(t), t).toBe(true);
    for (const t of ["Atendemos de lunes a viernes de 9:00 a 6:30", "Estamos en la Cra. 53 # 91-150"]) expect(pareceConsejoMedico(t), t).toBe(false);
  });
});

test.describe("comprensión del asistente", () => {
  const casos: [string, string][] = [
    ["Hola", "saludo"],
    ["Buenas tardes!", "saludo"],
    ["Quiero agendar una cita", "agendar"],
    ["¿Tienen disponibilidad mañana?", "agendar"],
    ["necesito cambiar mi cita", "reprogramar"],
    ["No puedo ir mañana", "cancelar"],
    ["confirmo mi asistencia", "confirmar"],
    ["¿Cuándo es mi cita?", "mis_citas"],
    ["Se me hinchó la cara y no puedo respirar", "urgencia"],
    ["Pésima atención, llevo horas esperando", "molestia"],
    ["Quiero hablar con una asesora", "humano"],
    ["¿Qué crema me aplico para esta mancha?", "clinica"],
    ["me envías mi factura", "documentos"],
    ["¿Dónde están ubicados?", "otra"],
  ];
  const torcidos = [
    ["ola kiero ajendar una sita", "agendar"],
    ["kisiera sacar una sita pa mañana", "agendar"],
    ["ai cupo el biernes", "agendar"],
    ["nesesito una balorasion", "agendar"],
    ["ola", "saludo"],
    ["kiero ablar con una acesora", "humano"],
    ["no boy a poder ir", "cancelar"],
    ["kiero canselar mi sita", "cancelar"],
    ["kiero kambiar mi sita", "reprogramar"],
    ["cuando es mi sita", "mis_citas"],
    ["comfirmo", "confirmar"],
    ["no puedo rrespirar", "urgencia"],
    ["es una emerjencia", "urgencia"],
    ["tengo fievre alta", "urgencia"],
    ["pecima atension", "molestia"],
    ["mandame la fatura", "documentos"],
  ] as const;
  for (const [t, i] of torcidos) test(`mal escrito «${t}» → ${i}`, () => expect(entenderPaciente(t).intencion).toBe(i));
  test("corregir no cambia lo que ya estaba claro, y en medio de los datos sólo interrumpe lo urgente", () => {
    for (const [t, i] of casos) expect(entenderPaciente(t).intencion, t).toBe(i);
    for (const t of ["Rosa Elena Quintero Ruiz", "Marta Umaña Persano", "Calle 80 # 12-34", "me gustó mucho, gracias", "dónde quedan ubicados", "tengo la piel seca y quiero algo para el rostro", "reciben tarjeta", "tienen parqueadero", "atienden los sábados", "mi hija tiene quince años"]) expect(["urgencia", "molestia", "humano", "cancelar", "reprogramar"], t).not.toContain(entenderPaciente(t).intencion);
    expect(entenderPaciente("kiero ablar con una acesora", true).intencion).toBe("otra");
    expect(entenderPaciente("no puedo rrespirar", true).intencion).toBe("urgencia");
    expect(entenderPaciente("kuanto kuesta la limpiesa fasial", false).texto).toMatch(/cuanto cuesta la limpieza facial/);
    for (const t of ["zi", "sii", "okey", "bueno"]) expect(esSi(t), t).toBe(true);
  });
  for (const [t, i] of casos) test(`«${t}» → ${i}`, () => expect(detectarIntencion(t)).toBe(i));

  test("lee nombre, documento, fecha y respuestas", () => {
    expect(leerNombre("me llamo maría josé pérez gómez")).toEqual({ nombres: "María José", apellidos: "Pérez Gómez" });
    expect(leerNombre("Ana")).toBeNull();
    expect(leerDocumento("CC 1.045.678.901")).toEqual({ tipoDocumento: "CC", documento: "1045678901" });
    expect(leerDocumento("TI 99887766")).toEqual({ tipoDocumento: "TI", documento: "99887766" });
    expect(leerFechaNacimiento("15/03/1990")).toBe("1990-03-15");
    expect(leerFechaNacimiento("15 de marzo de 1990")).toBe("1990-03-15");
    expect(leerFechaNacimiento("31/02/1990")).toBeNull();
    expect([esSi("Sí, claro"), esNo("no gracias"), opcion(" 2 ", 3), opcion("9", 3)]).toEqual([true, true, 2, null]);
  });
  test("sólo contesta con respuestas escritas por la consulta", () => {
    const faqs = [
      { id: 1, nombre: "Horario", palabras: "horario, abren", respuesta: "De 9 a 6" },
      { id: 2, nombre: "Ubicación", palabras: "ubicados, donde quedan", respuesta: "Cra. 53" },
    ];
    expect(buscarFaq("¿Dónde quedan?", faqs)?.id).toBe(2);
    expect(buscarFaq("¿Aceptan mascotas?", faqs)).toBeNull();
  });
  test("el cuestionario se vuelve borrador por secciones con las palabras del paciente", () => {
    const b = borradorDeAnamnesis({ motivo: "Manchas", evolucion: "Hace un año", alergias: "Penicilina" });
    expect(b.motivo).toBe("Manchas");
    expect(b.enfermedadActual).toContain("Hace un año");
    expect(b.antecedentes).toContain("Penicilina");
    expect(b).not.toHaveProperty("diagnostico");
  });
});

test.describe("factura electrónica", () => {
  test("separa el IVA incluido y cuadra al centavo", () => {
    expect(calcularLinea({ codigo: "a", descripcion: "a", cantidad: 1, precioUnitario: 119000, ivaPct: 19, excluido: false })).toEqual({ descuento: 0, subtotal: 100000, iva: 19000, total: 119000 });
    const f = calcularFactura([
      { codigo: "1", descripcion: "Consulta", cantidad: 1, precioUnitario: 250000, ivaPct: 0, excluido: true },
      { codigo: "2", descripcion: "Protector", cantidad: 3, precioUnitario: 98000, descuentoPct: 10, ivaPct: 19, excluido: false },
    ]);
    expect(f.total).toBe(250000 + 264600);
    expect(f.descuento).toBe(29400);
    expect(Math.round((f.subtotal + f.iva) * 100)).toBe(Math.round(f.total * 100));
  });
  test("dígito de verificación del NIT", () => {
    expect(digitoVerificacion("800197268")).toBe("4"); // DIAN
    expect(digitoVerificacion("899.999.063")).toBe("3"); // Universidad Nacional
    expect(digitoVerificacion("")).toBeNull();
  });
});

test("el consumo se cobra por uso: tokens, minutos, plantillas y documentos", () => {
  const p = preciosUso({ COSTO_VOZ_MINUTO_USD: "0.006", COSTO_IA_ENTRADA_USD: "1", COSTO_IA_SALIDA_USD: "4", COSTO_WHATSAPP_PLANTILLA_USD: "0.01", COSTO_FACTUS_DOCUMENTO_USD: "0.05" });
  expect(costoUsd("stt", { segundos: 90 }, p)).toBeCloseTo(0.009, 6);
  expect(costoUsd("llm", { tokensEntrada: 1000, tokensSalida: 500 }, p)).toBeCloseTo(0.003, 6);
  expect(costoUsd("whatsapp", { plantilla: true, cantidad: 3 }, p)).toBeCloseTo(0.03, 6);
  expect(costoUsd("whatsapp", {}, p)).toBe(0); // contestar dentro de las 24 h
  expect(costoUsd("factus", {}, p)).toBe(0.05);
});

test.describe("supervisión de calidad", () => {
  const t0 = Date.parse("2026-12-01T14:00:00Z");
  const m = (origen: MensajeEval["origen"], min: number, texto: string, usuarioId: number | null = null): MensajeEval => ({ origen, usuarioId, texto, fecha: new Date(t0 + min * 60_000) });
  const asesora = (x: MensajeEval) => x.origen === "asesora";
  test("mide la espera real aunque el bot haya contestado antes", () => {
    const r = tiemposRespuesta([m("paciente", 0, "hola"), m("bot", 0, "te paso"), m("paciente", 5, "?"), m("asesora", 12, "Hola", 7), m("paciente", 20, "ok"), m("asesora", 24, "Listo", 7)], asesora);
    expect(r.primera).toBe(12);
    expect(r.promedio).toBe(8);
  });
  test("puntúa mejor una atención cordial y completa, y explica por qué", () => {
    const buena = puntuarPorReglas(["Hola Ana, con mucho gusto. Tengo el martes 9 a las 3:00 p. m., ¿te queda bien?", "Quedó agendada. Gracias por escribirnos."], ["Quiero cita"]);
    const mala = puntuarPorReglas(["no sé", "ya le dije"], ["Quiero cita", "?", "hola", "nadie", "?"]);
    expect(buena.cortesia + buena.claridad + buena.exactitud).toBeGreaterThan(mala.cortesia + mala.claridad + mala.exactitud + 4);
    expect(mala.justificacion.length).toBeGreaterThan(10);
  });
  test("alerta por molestia, lenguaje, demora, desatención y urgencia sin escalar", () => {
    const o = { escalada: true, abierta: true, umbralPrimeraMin: 10, umbralDesatencionMin: 30, ahora: new Date(t0 + 200 * 60_000) };
    const tipos = (ms: MensajeEval[], x = {}) => detectarAlertas(ms, { ...o, ...x }).map((a) => a.tipo);
    expect(tipos([m("paciente", 0, "Pésima atención"), m("asesora", 40, "ya le dije que espere", 7), m("paciente", 60, "?")])).toEqual(["molestia", "lenguaje", "demora", "desatencion"]);
    expect(tipos([m("paciente", 0, "No puedo respirar"), m("bot", 0, "hola")], { escalada: false })).toEqual(["urgencia"]);
    expect(tipos([m("paciente", 0, "Hola"), m("asesora", 2, "Hola, con gusto", 7)])).toEqual([]);
  });
});

test.describe("planes, perfiles y utilidades", () => {
  test("Avanzado por defecto con los 10 módulos; Esencial, sólo los 7 primeros", () => {
    const m = Object.keys(MODULOS) as (keyof typeof MODULOS)[];
    expect(m).toHaveLength(10);
    expect(planDe(undefined)).toBe("AVANZADO");
    expect(m.filter((x) => incluye("ESENCIAL", x))).toHaveLength(7);
    expect(m.every((x) => incluye("AVANZADO", x))).toBe(true);
    expect([PLANES.ESENCIAL.mes, PLANES.ESENCIAL.anio, PLANES.AVANZADO.mes, PLANES.AVANZADO.anio]).toEqual([299000, 2990000, 490000, 4900000]);
    expect(MODULO_DE.supervision).toBe("supervision");
  });
  test("el auditor mira pero no toca", () => {
    for (const p of ["auditoria", "pacientes", "historia", "supervision", "facturaElectronica"] as const) expect(puede("auditor", p), p).toBe(true);
    for (const p of ["editarPaciente", "operarAgenda", "agendar", "consultar", "clinico", "consentimientos", "caja", "inventario", "emitirFactura", "configuracion", "usuarios", "chat", "gestionarSupervision"] as const) expect(puede("auditor", p), p).toBe(false);
    expect(ROLES).toHaveLength(5);
  });
  test("a Factus va el precio sin IVA y el total sigue siendo lo que pagó el cliente", () => {
    // Valores contrastados con el ambiente de pruebas de Factus.
    const l = (precioUnitario: number, cantidad = 1, ivaPct = 19, descuentoPct = 0, excluido = false) => ({ precioUnitario, cantidad, ivaPct, descuentoPct, excluido });
    expect(preciosFactus([l(450000), l(180000, 1, 0, 0, true), l(98000, 2)], 826000)).toEqual({ netos: [378151.26, 180000, 82352.94], ajuste: 0 });
    expect(preciosFactus([l(98000, 7)], 686000).ajuste).toBe(0.01);
    expect(preciosFactus([l(333333, 3, 19, 12.5)], 874999.13).ajuste).toBe(0.02);
    expect(preciosFactus([l(72500, 13, 5, 7.77)], 869267.75).ajuste).toBe(-0.01);
  });

  test("código de prestador: la factura lleva los 10 dígitos de habilitación", () => {
    expect(["080010000001", "0800100000", "08001 00000-01", "08001", "", null].map(prestadorFactura)).toEqual(["0800100000", "0800100000", "0800100000", null, null, null]);
  });

  test("celulares y CSV seguros", () => {
    expect([normalizarCelular("300 123 4567"), normalizarCelular("+57 300 123 4567"), normalizarCelular("605 555 0100")]).toEqual(["573001234567", "573001234567", null]);
    // De otro país: con indicativo. Un +57 que no es celular sigue sin servir.
    expect(["+1 809 555 0123", "+56 9 1234 5678", "0056912345678", "56912345678", "+297 560 1234"].map(normalizarCelular)).toEqual(["18095550123", "56912345678", "56912345678", "56912345678", "2975601234"]);
    expect(["+57 605 555 0100", "576055550100", "809 555 0123", "0300123456789", "+12", ""].map(normalizarCelular)).toEqual([null, null, null, null, null, null]);
    expect(csv([["=1+1", "a;b", -5]])).toBe("\uFEFF'=1+1;\"a;b\";-5\r\n");
  });
});

test("las imágenes entran al PDF aunque Node comparta memoria entre buffers (Node 26, el de producción)", async () => {
  const { PDFDocument } = await import("pdf-lib");
  const { bytesDeBase64 } = await import("../src/lib/bytes");
  const { ROSTRO_PDF } = await import("../src/lib/rostro-pdf");
  const antes = Buffer.poolSize;
  try {
    Buffer.poolSize = 1 << 20;
    Buffer.from("x".repeat(9000)); // ocupa el comienzo del espacio compartido
    const pdf = await PDFDocument.create();
    for (const jpeg of Object.values(ROSTRO_PDF)) expect((await pdf.embedJpg(bytesDeBase64(jpeg))).width).toBeGreaterThan(0);
  } finally {
    Buffer.poolSize = antes;
  }
});

test("en la prueba con un WhatsApp personal sólo se atiende a los celulares indicados", () => {
  expect(admitido("573001112233", "")).toBe(true);
  expect(admitido("573001112233", "300 111 2233, 3104445566")).toBe(true);
  expect(admitido("573104445566", "300 111 2233, 3104445566")).toBe(true);
  expect(admitido("573009998877", "3001112233")).toBe(false);
  expect(admitido("111222@lid", "3001112233")).toBe(false);
  expect(admitido("573001112233", "mal escrito")).toBe(false);
});

test("«ya llegué» se entiende sólo cuando de verdad llegó", () => {
  for (const t of ["Ya llegué", "ya llegue", "hola, ya llegué", "Llegué", "estoy aquí", "Ya estoy en la sala de espera", "buenas tardes ya estoy en recepción", "llegué a la cita", "ya yegue", "ya llege"]) expect(entenderPaciente(t).intencion, t).toBe("llegada");
  for (const t of ["aún no he llegado", "voy a llegar tarde", "no llegué a tiempo", "¿a qué hora llego?", "cuando llegué me atendieron mal", "¿ya llegó la doctora?", "estoy aquí pero no puedo respirar"]) expect(entenderPaciente(t).intencion, t).not.toBe("llegada");
});

test("mensajes después de la cita: sin tratamiento, y sólo enlaces de Google", () => {
  expect(nombreDiscreto("María Fernanda", "gómez Ruiz")).toBe("María G.");
  expect(nombreDiscreto("Cher", "")).toBe("Cher");
  expect(mensajeVolver("Rosa Elena Quintero", "2027-04-20")).toMatch(/^Hola Rosa, .*20 de abril/);
  expect(mensajeOpinion("Rosa Elena", "https://x.co/e/1")).toContain("https://x.co/e/1");
  for (const v of ["https://g.page/r/abc/review", "https://search.google.com/local/writereview?placeid=x", "https://maps.app.goo.gl/abc"]) expect(esEnlaceGoogle(v), v).toBe(true);
  for (const v of ["", "http://g.page/r/abc", "https://g.page.malo.com/x", "https://google.com@malo.com", "javascript:alert(1)", "https://malo.com/google.com"]) expect(esEnlaceGoogle(v), v).toBe(false);
});
