import type { Config } from "@netlify/functions";

/**
 * Tarea programada de Netlify: cada 15 minutos despacha los recordatorios pendientes.
 * Llama a la ruta interna /api/recordatorios con el secreto CRON_SECRET; la lógica
 * (cola, reintentos, cancelaciones) vive en src/lib/recordatorios.ts.
 * Sólo corre en el despliegue publicado (no en vistas previas).
 */
const recordatorios = async () => {
  const base = Netlify.env.get("URL");
  const secreto = Netlify.env.get("CRON_SECRET");
  if (!base || !secreto) {
    console.error("[recordatorios] Falta URL o CRON_SECRET en las variables del sitio.");
    return;
  }
  const res = await fetch(`${base}/api/recordatorios`, { headers: { Authorization: `Bearer ${secreto}` } });
  // Sólo conteos: nunca datos de pacientes en los registros.
  console.log(`[recordatorios] ${res.status} ${res.ok ? await res.text() : ""}`);
};

export default recordatorios;

export const config: Config = {
  schedule: "*/15 * * * *", // cada 15 minutos (UTC; el intervalo no depende de la zona horaria)
};