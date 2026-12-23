/** Celular colombiano a formato internacional sin "+": "304 121 4639" → "573041214639". Sin dependencias del servidor. */
export function normalizarCelular(tel: string | null | undefined) {
  const d = (tel ?? "").replace(/\D/g, "");
  if (d.length === 10 && d.startsWith("3")) return `57${d}`;
  if (d.length === 12 && d.startsWith("573")) return d;
  return null;
}
