/**
 * Supabase ofrece dos entradas por el mismo servidor: la de sesión (5432) admite unas 15 conexiones en total y cada copia
 * del software se queda con las suyas; la de transacción (6543) las presta sólo durante cada consulta. En Vercel hay muchas
 * copias a la vez, así que siempre se usa la segunda, aunque en la variable hayan pegado la primera.
 */
export const cadenaPara = (url: string, enVercel = !!process.env.VERCEL) => (enVercel ? url.replace(/(\.pooler\.supabase\.com):5432(?=[/?]|$)/, "$1:6543") : url);
