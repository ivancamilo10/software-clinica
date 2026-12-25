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
