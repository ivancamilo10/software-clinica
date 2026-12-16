/**
 * ¿Es una ruta interna segura para redirigir? Evita redirecciones abiertas a otros sitios:
 * "//sitio.com" y "/\sitio.com" (el navegador trata "\" como "/") llevarían fuera de la clínica.
 * Sin dependencias del servidor: se prueba en e2e/logica.spec.ts.
 */
export function rutaInternaSegura(destino: string | null | undefined, porDefecto = "/") {
  if (!destino || destino.length > 500) return porDefecto;
  // Sólo "/algo": no "//", no "\" en ningún lugar, sin caracteres de control (\t \n se eliminan en las URL).
  if (!/^\/(?![/\\])/.test(destino) || /[\\\x00-\x1f\x7f]/.test(destino)) return porDefecto;
  try {
    const u = new URL(destino, "http://interno.invalid");
    return u.origin === "http://interno.invalid" ? destino : porDefecto;
  } catch {
    return porDefecto;
  }
}