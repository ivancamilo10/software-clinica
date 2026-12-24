/**
 * Comprensión de lo que el equipo le pide al ayudante del software. Las órdenes frecuentes se entienden aquí, sin IA.
 * Sin dependencias del servidor: se prueba en e2e/ayudante-logica.spec.ts.
 */
import { leerDocumento, normalizar } from "./asistente-nlu";
import { diaSemana, sumarDias } from "./fechas";

export const HERRAMIENTAS = [
  "agenda", // citas de un día
  "huecos", // horas libres
  "agendar",
  "reprogramar",
  "llego",
  "confirmar",
  "cancelar",
  "sin_confirmar", // a quién hay que recordarle la cita
  "proxima_cita",
  "paciente", // abrir su ficha
  "deudas",
  "recuperar",
  "cumpleanos",
  "inventario",
  "ingresos",
  "resumen", // cómo va el día
  "tarea",
  "mensaje",
  "sala", // quién está esperando y quién falta por llegar
  "fotos",
  "abrir", // ir a una pantalla
  "ayuda",
] as const;
export type Herramienta = (typeof HERRAMIENTAS)[number];

export type Orden = {
  herramienta: Herramienta;
  /** Nombre o documento como lo escribió la persona. */
  paciente?: string;
  pacienteId?: number;
  servicio?: string;
  servicioId?: number;
  profesionalId?: number;
  turnoId?: number;
  fecha?: string; // YYYY-MM-DD
  hora?: string; // HH:MM
  franja?: "manana" | "tarde";
  texto?: string; // lo que hay que recordar o decir
  mes?: string; // YYYY-MM
};

/** Lo que el ayudante le devuelve a la pantalla. */
export type Accion =
  | { tipo: "cita"; pacienteId: number; servicioId?: number; profesionalId: number; inicio: string; reprogramar?: number }
  | { tipo: "estado"; turnoId: number; estado: "en_sala" | "confirmado" | "cancelado" }
  | { tipo: "tarea"; pacienteId: number; texto: string; para?: string };
export type Fila = { titulo: string; detalle?: string; valor?: string; href?: string; whatsapp?: string };
export type Espera = { campo: "paciente" | "servicio" | "texto" | "cuando"; orden: Orden };
/** De qué se venía hablando: permite seguir con «¿y el jueves?» o «escríbele que…» sin repetir el nombre. */
export type Memoria = { pacienteId?: number; herramienta?: Herramienta };
export type Respuesta = {
  texto: string;
  memoria?: Memoria;
  filas?: Fila[];
  pasos?: string[];
  opciones?: { label: string; orden: Orden }[];
  confirmar?: { titulo: string; lineas: string[]; boton: string; accion: Accion };
  mensaje?: { celular: string | null; texto: string };
  enlace?: { href: string; label: string };
  espera?: Espera;
  error?: boolean;
};

/** Cómo se presenta el chat en el software. */
export const NOMBRE_AGENTE = "Agente de IA";
export const PRESENTACION = "Soy la agente de IA de la Dra. Angélica Gnecco.";
/** «¿Cómo te llamas?», «¿quién eres?»: se contesta siempre igual, con o sin modelo. */
export const preguntaQuienEs = (texto: string) =>
  /\b(como te llamas?|(cual es )?tu nombre|quien(es)? eres|que eres|con quien (hablo|estoy hablando)|eres (un |una )?(robot|bot|ia|persona|humana?|agente|asistente|maquina))\b/.test(normalizar(texto));

/** Pedidos de criterio clínico: el ayudante no los contesta ni los manda al modelo. */
export const pideCriterioMedico = (texto: string) =>
  /^\W*(y |dime |sabes )?(que|cual|cuant[oa]s?|cada cuanto) .*\b(recet\w*|formul(o|ar|arle)|dosis|medicamento|crema|tratamiento (le|es|para)|diagnostico|unidades (le|de|se))\b|\b(diagnostica(r|me)?|que (enfermedad )?tiene (el|la|este|esta) paciente|es (maligno|cancer|melanoma)|receta(le|r|me))\b/.test(normalizar(texto));

const REGLAS: [Herramienta, RegExp][] = [
  ["ayuda", /^(ayuda|menu|hola|buen[oa]s( dias| tardes| noches)?|que (puedes|sabes) hacer.*|(en |con |a )?que (me )?(puedes|podrias) ayudar(me)?)[\s!.?]*$/],
  ["ayuda", /^(como (se |puedo |hago (para )?|registro|creo|cambio|agrego|tomo|envio|cobro|doy|importo|descargo|imprimo)|por que|donde (veo|esta|encuentro|anoto|practico))/],
  ["ayuda", /^(muchas )?gracias\b/],
  ["tarea", /\b(recuerdame|recordarme|(crea|anota|agrega|pon|deja)(r|me)? (una |la )?(tarea|nota|pendiente)|anota(r|me)? que)\b/],
  ["sin_confirmar", /\b(sin confirmar|por confirmar|no han? confirmado|falta(n)? (por )?confirmar|recorda(r|torios?)|recuerda(les|le)? )/],
  ["mensaje", /\b(escrib(e|ir)(le|les)?|manda(r)?(le|les)?|envia(r)?(le|les)?|redacta(r|me)?|dile)\b/],
  ["recuperar", /\b(recuperar|dejaron de venir|no (han )?(vuelto|volvieron|vuelven)|hace (tiempo|meses) que no vien(e|en)|inactivos)\b/],
  ["reprogramar", /\b(reprograma(r)?(le|la)?|reagenda(r)?(le|la)?|muev(e|ele|ela)(la|le)?|mover(le|la|lo)?|corre(r|le|la)? (la )?cita|cambia(r|le)? (la |de )?(cita|hora|fecha|dia)|cambiala|pasa(r|le)? (la )?cita|pasala|aplaza(r|la)?)\b/],
  ["sala", /\b(quien(es)? (ya )?(llego|llegaron|esta(n)?|hay|sigue(n)?|espera(n)?)|falta(n)? por (llegar|atender|venir)|sala de espera|esperando|que (pacientes )?(estan|hay) en (la )?sala|no han? llegado)\b/],
  ["llego", /\b(ya )?(llego|esta en (la )?sala|esta aqui)\b/],
  ["cancelar", /\b(cancela(r)?(la|lo|le)?|anula(r)?(la|lo|le)?|(quita|borra|elimina)(r|le)? (la |esa )?cita|no (viene|vendra|va a venir|puede (venir|asistir|ir)|podra (venir|asistir)|asiste|asistira))\b/],
  ["agendar", /\b(agenda(r|le|me|lo|la)? (a |una |la |cita )|(da(r|le)?|crea(r|le)?|aparta(r|le)?|reserva(r|le)?|program(a|ar)(le)?|pon(er|le)?|saca(r|le)?|haz(le)?|hacer(le)?|quiero|necesito|quiere|necesita|separa(r|le)?) (una |la |un )?(cita|turno|espacio)|(una |nueva )cita (para|a) (?!hoy|manana|el |la |esta))/],
  ["huecos", /\b(huecos?|hora(s)? libres?|espacios?( libres?)?|disponib(le|les|ilidad)|cupos?)\b/],
  ["confirmar", /\bconfirma(r)?(la|lo|le)?\b/],
  ["proxima_cita", /\b(cuando (viene|vuelve|tiene|es)|a que hora (viene|tiene|es)|proxima cita)\b/],
  ["cumpleanos", /\b(cumple(n|anos)?|cumpleaneros)\b/],
  ["deudas", /\b(debe(n)?|deuda(s)?|deudores|moros[oa]s?|saldos? pendientes?|por cobrar|cobra(r|rle|le)|(un |el )?pago de|pagarle|paz y salvo)\b/],
  ["ingresos", /\b(ingres(os|o|amos)|factur(amos|ado)|vend(imos|ido|io)|gan(amos|ado|ancias?)|recaud(amos|o|ado)|gastos|gastamos|utilidad|cuanto (se |hemos |ha |hay )?(genero|hizo|hicimos|hice|hecho|entro|entrado|plata|dinero)|como va el mes)\b/],
  // Otras formas de preguntar por los totales. Van aparte para no confundir «abrir facturación» ni el precio de un servicio.
  ["ingresos", /\b(cuanto (se |hemos |ha |han )*(cobr(amos|ado)|gana|produ(jo|ce|jimos|cido)|genera(mos|do)?|lleva(mos)?)(?! (por|a|un|una)\b)|(plata|dinero) (que )?(entro|ha entrado|se hizo)|genera mas (plata|dinero)|utilidades|(facturacion|ventas?|total|caja) (total|del? (mes|dia|ano|hoy|ayer|la caja|la clinica))|(reporte|informe|total) (de |del )?(las )?(ventas|ingresos|mes|mensual|caja)|(va|vamos|esta) (el |con el )?negocio)\b/],
  ["inventario", /\b(inventario|existencias|stock|acab(a|an|ando|aron|o)|poc[oa]s? unidades|se vence(n)?|agotad[oa]s?|por vencer|vencid[oa]s?|que (hay que|debo|falta) (comprar|pedir)|que comprar)\b/],
  ["resumen", /\b(resumen|como va(mos)? (el dia|hoy)|que (hay|tengo) (pendiente|para hoy|hoy)|pendientes|tareas|que me falta)\b/],
  ["agenda", /\b(agenda|citas?|turnos?|pacientes (de|del|para) (hoy|manana|el|la)|quien(es)? vien(e|en)|a quien(es)? atiendo)\b/],
  ["fotos", /\bfotos?\b/],
  ["abrir", /^(quiero ver|ver|abre|abrir|llevame|ve|ir|vamos|muestrame|crear?|registrar?|agregar?|nuev[oa]|importar?)\b/],
  ["paciente", /\b(busca(r|me)?|abr(e|ir)|ficha|telefono|celular|datos|historia) (a |de |del |la |al )*/],
];

export const CUMPLE = "De parte del equipo de la Dra. Angélica Gnecco te deseamos un feliz cumpleaños";

/** Textos para muchos («una publicación de Instagram», «un saludo para los pacientes»): no van a la ficha de nadie, los redacta el modelo. */
const TEXTO_GENERAL = /\b(publicacion|post|instagram|facebook|tiktok|redes|anuncio|volante|texto (para|sobre)|(para|a) (todos |todas )?(los|las|mis|nuestros|nuestras) (\w+ )?(pacientes|clientes|clientas))\b/;

/** La orden que mejor describe lo escrito, o null si las reglas no la reconocen. */
export function leerOrden(texto: string, hoy: string): Orden | null {
  const t = normalizar(texto).replace(/[¿¡]/g, "");
  const herramienta = REGLAS.find(([, re]) => re.test(t))?.[0];
  if (!herramienta || (herramienta === "mensaje" && TEXTO_GENERAL.test(t))) return null;
  const o: Orden = { herramienta };
  // «Mueve la cita del viernes para el lunes»: vale el último día, que es el destino.
  const destino = herramienta === "reprogramar" ? /^.*\b(?:para|al)\b(.+)$/.exec(t)?.[1] : undefined;
  const fecha = (destino && leerDia(destino, hoy)) || leerDia(t, hoy);
  if (fecha) o.fecha = fecha;
  if (herramienta === "mensaje" && /\b(cumpleanos|feliz cumple)\b/.test(t)) o.texto = CUMPLE;
  if (["agendar", "huecos", "reprogramar"].includes(herramienta)) {
    const h = leerHora(t);
    if (h) o.hora = h;
    else if (/\b(por|en|de) la manana\b/.test(t)) o.franja = "manana";
    else if (/\b(por|en|de) la tarde\b/.test(t)) o.franja = "tarde";
  }
  if (herramienta === "ingresos" && !(fecha && fecha <= hoy && !/\bmes\b/.test(t))) {
    o.mes = leerMes(t, hoy);
    delete o.fecha;
  }
  if (herramienta === "tarea" || (herramienta === "mensaje" && !o.texto)) o.texto = leerTexto(texto, herramienta);
  return o;
}

/** «¿Y el jueves?», «¿y el mes pasado?»: la misma consulta de antes con otra fecha. */
export function leerContinuacion(texto: string, antes: Herramienta | undefined, hoy: string): Orden | null {
  const t = normalizar(texto).replace(/[¿?¡!]/g, "").trim();
  if (!antes || !/^(y|pero|ahora) /.test(t) || t.split(" ").length > 7) return null;
  if (antes === "ingresos" && /\b(hoy|ayer)\b/.test(t)) return { herramienta: antes, fecha: leerDia(t, hoy)! };
  if (antes === "ingresos") return new RegExp(`\\bmes\\b|${MESES.join("|")}`).test(t) ? { herramienta: antes, mes: leerMes(t, hoy) } : null;
  const fecha = leerDia(t, hoy);
  return fecha && ["agenda", "huecos", "sin_confirmar"].includes(antes) ? { herramienta: antes, fecha } : null;
}

const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const dos = (n: number) => String(n).padStart(2, "0");
const existe = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).getUTCDate() === d && m >= 1 && m <= 12;

/** "mañana", "pasado mañana", "el viernes", "15 de enero", "15/01" → YYYY-MM-DD. Las fechas sin año son la próxima vez que ocurren. */
export function leerDia(texto: string, hoy: string): string | null {
  const t = normalizar(texto);
  if (/\bpasado manana\b/.test(t)) return sumarDias(hoy, 2);
  // «en la mañana» es la franja del día, no el día siguiente.
  if (/\bmanana\b/.test(t.replace(/\b(por|en|de|a) la manana\b/g, ""))) return sumarDias(hoy, 1);
  if (/\bhoy\b/.test(t)) return hoy;
  if (/\bayer\b/.test(t)) return sumarDias(hoy, -1);
  let r: RegExpExecArray | null;
  if ((r = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(t))) return existe(+r[1], +r[2], +r[3]) ? r[0] : null;
  let d = 0, m = 0, y = 0;
  if ((r = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/.exec(t))) [d, m, y] = [+r[1], +r[2], +(r[3] ?? 0)];
  else if ((r = new RegExp(`\\b(\\d{1,2}) de (${MESES.join("|")})(?: (?:de |del )?(\\d{4}))?`).exec(t))) [d, m, y] = [+r[1], MESES.indexOf(r[2]) + 1, +(r[3] ?? 0)];
  if (m) {
    const anio = y || Number(hoy.slice(0, 4));
    if (!existe(anio, m, d)) return null;
    const f = `${anio}-${dos(m)}-${dos(d)}`;
    return !y && f < hoy && existe(anio + 1, m, d) ? `${anio + 1}-${dos(m)}-${dos(d)}` : f;
  }
  const dia = DIAS.findIndex((x) => new RegExp(`\\b${x}\\b`).test(t));
  if (dia >= 0) return sumarDias(hoy, (dia - diaSemana(hoy) + 7) % 7 || 7);
  return null;
}

/** "a las 3", "3:30 pm", "15:00" → HH:MM. Sin decir mañana o tarde, de 1 a 6 se entiende de la tarde. */
export function leerHora(texto: string): string | null {
  const t = normalizar(texto).replace(/\b([ap])\.? ?m\b\.?/g, "$1m");
  const r = /\b(?:a las? |las? )(\d{1,2})(?::(\d{2}))?|\b(\d{1,2}):(\d{2})\b|\b(\d{1,2}) ?(?=[ap]m\b)/.exec(t);
  if (!r) return null;
  let h = Number(r[1] ?? r[3] ?? r[5]);
  let min = Number(r[2] ?? r[4] ?? 0);
  const resto = t.slice(r.index + r[0].length, r.index + r[0].length + 26);
  if (/^ y media/.test(resto)) min = 30;
  const tarde = /^( y media)? ?(pm|de la (tarde|noche))/.test(resto);
  const manana = /^( y media)? ?(am|de la manana)/.test(resto);
  if (h > 23 || min > 59) return null;
  if (tarde && h < 12) h += 12;
  else if (manana && h === 12) h = 0;
  else if (!manana && !tarde && h >= 1 && h <= 6) h += 12;
  return `${dos(h)}:${dos(min)}`;
}

export function leerMes(texto: string, hoy: string) {
  const t = normalizar(texto);
  const [y, m] = hoy.split("-").map(Number);
  if (/\bmes (pasado|anterior)\b/.test(t)) return m === 1 ? `${y - 1}-12` : `${y}-${dos(m - 1)}`;
  const i = MESES.findIndex((x) => new RegExp(`\\b${x}\\b`).test(t));
  if (i < 0) return hoy.slice(0, 7);
  const anio = /\b(20\d{2})\b/.exec(t);
  return `${anio ? anio[1] : i + 1 > m ? y - 1 : y}-${dos(i + 1)}`;
}

/** Lo que hay que recordar o decir, con las palabras y tildes de quien lo escribió. */
export function leerTexto(texto: string, h: "tarea" | "mensaje") {
  const t = texto.trim();
  const m =
    h === "mensaje"
      ? /(?:^|\s)(?:que|diciendo(?:le)?(?: que)?|:)\s+([\s\S]+)$/iu.exec(t.replace(/:/g, " : "))
      : /(?:recu[eé]rdame|recordarme|tarea(?: de| para)?|nota(?: de| para)?|pendiente|an[oó]ta(?:me)? que)\s*:?\s+(?:que\s+)?([\s\S]+)$/iu.exec(t);
  const v = m?.[1].replace(/\s+/g, " ").replace(/ ([:,.;])/g, "$1").trim().replace(/[.\s]+$/, "");
  return v ? (v.charAt(0).toLocaleUpperCase("es") + v.slice(1)).slice(0, 300) : undefined;
}

/** Palabras que nunca son el nombre de una persona, aunque alguien se apellide así. */
const COMUNES = new Set(
  `a al ante con de del desde el en entre esta este esa ese hay la las le les lo los me mi mis para pero por que quien se si sin su sus te un una uno y ya o hoy ayer manana tarde noche pasado proximo proxima
  agenda agendar agendale agendame cita citas turno turnos hora horas dia dias semana mes media libre libres hueco huecos espacio espacios disponible disponibles cupo cupos
  dame dale dar crea crear pon poner aparta reserva programa saca busca buscar abre abrir ficha historia telefono celular datos paciente pacientes doctora doctor dra dr senora senor dona don
  llego confirma confirmar cancela cancelar anula cuando viene vuelve tiene cuanto cuantos debe deben deuda deudas saldo pendiente pendientes tarea nota recuerdame anota llamar llamarla llamarlo llama
  escribe escribele manda mandale envia enviale mensaje mensajes whatsapp dile diciendo redacta pedido producto favor quiero necesito puedes nuevo nueva primera vez control consulta valoracion facial laser
  ella ellos ellas eso mismo misma algo nada mueve mover muevele cambia cambiar cambiale pasa pasala reprograma reagenda corre aplaza todavia tambien gracias
  hazle haz quita quitar borra borrar elimina venir viniendo cobrale cobrar cobra pago pagos foto fotos tomarle tomar tomale cumpleanos feliz necesita quiere separa separale
  esta aqui sala es son fue ser como donde pasar quedo listo lista llegaron mandar enviar pagar cobrar resultado resultados
  lunes martes miercoles jueves viernes sabado domingo enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre`.split(/\s+/),
);

/** «Muévela», «cancélalo», «escribirles»: órdenes sobre alguien de quien ya se habla, no nombres. */
const CON_PRONOMBRE = /^(mueve|mover|pasa|pasar|cambia|cambiar|reprograma|reprogramar|reagenda|reagendar|corre|correr|aplaza|aplazar|cancela|cancelar|anula|anular|quita|quitar|borra|borrar|confirma|confirmar|agenda|agendar|llama|llamar|escribe|escribir|manda|mandar|envia|enviar|recuerda|recordar|cobra|cobrar|busca|buscar|toma|tomar|dile|decir|pide|pedir|pregunta|preguntar|avisa|avisar|abre|abrir|da|dar|crea|crear|haz|hacer|reserva|reservar|separa|separar|aparta|apartar)(me)?(la|lo|le|las|los|les)$/;

/** Palabras de la frase que podrían ser un nombre o un documento. La base decide después cuáles lo son. */
export function posiblesNombres(texto: string) {
  return [...new Set(normalizar(texto).replace(/\b(dra|dr|doctora|doctor)\.? [a-z]+/g, " ").replace(/(\d)[.\s](?=\d{3})/g, "$1").split(/[^a-z0-9ñ]+/))].filter((p) => (/^\d+$/.test(p) ? p.length >= 5 : p.length >= 3 && !COMUNES.has(p) && !CON_PRONOMBRE.test(p)));
}

/** ¿La respuesta es sólo un nombre o un documento? Si trae otras palabras, la persona cambió de tema. */
export function pareceNombre(texto: string) {
  if (leerDocumento(texto)) return true;
  const p = normalizar(texto).replace(/^(a|es|para|de) /, "").split(/[^a-z0-9ñ]+/).filter(Boolean);
  return p.length > 0 && p.length <= 6 && p.every((x) => ["de", "del", "la", "las", "los", "y", "dona", "don", "senora", "senor"].includes(x) || (!COMUNES.has(x) && !CON_PRONOMBRE.test(x)));
}

/**
 * Antes de consultar un modelo externo: los nombres y cualquier número largo se cambian por marcas.
 * `nombres` son las palabras de la frase que existen como nombre o apellido en la base; también se tapan las que llevan mayúscula.
 */
export function ocultarPersonas(texto: string, nombres: string[]) {
  const claves = new Map<string, string>();
  const conocidos = new Set(nombres.map(normalizar));
  const marca = (v: string) => {
    for (const [k, x] of claves) if (x === v) return k;
    const k = `[P${claves.size + 1}]`;
    claves.set(k, v);
    return k;
  };
  const oculto = texto
    .replace(/\b(dra|dr|doctora|doctor)\.? \p{Lu}\p{L}+/giu, "la doctora")
    .replace(/\S+@\S+/g, marca)
    .replace(/\d[\d.\s-]{4,}\d/g, (v) => marca(v.trim()))
    .replace(/(?<!\[)\p{L}[\p{L}'’-]*/gu, (v, i: number) => {
      const n = normalizar(v);
      const inicio = !texto.slice(0, i).trim();
      const mayuscula = /^\p{Lu}/u.test(v) && !inicio && !COMUNES.has(n) && v !== v.toLocaleUpperCase("es");
      return conocidos.has(n) || mayuscula ? marca(v) : v;
    });
  return { oculto, claves };
}

export const restaurarPersonas = (texto: string, claves: Map<string, string>) => texto.replace(/\[P\d+\]/g, (k) => claves.get(k) ?? "").replace(/\s+/g, " ").trim();

/** Servicio cuyo nombre comparte más palabras con la frase. Si varios empatan, los devuelve todos para que la persona elija. */
export function serviciosEn<T extends { nombre: string }>(texto: string, servicios: T[]): T[] {
  const claves = (x: string) => new Set(normalizar(x).split(/[^a-z0-9ñ]+/).filter((p) => p.length > 3 && !["para", "como", "desde", "entre", "sobre", "cada"].includes(p)).map((p) => p.slice(0, 5)));
  const dichas = claves(texto);
  const puntos = servicios.map((s) => ({ s, n: [...claves(s.nombre)].filter((p) => dichas.has(p)).length }));
  const mejor = Math.max(0, ...puntos.map((x) => x.n));
  return mejor ? puntos.filter((x) => x.n === mejor).map((x) => x.s) : [];
}
