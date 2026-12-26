import { expect, test } from "@playwright/test";
import { cortarPedidos, leerAutomatico, leerMinutos, unirPedidos, leerContinuacion, leerDia, leerGasto, leerHora, leerMes, leerOrden, leerPacienteNuevo, leerRango, ocultarPersonas, pareceNombre, pideCriterioMedico, posiblesNombres, preguntaQuienEs, restaurarPersonas, serviciosEn } from "../src/lib/ayudante-nlu";
import { corregir, nombreParecido } from "../src/lib/ortografia";

const HOY = "2026-12-23"; // miércoles
const NOMBRES = ["laura", "gomez", "carlos", "mateo", "torres"];

test.describe("ayudante: entiende al equipo sin IA", () => {
  test("cada pedido llega a su herramienta", () => {
    const casos: [string, string][] = [
      ["¿Qué citas hay mañana?", "agenda"],
      ["agenda de hoy", "agenda"],
      ["¿quién viene el viernes?", "agenda"],
      ["Agenda a Laura Gómez para botox el viernes a las 3", "agendar"],
      ["dale una cita a Laura", "agendar"],
      ["agenda control de botox a Laura mañana 10 am", "agendar"],
      ["agenda de la próxima doctora", "agenda"],
      ["quiero reservar un espacio para Carlos", "agendar"],
      ["horas libres el lunes para láser", "huecos"],
      ["¿hay cupo mañana?", "huecos"],
      ["llegó Laura Gómez", "llego"],
      ["ya llegó don Carlos", "llego"],
      ["confirma la cita de Laura", "confirmar"],
      ["cancela la cita de Laura del viernes", "cancelar"],
      ["mueve la cita de Laura para el lunes a las 10", "reprogramar"],
      ["pásala para el jueves", "reprogramar"],
      ["cancélala", "cancelar"],
      ["confírmala", "confirmar"],
      ["cámbiale la hora a Laura", "reprogramar"],
      ["¿quién está sin confirmar mañana?", "sin_confirmar"],
      ["recuérdales la cita a los de mañana", "sin_confirmar"],
      ["¿cuándo viene Laura?", "proxima_cita"],
      ["¿a qué hora viene Carlos?", "proxima_cita"],
      ["busca a Laura Gómez", "paciente"],
      ["teléfono de Laura Gómez", "paciente"],
      ["¿quién debe plata?", "deudas"],
      ["¿cuánto debe Laura Gómez?", "deudas"],
      ["¿quiénes dejaron de venir?", "recuperar"],
      ["¿quién cumple años?", "cumpleanos"],
      ["¿qué se está acabando?", "inventario"],
      ["¿qué hay que comprar?", "inventario"],
      ["¿cuánto facturamos este mes?", "ingresos"],
      ["¿cuánto gana la clínica?", "ingresos"],
      ["¿cuánto cobramos hoy?", "ingresos"],
      ["¿cuánto se ha cobrado?", "ingresos"],
      ["total de la caja del mes", "ingresos"],
      ["reporte de ventas", "ingresos"],
      ["informe mensual", "ingresos"],
      ["¿cómo va el negocio?", "ingresos"],
      ["¿cuáles son las utilidades?", "ingresos"],
      ["la plata que entró ayer", "ingresos"],
      ["¿qué servicio genera más plata?", "ingresos"],
      ["¿cuál es la facturación total?", "ingresos"],
      ["¿en qué me puedes ayudar?", "ayuda"],
      ["abrir facturación", "abrir"],
      ["cóbrale a Laura Torres", "deudas"],
      ["¿cuánto se vendió en noviembre?", "ingresos"],
      ["¿cómo va el día?", "resumen"],
      ["recuérdame llamar a Laura el viernes", "tarea"],
      ["crea una tarea para Laura", "tarea"],
      ["escríbele a Laura que su pedido llegó", "mensaje"],
      ["mándale un mensaje a Laura", "mensaje"],
      ["¿cómo registro un pago?", "ayuda"],
      ["hazle una cita a Mateo para el martes a las 3 pm", "agendar"],
      ["quiero una cita para Mateo", "agendar"],
      ["Mateo no viene mañana", "cancelar"],
      ["no puede venir Mateo", "cancelar"],
      ["quita la cita de Mateo", "cancelar"],
      ["¿quién falta por llegar?", "sala"],
      ["¿quién está en sala?", "sala"],
      ["cóbrale a Laura", "deudas"],
      ["registrar un pago de Laura", "deudas"],
      ["¿cuánto hicimos este mes?", "ingresos"],
      ["¿qué productos se están acabando?", "inventario"],
      ["¿qué se vence pronto?", "inventario"],
      ["tomarle foto a Laura", "fotos"],
      ["llévame a caja", "abrir"],
      ["crear un paciente", "abrir"],
      ["gracias", "ayuda"],
      ["hola", "ayuda"],
    ];
    for (const [frase, h] of casos) {
      expect(leerOrden(frase, HOY)?.herramienta, frase).toBe(h);
      // Lo bien escrito no cambia al pasar por el corrector
      expect(corregir(frase, NOMBRES)).toBe(frase);
    }
    expect(leerOrden("el gato es azul", HOY)).toBeNull();
  });

  test("lo nuevo que sabe hacer", () => {
    const casos: [string, string][] = [
      ["¿quién sigue?", "siguiente"],
      ["prepárame al que sigue", "siguiente"],
      ["¿qué debo saber de Laura?", "siguiente"],
      ["historial de Laura", "historial"],
      ["¿cuándo fue la última vez que vino Laura?", "historial"],
      ["¿qué le hicimos a Laura?", "historial"],
      ["¿cuántas sesiones le quedan a Laura?", "sesiones"],
      ["paquetes por vencer", "sesiones"],
      ["¿cuánto cuesta el peeling?", "precio"],
      ["precio de la limpieza facial", "precio"],
      ["¿cuánto cobramos por el láser?", "precio"],
      ["¿cuánto cobramos el mes pasado?", "ingresos"],
      ["¿qué horas se liberaron?", "liberadas"],
      ["ayúdame a llenar los huecos", "liberadas"],
      ["anota a Laura en la lista de espera", "espera"],
      ["Laura quiere venir antes", "espera"],
      ["¿quién está en lista de espera?", "espera"],
      ["¿quién suele faltar?", "riesgo"],
      ["¿a quién hay que llamar?", "riesgo"],
      ["¿a quién le pregunto cómo sigue?", "seguimiento"],
      ["seguimientos de hoy", "seguimiento"],
      ["¿quién falta por firmar?", "firmas"],
      ["consentimientos pendientes", "firmas"],
      ["¿cómo viene la semana?", "semana"],
      ["citas de la próxima semana", "semana"],
      ["¿cuántos pacientes atendimos este mes?", "estadisticas"],
      ["¿cuántos pacientes nuevos hubo?", "estadisticas"],
      ["¿cuál es el servicio más pedido?", "estadisticas"],
      ["presupuestos pendientes", "presupuestos"],
      ["Laura no vino", "no_vino"],
      ["¿quién no vino hoy?", "no_vino"],
      ["ponle una alerta a Laura: llega siempre tarde", "alerta"],
      ["ya hice la tarea de Laura", "tarea_hecha"],
      ["marca la tarea como hecha", "tarea_hecha"],
      ["registra un gasto de 80 mil en guantes", "gasto"],
      ["pagamos 250.000 de internet", "gasto"],
      ["bloquea el viernes de 2 a 5", "bloquear"],
      ["no atiendo el lunes", "bloquear"],
      ["registra a Laura Gómez, cédula 1045678901", "nuevo_paciente"],
      ["¿quién falta por llegar?", "sala"],
      ["¿cuánto gastamos este mes?", "ingresos"],
    ];
    for (const [frase, h] of casos) {
      expect.soft(leerOrden(frase, HOY)?.herramienta, frase).toBe(h);
      expect.soft(corregir(frase, NOMBRES)).toBe(frase);
    }
  });

  test("entiende aunque venga mal escrito", () => {
    const casos: [string, string][] = [
      ["ajendale una sita a laura pal biernes alas 3", "agendar"],
      ["ke sitas ay mañna", "agenda"],
      ["kien falto oy", "no_vino"],
      ["cuanto deve laura", "deudas"],
      ["que debo saver de laura", "siguiente"],
      ["kien sige", "siguiente"],
      ["kien zuele faltar", "riesgo"],
      ["laura kiere benir antes", "espera"],
      ["cuanto kuesta la limpiesa fasial", "precio"],
      ["ya yego carlos", "llego"],
      ["canselale la sita a laura", "cancelar"],
      ["mueve la zita de laura para el juebes", "reprogramar"],
      ["cuanto faturamos este mez", "ingresos"],
      ["rrecuerdame yamar a laura mañana", "tarea"],
      ["oras livres el lunez", "huecos"],
      ["quien cumple añios", "cumpleanos"],
      ["quienes dejaron de benir", "recuperar"],
      ["que se esta acavando", "inventario"],
      ["kien esta sin comfirmar", "sin_confirmar"],
      ["busca la fixa de laura", "paciente"],
      ["quien esta en la lizta de espera", "espera"],
      ["como biene la semana", "semana"],
      ["bloquea el biernes en la tarde", "bloquear"],
      ["escrivele a laura que su pedido llego", "mensaje"],
      ["registra un gazto de 80 mil en guantes", "gasto"],
      ["cuantos pasientes atendimos este mes", "estadisticas"],
      ["consentimientos pendientez", "firmas"],
    ];
    for (const [frase, h] of casos) {
      const limpia = corregir(frase, NOMBRES, ["Limpieza facial", "Láser para manchas"]);
      expect.soft(leerOrden(limpia, HOY, frase)?.herramienta, `${frase} → ${limpia}`).toBe(h);
    }
    expect(leerOrden(corregir("ajendale una sita a laura pal biernes alas 3", NOMBRES), HOY)).toMatchObject({ fecha: "2026-12-25", hora: "15:00" });
  });

  test("no cambia nombres, correos ni lo que hay que guardar", () => {
    expect(corregir("busca a Marla Citra", [])).toBe("busca a Marla Citra"); // con mayúscula es un nombre
    expect(corregir("busca a sita gomez", ["sita", "gomez"])).toBe("busca a sita gomez");
    expect(corregir("el correo es sitas@ajenda.com")).toContain("@ajenda.com");
    expect(leerOrden(corregir("recuerdame yamar a laura por la krema", ["laura"]), HOY, "recuerdame yamar a laura por la krema")?.texto).toBe("Yamar a laura por la krema");
    expect(nombreParecido("gomes", ["gomez", "gamez"], false)).toBe("gomez");
    expect(nombreParecido("jimenes", ["jimenez"], false)).toBe("jimenez");
    expect(nombreParecido("lauda", ["laura", "lauca"], true)).toBeNull(); // dos posibles: no adivina
    expect(nombreParecido("cuenta", ["cuesta"], false)).toBeNull();
  });

  test("qué se cierra en la agenda", () => {
    expect(leerRango("bloquea el viernes de 2 a 5", HOY)).toEqual({ fecha: "2026-12-25", hora: "14:00", horaHasta: "17:00" });
    expect(leerRango("no atiendo del 5 al 10 de enero", HOY)).toEqual({ fecha: "2027-01-05", hasta: "2027-01-10" });
    expect(leerRango("bloquea el lunes en la tarde", HOY)).toEqual({ fecha: "2026-12-28", hora: "12:00", horaHasta: "23:59" });
    expect(leerRango("bloquea el lunes de 8 am a 11 am", HOY)).toEqual({ fecha: "2026-12-28", hora: "08:00", horaHasta: "11:00" });
    expect(leerRango("no atiendo mañana", HOY)).toEqual({ fecha: "2026-12-24" });
  });

  test("gastos", () => {
    expect(leerGasto("registra un gasto de 80 mil en guantes por transferencia")).toEqual({ monto: 80000, texto: "Guantes", metodo: "transferencia", categoria: "insumos" });
    expect(leerGasto("pagamos $250.000 de internet")).toMatchObject({ monto: 250000, texto: "Internet", categoria: "servicios", metodo: undefined });
    expect(leerGasto("rejistra un gazto de 83 mil en guantes de prueba").texto).toBe("Guantes de prueba");
    expect(leerGasto("registra un gasto").monto).toBeUndefined();
    expect(leerGasto("pagué 80 mil y 20 mil de luz").monto).toBeUndefined(); // dos cifras: se pregunta
  });

  test("paciente nuevo", () => {
    expect(leerPacienteNuevo("Registra a Laura Gómez Ruiz, cédula 1.045.678.901, celular 300 123 4567")).toEqual({ nombres: "Laura", apellidos: "Gómez Ruiz", tipoDocumento: "CC", documento: "1045678901", telefono: "3001234567" });
    expect(leerPacienteNuevo("registra a maría josé de la hoz perez cc 22456789")).toMatchObject({ nombres: "María José", apellidos: "de la Hoz Perez", documento: "22456789", telefono: undefined });
    expect(leerPacienteNuevo("registra a Laura")).toBeNull();
  });

  test("días", () => {
    const casos: [string, string | null][] = [
      ["mañana", "2026-12-24"],
      ["pasado mañana", "2026-12-25"],
      ["hoy en la mañana", "2026-12-23"],
      ["el viernes por la mañana", "2026-12-25"],
      ["mañana en la mañana", "2026-12-24"],
      ["el miércoles", "2026-12-30"],
      ["15 de enero", "2027-01-15"],
      ["30/12", "2026-12-30"],
      ["31 de febrero", null],
      ["a Laura", null],
    ];
    for (const [t, f] of casos) expect(leerDia(t, HOY), t).toBe(f);
  });

  test("horas", () => {
    const casos: [string, string | null][] = [
      ["a las 3", "15:00"],
      ["a las 3:30", "15:30"],
      ["a las 3 y media", "15:30"],
      ["a las 10", "10:00"],
      ["9 am", "09:00"],
      ["2:15 p. m.", "14:15"],
      ["a las 8 de la mañana", "08:00"],
      ["a las 12 pm", "12:00"],
      ["16:40", "16:40"],
      ["el 15 de enero", null],
      ["a las 30", null],
    ];
    for (const [t, h] of casos) expect(leerHora(t), t).toBe(h);
  });

  test("sigue la conversación con otra fecha", () => {
    expect(leerContinuacion("¿y el jueves?", "agenda", HOY)).toEqual({ herramienta: "agenda", fecha: "2026-12-24" });
    expect(leerContinuacion("¿y el mes pasado?", "ingresos", HOY)).toEqual({ herramienta: "ingresos", mes: "2026-11" });
    expect(leerContinuacion("¿y el jueves?", "deudas", HOY)).toBeNull();
    expect(leerOrden("mueve la cita del viernes de Laura para el lunes a las 10", HOY)).toMatchObject({ fecha: "2026-12-28", hora: "10:00" });
  });

  test("los textos para muchos no son un mensaje a un paciente", () => {
    for (const f of ["redacta una publicación de Instagram sobre el cuidado de la piel", "ayúdame a redactar un saludo de año nuevo para los pacientes", "escribe un texto para invitar a la clínica"]) expect(leerOrden(f, HOY), f).toBeNull();
    expect(leerOrden("redacta un mensaje para Laura", HOY)?.herramienta).toBe("mensaje");
  });

  test("sabe cuándo le preguntan quién es", () => {
    for (const f of ["¿Cómo te llamas?", "quien eres", "¿cuál es tu nombre?", "¿eres un robot?"]) expect(preguntaQuienEs(f), f).toBe(true);
    for (const f of ["¿quién es el siguiente?", "¿cómo se llama la paciente de las 3?", "busca a Laura"]) expect(preguntaQuienEs(f), f).toBe(false);
  });

  test("meses", () => {
    expect(leerMes("este mes", HOY)).toBe("2026-12");
    expect(leerMes("mes pasado", HOY)).toBe("2026-11");
    expect(leerMes("mes pasado", "2027-01-04")).toBe("2026-12");
    expect(leerMes("en diciembre", "2027-01-04")).toBe("2026-12");
  });

  test("conserva las palabras de la tarea y del mensaje", () => {
    expect(leerOrden("Recuérdame llamar a Laura Gómez el viernes.", HOY)).toMatchObject({ texto: "Llamar a Laura Gómez el viernes", fecha: "2026-12-25" });
    expect(leerOrden("Escríbele a Laura que su protector solar llegó", HOY)?.texto).toBe("Su protector solar llegó");
    expect(leerOrden("mándale un mensaje a Laura", HOY)?.texto).toBeUndefined();
  });

  test("lo clínico no se contesta", () => {
    for (const t of ["¿Qué crema le receto a Laura para el acné?", "¿cuántas unidades de botox le pongo en la frente? dime cuántas unidades le aplico", "¿es maligno este lunar?", "¿qué tiene la paciente?", "diagnostica esta mancha"]) expect(pideCriterioMedico(t), t).toBe(true);
    for (const t of ["¿Qué citas hay mañana?", "¿cuánto debe Laura?", "escríbele que su crema ya llegó", "agenda a Laura para tratamiento facial", "¿qué hay que comprar?", "cancela la cita"]) expect(pideCriterioMedico(t), t).toBe(false);
  });

  test("servicio por parecido; si empatan, los devuelve todos", () => {
    const s = [{ nombre: "Toxina botulínica" }, { nombre: "Depilación láser axilas" }, { nombre: "Depilación láser piernas" }, { nombre: "Consulta dermatológica" }];
    expect(serviciosEn("cita para toxina mañana", s).map((x) => x.nombre)).toEqual(["Toxina botulínica"]);
    expect(serviciosEn("a Laura para toxina", [...s, { nombre: "Láser para manchas" }])).toHaveLength(1);
    expect(serviciosEn("depilación láser", s)).toHaveLength(2);
    expect(serviciosEn("depilación de piernas", s).map((x) => x.nombre)).toEqual(["Depilación láser piernas"]);
    expect(serviciosEn("algo", s)).toEqual([]);
  });
});

test.describe("ayudante: al modelo no le llegan datos de personas", () => {
  test("nombres, documentos, celulares y correos se tapan y se recuperan al volver", () => {
    const { oculto, claves } = ocultarPersonas("necesito que laura GÓMEZ (cc 1.045.678.901, cel 300 123 4567, l@x.co) venga con Zulma el Viernes", ["laura", "gomez"]);
    expect(oculto).not.toMatch(/laura|g[oó]mez|zulma|1\.045|300 123|l@x/i);
    expect(oculto).toMatch(/Viernes/);
    expect(restaurarPersonas("[P1] [P9]", claves)).toMatch(/\S/);
    const marcaLaura = [...claves].find(([, v]) => v === "laura")![0];
    expect(restaurarPersonas(`Hola ${marcaLaura}`, claves)).toBe("Hola laura");
  });
  test("distingue un nombre de un cambio de tema", () => {
    for (const t of ["Laura Gómez", "a Laura", "María de los Ángeles Pérez", "1.045.678.901", "es Violeta"]) expect(pareceNombre(t), t).toBe(true);
    for (const t of ["necesito saber si laura regresa pronto", "ayúdame con algo para redes", "mejor mañana"]) expect(pareceNombre(t), t).toBe(false);
  });
  test("sólo se buscan en la base las palabras que pueden ser un nombre", () => {
    expect(posiblesNombres("Agenda a Laura Gómez con la doctora Angélica mañana a las 3")).toEqual(["laura", "gomez"]);
    for (const t of ["muévela para el lunes", "cancélala", "confírmala", "escríbele", "pásala para mañana", "recuérdame llamarla"]) expect(posiblesNombres(t), t).toEqual([]);
    expect(posiblesNombres("busca a Graciela y a Carla")).toEqual(["graciela", "carla"]);
    expect(posiblesNombres("cuánto debe 1.045.678.901")).toEqual(["1045678901"]);
  });
});

test("varios pedidos en un mensaje se separan sin romper lo que se dicta", () => {
  const partir = (t: string) => unirPedidos(cortarPedidos(t).map((x) => ({ ...x, frase: corregir(x.texto, NOMBRES) })), HOY);
  expect(partir("Agenda a Laura mañana a las 3 y bloquea el sábado")).toEqual(["Agenda a Laura mañana a las 3", "bloquea el sábado"]);
  expect(partir("ajenda a Laura mañana a las 3, cancela a Carlos y avísales que voy 20 minutos tarde").length).toBeGreaterThanOrEqual(2);
  expect(partir("cancela a Carlos; enciende los cumpleaños\nquién debe")).toHaveLength(3);
  expect(partir("cancela la cita de Laura y también recuérdame llamarla")).toHaveLength(2);
  for (const una of ["recuérdame llamar a Laura y pedirle la foto", "escríbele a Laura que confirme y cancele el pago", "escríbele a Laura que traiga los exámenes y confirma la hora", "busca a Laura Gómez y Torres", "agenda control y limpieza a Laura mañana a las 3", "registra un gasto de 80 mil en guantes y gasas"]) expect(partir(una), una).toEqual([una]);
});

test("demoras, avisos y automatizaciones", () => {
  const h = (t: string) => leerOrden(corregir(t, NOMBRES), HOY, t);
  expect(h("voy media hora tarde")).toMatchObject({ herramienta: "demora", minutos: 30 });
  expect(h("avísales que voy con 20 minutos de retraso")).toMatchObject({ herramienta: "demora", minutos: 20 });
  expect(h("estoy atrasada")).toMatchObject({ herramienta: "demora", minutos: undefined });
  expect(h("me voy a demorar hora y media")).toMatchObject({ herramienta: "demora", minutos: 90 });
  expect(h("avísales a los del viernes que no hay consulta")).toMatchObject({ herramienta: "avisar_cierre", fecha: "2026-12-25" });
  expect(h("enciende los saludos de cumpleaños")).toMatchObject({ herramienta: "automatizar", automatico: "cumpleanos", encender: true });
  expect(h("apaga los avisos de presupuestos")).toMatchObject({ herramienta: "automatizar", automatico: "presupuestos", encender: false });
  expect(h("ponme al día")).toMatchObject({ herramienta: "resumen" });
  expect(h("ponme al dia")).toMatchObject({ herramienta: "resumen" });
  expect(h("abisales q boy 20 minutos tarde")).toMatchObject({ herramienta: "demora", minutos: 20 });
  expect(h("¿quién viene mañana en la tarde?")?.herramienta).toBe("agenda");
  expect(h("Laura viene el viernes por la tarde")?.herramienta).not.toBe("demora");
  expect(h("Laura va a venir más tarde")?.herramienta).not.toBe("demora");
  expect(h("Laura llegó tarde")?.herramienta).toBe("llego");
  expect(h("avísale a Laura que voy tarde")?.herramienta).not.toBe("demora");
  // Lo de siempre no cambia de sitio.
  expect(h("dale una cita a Laura por la tarde")?.herramienta).toBe("agendar");
  expect(h("no voy a atender el viernes")?.herramienta).toBe("bloquear");
  expect(leerMinutos("en un rato")).toBeUndefined();
  expect(leerAutomatico("automatiza todo")).toEqual({ automatico: undefined, encender: true });
});

test("urgencias: cualquier día, sin confundirlas con otros pedidos", () => {
  const h = (t: string) => leerOrden(corregir(t, NOMBRES), HOY, t);
  expect(h("atiendo a Laura por urgencia hoy a las 8 de la noche")).toMatchObject({ herramienta: "agendar", urgencia: true, fecha: HOY, hora: "20:00" });
  expect(h("tengo una urgensia con Laura el domingo a las 10 de la mañana")).toMatchObject({ herramienta: "agendar", urgencia: true, hora: "10:00" });
  expect(h("recuérdame llamar a Laura, es urgente")?.herramienta).toBe("tarea");
  expect(h("agenda a Laura mañana a las 3")?.urgencia).toBeUndefined();
});
