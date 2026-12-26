/**
 * Entiende pedidos escritos de afán: «ajendale una sita a laura pal biernes». Sólo toca palabras de uso del software;
 * los nombres que existen en la base y las palabras que no conoce quedan como las escribieron.
 * Sin dependencias del servidor: se prueba en e2e/ayudante-logica.spec.ts.
 */
import { normalizar } from "./asistente-nlu";

const ATAJOS: Record<string, string> = {
  boy: "voy", q: "que", k: "que", ke: "que", qe: "que", xq: "por que", pq: "por que", xk: "por que", x: "por", pa: "para", pal: "para el", pala: "para la", oy: "hoy", ay: "hay", ai: "hay", ora: "hora", oras: "horas", aser: "hacer", acer: "hacer", hacerca: "acerca",
  sige: "sigue", sigen: "siguen", sigio: "siguio", mna: "manana", mnn: "manana", mñn: "manana", mñna: "manana", alas: "a las", ala: "a la", cel: "celular", tel: "telefono", wsp: "whatsapp", wasap: "whatsapp", guasap: "whatsapp", wpp: "whatsapp", msj: "mensaje", msg: "mensaje", porfa: "", porfis: "", plis: "", pls: "", grax: "gracias", d: "de", tb: "tambien", tmb: "tambien", cnto: "cuanto", cto: "cuanto", kn: "quien", pte: "paciente", pcte: "paciente", ctas: "citas", cta: "cita",
};

/** Lo que el equipo escribe para pedir algo. */
const VOCABULARIO = `agenda agendar agendale agendame cita citas turno turnos hora horas libre libres hueco huecos espacio espacios disponible disponibles cupo cupos hoy ayer manana pasado proxima proximo semana mes tarde noche
  lunes martes miercoles jueves viernes sabado domingo enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre
  quien quienes cuanto cuanta cuantos cuantas cuando donde como cual cuales porque hay esta estan tiene tienen viene vienen vino vinieron falta faltan falto faltaron llego llegaron llegar debe deben deuda deudas deudores saldo pendiente pendientes
  confirma confirmar confirmado cancela cancelar cancelaron cancelada canceladas mueve mover muevele cambia cambiar cambiale reprograma reprogramar reagenda reagendar pasala muevela cancelala confirmala aplaza anula
  busca buscar buscame ficha telefono celular datos paciente pacientes historia historial abre abrir muestrame llevame inventario producto productos acabando comprar vence vencen lote stock
  facturamos facturado factura facturas ingresos ingreso gasto gastos ganancia ganancias vendimos ventas dinero plata genero generado entro cobramos cobrar cobrale recaudo utilidad negocio reporte informe resumen
  tarea tareas recuerdame recordar recordarle recuerdale anota anotar crea crear registra registrar escribe escribele escribirle manda mandale mandar mensaje mensajes envia enviale whatsapp dile redacta cumpleanos cumple
  recuperar dejaron venir vuelto volvieron foto fotos tomar tomarle espera sala atender atendimos atendidos nuevo nuevos nueva nuevas servicio servicios precio precios cuesta cuestan vale tratamiento tratamientos procedimiento sesion sesiones paquete paquetes queda quedan
  presupuesto presupuestos respuesta consentimiento consentimientos firmar firmado firma seguimiento seguimientos alerta aviso bloquea bloquear vacaciones cierra consulta consultas estadisticas siguiente sigue preparar preparame visita visitas ultima ultimo gracias ayuda puedes hacer necesito quiero dame dale ponle poner llamar llamarla llamarlo
  transferencia tarjeta efectivo arriendo guantes compre pague registro cedula documento lista marcar marca hecha lista liberaron libero liberadas ofrecer llenar valoracion control dermatologia todavia
  saber debo suele suelen quiere puede antes sobre hicimos hicieron veces atiendo inscribe avisa avisale pregunto preguntar escribo ofrezco vacaciones ponme voy urgencia urgente emergencia atiendo enciende apaga activa desactiva automatizaciones retraso retrasada atrasada demora demorada tarde minutos media avisales agendas caja cuenta cuentas pago pagos doctora clinica trabajar`.split(/\s+/);

/** Palabras bien escritas que se parecen a las de arriba: no se tocan. */
const CORRECTAS = new Set(
  `hasta casa gasa gasas mano pide pido carta parte marta maria mario cara caro cada sabe nada bien todo toda todos todas hace hacen puede pueden algo alguien esto eso ese esa este estos estas ellos ellas ella nosotros vamos somos tengo tenia tenido viaje venta renta lleva llevo llama llame grande pequeno mejor peor mucho mucha muchos muchas poco poca pocos pocas
  antes despues luego entonces tambien solo sola menos mas mientras durante sobre contra segun aunque pues dijo dice decir digo hablar hablo habla pregunta preguntar pregunto deja dejar dejo dejo trae traer traiga llevar llevara examen examenes receta crema cremas piel laser botox caja cajas pago pagos pagar pagado pagan cobro costo costos cuenta cuentas cuento conto canta corta corte corto cama camas cita
  mayor menor mayoria marca marcas tarda tardes noches meses semanas dias anos hija hijo hermana hermano mama papa esposo esposa amiga amigo doctora doctor senora senor clinica consultorio sede local puerta piso calle barrio correo clave usuario gente persona personas nombre nombres apellido sale salen salio salir sala entra entrar entran nuevo libre libro libros firme firman queda quede quedo suele suelen ofrezco luz agua internet aseo nomina
  tomo toma tome tomo prima iva dian vera vera mora flores leon luna rosa paz angel cruz sol abril ana juan luis jose carlos laura carmen elena irene berta violeta rubiela mateo gato azul verde rojo roja blanco negra
  recuerdales recordarles recuerdala recuerdalo escribeles escribirles mandales mandarles enviales diles decirles avisa avisar avisale avisales llamarlos llamarlas confirmales cobrales ofrecele ofrecerles buscala buscalo cambiala cambialo cambiales muevelo muevelas pasalo pasalas agendala agendalo agendales
  siguen esten ofrece libera muevan venga vengan viniera confirme cancele cancelo canceló cambio cambie cambios agende agendo registre escribir escriba mando mande envio envie recuerde recuerda recordatorio recordatorios vendio vendido venden vender genera generan gana gano ganar ganan gaste gastamos gastar pagamos compramos compro compra compras acaba acaban acabo vencidos vencidas bloquee cierre cerrar atiendo atiende atienden atendere atendio trabajo trabaja llegada llegado lleno llena firmo firmaron marcala marcalo hecho hechas listo listos ultimas ultimos primera primero pedido pedidos hombre mujer`.split(/\s+/),
);

/** Cómo suena, sin las letras que en español se confunden. */
export const sonido = (p: string) =>
  p
    .replace(/ch/g, "0") // no es una hache muda
    .replace(/h/g, "")
    .replace(/qu(?=[ei])/g, "k")
    .replace(/cu(?=[aeio])|qu|ku(?=[aeio])/g, "ku")
    .replace(/c(?=[ei])|z|x/g, "s")
    .replace(/c|q/g, "k")
    .replace(/gu(?=[ei])/g, "6")
    .replace(/g(?=[ei])/g, "j")
    .replace(/v|w/g, "b")
    .replace(/ll/g, "y")
    .replace(/i$/g, "y")
    .replace(/n(?=[pb])/g, "m")
    .replace(/(.)\1+/g, "$1");

/** Letras de más, de menos, cambiadas o en otro orden. */
export function distancia(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

/** La palabra conocida que quiso escribir, o null. Con menos de cinco letras tiene que sonar igual. */
export function parecida(p: string, conocidas: Iterable<string>): string | null {
  const s = sonido(p);
  let mejor: { w: string; n: number } | null = null;
  for (const w of conocidas) {
    if (w.length < 3) continue;
    const igual = sonido(w) === s;
    if (!igual && (p.length < 5 || w.length < 5)) continue;
    // «quiere» y «quiero», «vencer» y «vence»: otra forma de la palabra, no una falta.
    if (!igual && p.slice(0, -1) === w.slice(0, p.length - 1) && Math.abs(p.length - w.length) <= 1) continue;
    if (!igual && w.slice(0, -1) === p.slice(0, w.length - 1) && w.length < p.length) continue;
    const letras = distancia(p, w);
    if (!igual && letras > (p.length >= 9 ? 2 : 1) && distancia(s, sonido(w)) > (p.length >= 7 ? 1 : 0)) continue;
    const n = (igual ? 0 : 10) + letras + (w[0] === p[0] ? 0 : 0.5);
    if (!mejor || n < mejor.n) mejor = { w, n };
  }
  return mejor?.w ?? null;
}

const esConocida = new Set(VOCABULARIO);

/** Palabras que ni el software ni el español corriente reconocen: conviene mirar si son nombres antes de corregirlas. */
export const dudosas = (texto: string, servicios: string[] = []) => {
  const deServicios = new Set(servicios.flatMap((s) => normalizar(s).split(/[^a-z0-9ñ]+/)));
  return [...new Set(normalizar(texto).split(/[^a-z0-9ñ]+/))].filter((p) => p.length >= 3 && !/\d/.test(p) && !ATAJOS[p] && !esConocida.has(p) && !CORRECTAS.has(p) && !deServicios.has(p));
};

/**
 * Corrige las palabras del pedido y deja el resto igual, con sus tildes y mayúsculas.
 * `nombres`: palabras que existen como nombre de un paciente. `servicios`: también se aprenden sus palabras. `extra`: vocabulario propio de quien escribe.
 */
export function corregir(texto: string, nombres: string[] = [], servicios: string[] = [], extra: readonly string[] = []): string {
  const dudas = new Set(dudosas(texto, servicios).filter((p) => !extra.includes(p)));
  const protegidas = new Set(nombres);
  const conocidas = new Set([...VOCABULARIO, ...extra, ...servicios.flatMap((s) => normalizar(s).split(/[^a-z0-9ñ]+/)).filter((p) => p.length > 4)]);
  return texto
    .replace(/[\p{L}\p{M}]+/gu, (v, i: number) => {
      const p = normalizar(v);
      if (protegidas.has(p) || /[@.]/.test(texto[i - 1] ?? "") || /@/.test(texto[i + v.length] ?? "")) return v;
      if (Object.hasOwn(ATAJOS, p)) return ATAJOS[p];
      if (!dudas.has(p)) return v;
      // Con mayúscula en medio de la frase es un nombre, salvo que todo vaya en mayúsculas.
      if (/^\p{Lu}/u.test(v) && v !== v.toLocaleUpperCase("es") && texto.slice(0, i).trim() && !/[.!?¿¡]\s*$/.test(texto.slice(0, i))) return v;
      return parecida(p, conocidas) ?? v;
    })
    .replace(/ {2,}/g, " ")
    .trim();
}

/** «gomes» → «gómez»: el nombre de la base que suena igual. Si no hay ninguno, `flojo` acepta una letra distinta. */
export function nombreParecido(p: string, deLaBase: string[], flojo: boolean): string | null {
  const s = sonido(p);
  const iguales = deLaBase.filter((w) => w.length >= 3 && sonido(w) === s);
  if (iguales.length) return iguales[0];
  if (!flojo || p.length < 5) return null;
  const cerca = deLaBase.filter((w) => w.length >= 5 && w[0] === p[0] && distancia(p, w) === 1);
  return cerca.length === 1 ? cerca[0] : null;
}
