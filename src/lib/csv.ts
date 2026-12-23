/** CSV para Excel en español: separador ";", BOM UTF-8 y sin fórmulas inyectadas desde los datos. */
const celda = (v: unknown) => {
  const s = v == null ? "" : String(v);
  const seguro = /^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s) ? `'${s}` : s;
  return /[";\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
};
export const csv = (filas: unknown[][]) => `\uFEFF${filas.map((f) => f.map(celda).join(";")).join("\r\n")}\r\n`;

export const descarga = (cuerpo: BodyInit, nombre: string, mime: string) => new Response(cuerpo, { headers: { "Content-Type": mime, "Content-Disposition": `attachment; filename="${nombre}"`, "Cache-Control": "no-store" } });
