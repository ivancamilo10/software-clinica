/** Resumen del día en frases. Sin nombres: también se puede escuchar en voz alta con gente cerca. */
export type Dia = { citas: number; porAtender: number; primera: string | null; ultima: string | null; nuevos: number };
export type Pendiente = { clave: string; n: number; uno: string; varios: string; href: string; urgente?: boolean };

export function fraseDelDia(d: Dia) {
  if (!d.citas) return "Hoy no tienes citas.";
  if (!d.porAtender) return d.citas === 1 ? "Ya pasó la cita de hoy." : `Ya pasaron las ${d.citas} citas de hoy.`;
  const base = d.citas === 1 ? `Hoy tienes una cita, a las ${d.primera}.` : `Hoy tienes ${d.citas} citas, de ${d.primera} a ${d.ultima}.`;
  return d.nuevos ? `${base} ${d.nuevos === 1 ? "Una persona viene" : `${d.nuevos} personas vienen`} por primera vez.` : base;
}

export const frasePendiente = (p: Pendiente) => (p.n === 1 ? p.uno : p.varios.replace("#", String(p.n)));

/** Lo que se lee en voz alta. */
export const enVoz = (d: Dia, pendientes: Pendiente[]) => [fraseDelDia(d), ...pendientes.map((p) => `${frasePendiente(p)}.`), ...(pendientes.length ? [] : ["No hay nada más pendiente."])].join(" ");

/** «14:30» se dice «2 y media de la tarde». */
const horaHablada = (h: number, m: number) => {
  const parte = h < 12 ? "de la mañana" : h === 12 ? "del día" : h < 19 ? "de la tarde" : "de la noche";
  return `${h % 12 || 12}${m === 30 ? " y media" : m === 15 ? " y cuarto" : m ? ` y ${m}` : ""} ${parte}`;
};
export const paraOir = (texto: string) => texto.replace(/\b(a las )?([01]?\d|2[0-3]):([0-5]\d)\b/g, (_, antes: string | undefined, h: string, m: string) => `${antes ? (Number(h) % 12 === 1 ? "a la " : antes) : ""}${horaHablada(Number(h), Number(m))}`);

/** «Buenos días, doctora Angélica.» A quien no tiene título en su usuario se le saluda sin nombre. */
export function saludoHablado(nombre: string, hora: number) {
  const r = /^(dra?)\.?\s+(\S+)/i.exec(nombre.trim());
  return `¡${hora < 12 ? "Buenos días" : hora < 19 ? "Buenas tardes" : "Buenas noches"}${r ? `, ${r[1].toLowerCase() === "dra" ? "doctora" : "doctor"} ${r[2]}` : ""}!`;
}

/** El resumen por partes, cada una con el ánimo con que se dice: alegre al saludar y al despedirse, cálido en lo que hay que atender. */
export function resumenHablado(nombre: string, hora: number, d: Dia, pendientes: Pendiente[]) {
  return [
    { animo: "excited", texto: saludoHablado(nombre, hora) },
    { animo: "happy", texto: paraOir(fraseDelDia(d)) },
    { animo: "warmly", texto: pendientes.length ? pendientes.map((p) => `${frasePendiente(p)}.`).join(" ") : "¡Y no hay nada más pendiente!" },
    { animo: "excited", texto: hora < 12 ? "¡Que tengas un día maravilloso!" : hora < 19 ? "¡Que tengas una linda tarde!" : "¡Que descanses!" },
  ];
}
