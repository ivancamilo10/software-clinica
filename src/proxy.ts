import { NextResponse, type NextRequest } from "next/server";

/**
 * Chequeo rápido (optimista): sin cookie de sesión → al login.
 * La verificación real (sesión válida, usuario activo, rol) se hace en el servidor
 * con `requerir()` en cada página y cada Server Action.
 */
export function proxy(request: NextRequest) {
  const tieneCookie = request.cookies.has("clinica_sesion");
  const { pathname, search } = request.nextUrl;

  // Públicas: el login, el portal de reservas de pacientes y el disparador de recordatorios y el webhook de WhatsApp (ambos protegidos con secreto/firma).
  const publica = pathname === "/login" || pathname === "/reservar" || pathname.startsWith("/encuesta/") || pathname.startsWith("/firmar/") || pathname === "/api/salud" || pathname.startsWith("/reservar/") || pathname === "/api/recordatorios" || pathname === "/api/whatsapp" || pathname === "/api/whatsapp/puente" || pathname.startsWith("/puente/"); // el instalador del servidor de WhatsApp: no lleva claves
  if (!tieneCookie && !publica) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("siguiente", pathname + search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|webp|ico|webmanifest)$).*)"],
};

