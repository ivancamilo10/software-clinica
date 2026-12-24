import { expect, test } from "@playwright/test";
import { leerContinuacion, leerDia, leerHora, leerMes, leerOrden, ocultarPersonas, pareceNombre, pideCriterioMedico, posiblesNombres, preguntaQuienEs, restaurarPersonas, serviciosEn } from "../src/lib/ayudante-nlu";

const HOY = "2026-12-23"; // miércoles

test.describe("ayudante: entiende al equipo sin IA", () => {
  test("cada pedido llega a su herramienta", () => {
    const casos: [string, string][] = [
      ["¿Qué citas hay mañana?", "agenda"],
      ["agenda de hoy", "agenda"],
      ["¿quién viene el viernes?", "agenda"],
      ["Agenda a Laura Gómez para botox el viernes a las 3", "agendar"],
      ["dale una cita a Laura", "agendar"],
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
    for (const [frase, h] of casos) expect(leerOrden(frase, HOY)?.herramienta, frase).toBe(h);
    expect(leerOrden("el gato es azul", HOY)).toBeNull();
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
