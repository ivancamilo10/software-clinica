/**
 * Celular a formato internacional sin "+": "304 121 4639" → "573041214639". Los de otro país se reconocen por su
 * indicativo: con "+" o "00", o escritos completos (11 dígitos o más). Sin dependencias del servidor.
 */
export function normalizarCelular(tel: string | null | undefined) {
  const t = (tel ?? "").trim();
  const conIndicativo = /^\(?(\+|00)/.test(t);
  const d = t.replace(/\D/g, "").replace(conIndicativo ? /^00/ : /^$/, "");
  if (conIndicativo && !d.startsWith("57")) return /^[1-9]\d{7,14}$/.test(d) ? d : null;
  if (d.length === 10 && d.startsWith("3")) return `57${d}`;
  if (d.length === 12 && d.startsWith("573")) return d;
  return !d.startsWith("57") && /^[1-9]\d{10,14}$/.test(d) ? d : null;
}

/** Para probar con un WhatsApp personal: con WHATSAPP_SOLO_NUMEROS (separados por coma) los demás chats ni se guardan ni se contestan. */
export function admitido(telefono: string, solo = process.env.WHATSAPP_SOLO_NUMEROS) {
  return !solo?.trim() || solo.split(",").some((n) => normalizarCelular(n) === telefono);
}

/** Cómo se muestra en el chat. WhatsApp a veces oculta el celular y sólo entrega un código interno ("…@lid"). */
export const numeroVisible = (telefono: string) => (telefono.includes("@") ? "Número oculto por WhatsApp" : `+${telefono}`);
