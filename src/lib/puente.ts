import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { ErrorServicio, modo, proveedorWhatsapp } from "./modos";

/**
 * Conexión de WhatsApp por código QR. Un servidor propio con WAHA (carpeta puente/) mantiene la sesión, como WhatsApp Web,
 * y la aplicación habla con él por HTTPS. No es la API oficial de Meta: WhatsApp puede bloquear el número.
 */
const SESION = "default";
const clave = () => process.env.WHATSAPP_PUENTE_CLAVE ?? "";

function direccion(ruta: string) {
  let u: URL;
  try {
    u = new URL(process.env.WHATSAPP_PUENTE_URL ?? "");
  } catch {
    throw new ErrorServicio("WHATSAPP_PUENTE_URL no es una dirección válida. Debe ser como https://puente.tudominio.com");
  }
  // Por aquí pasan conversaciones de pacientes: sin cifrar sólo se admite dentro de la misma máquina o red de Docker.
  if (u.protocol !== "https:" && !(u.protocol === "http:" && !u.hostname.includes("."))) throw new ErrorServicio("WHATSAPP_PUENTE_URL debe empezar por https://");
  return `${u.origin}${ruta}`;
}

async function pedir(ruta: string, o: { metodo?: "GET" | "POST" | "PUT"; cuerpo?: object; espera?: number; acepta?: string } = {}) {
  let r: Response;
  try {
    r = await fetch(direccion(ruta), {
      method: o.metodo ?? "GET",
      headers: { "X-Api-Key": clave(), Accept: o.acepta ?? "application/json", ...(o.cuerpo && { "Content-Type": "application/json" }) },
      body: o.cuerpo && JSON.stringify(o.cuerpo),
      signal: AbortSignal.timeout(o.espera ?? 20_000),
      redirect: "error",
    });
  } catch (e) {
    if (e instanceof ErrorServicio) throw e;
    throw new ErrorServicio("El servidor de WhatsApp no responde. Revisa que esté encendido.", true);
  }
  if (r.status === 401 || r.status === 403) throw new ErrorServicio("El servidor de WhatsApp rechazó la clave: WHATSAPP_PUENTE_CLAVE debe ser igual en los dos lados.");
  return r;
}

/* ───────────── Sesión ───────────── */

export type EstadoPuente =
  | { estado: "conectado"; numero: string; nombre: string; restringido: boolean }
  | { estado: "escanear"; qr: string | null }
  | { estado: "sin_sesion" | "iniciando" | "fallo" | "llave" }
  | { estado: "error"; motivo: string };

type Sesion = { status: string; me?: { id?: string; pushName?: string; reachoutTimelock?: { isActive?: boolean } | null } | null };

export async function estadoPuente({ conQr = false, espera = 8_000 } = {}): Promise<EstadoPuente> {
  try {
    const r = await pedir(`/api/sessions/${SESION}`, { espera });
    if (r.status === 404) return { estado: "sin_sesion" };
    if (!r.ok) return { estado: "error", motivo: `El servidor de WhatsApp respondió con un error (${r.status}).` };
    const s = (await r.json()) as Sesion;
    switch (s.status) {
      case "WORKING":
        return { estado: "conectado", numero: (s.me?.id ?? "").split("@")[0].split(":")[0], nombre: s.me?.pushName ?? "", restringido: s.me?.reachoutTimelock?.isActive === true };
      case "SCAN_QR_CODE": {
        if (!conQr) return { estado: "escanear", qr: null };
        const q = await pedir(`/api/${SESION}/auth/qr`, { acepta: "image/png", espera });
        return { estado: "escanear", qr: q.ok && q.headers.get("content-type")?.startsWith("image/png") ? `data:image/png;base64,${Buffer.from(await q.arrayBuffer()).toString("base64")}` : null };
      }
      case "STARTING":
        return { estado: "iniciando" };
      case "PASSKEY_REQUIRED":
      case "PASSKEY_CONFIRMATION_REQUIRED":
        return { estado: "llave" };
      case "STOPPED":
        return { estado: "sin_sesion" };
      default:
        return { estado: "fallo" };
    }
  } catch (e) {
    return { estado: "error", motivo: e instanceof ErrorServicio ? e.message : "No se pudo consultar el servidor de WhatsApp." };
  }
}

/** Con el puente caído o el celular desvinculado no se gastan intentos: los envíos esperan a que vuelva. */
export async function whatsappListo() {
  if (proveedorWhatsapp() !== "qr" || modo("whatsapp") !== "real") return true;
  return (await estadoPuente()).estado === "conectado";
}

/** Crea o corrige la sesión (dirección de avisos y firma) y la arranca: después aparece el código QR. */
export async function iniciarSesion() {
  const app = process.env.WHATSAPP_PUENTE_AVISOS || process.env.APP_URL; // WHATSAPP_PUENTE_AVISOS: dirección interna, si los dos corren en el mismo Docker
  if (!app) throw new ErrorServicio("Falta APP_URL: es la dirección donde el servidor de WhatsApp entrega los mensajes.");
  const config = {
    webhooks: [{ url: `${app.replace(/\/+$/, "")}/api/whatsapp/puente`, events: ["message.any", "message.ack"], hmac: { key: secretoAvisos() }, retries: { policy: "exponential", delaySeconds: 2, attempts: 8 } }],
    ignore: { status: true, groups: true, channels: true, broadcast: true }, // sólo conversaciones con pacientes
    client: { deviceName: "Agenda de la consulta", browserName: "Chrome" },
  };
  const existe = (await pedir(`/api/sessions/${SESION}`)).ok;
  const r = existe ? await pedir(`/api/sessions/${SESION}`, { metodo: "PUT", cuerpo: { config }, espera: 45_000 }) : await pedir("/api/sessions", { metodo: "POST", cuerpo: { name: SESION, start: true, config }, espera: 45_000 });
  if (!r.ok) throw new ErrorServicio(`El servidor de WhatsApp no pudo crear la conexión (${r.status}).`, true);
  if (existe) {
    const s = await pedir(`/api/sessions/${SESION}/restart`, { metodo: "POST", espera: 45_000 });
    if (!s.ok) throw new ErrorServicio(`El servidor de WhatsApp no pudo reiniciar la conexión (${s.status}).`, true);
  }
}

export async function cerrarSesion() {
  const r = await pedir(`/api/sessions/${SESION}/logout`, { metodo: "POST", espera: 45_000 });
  if (!r.ok) throw new ErrorServicio(`No se pudo desvincular el celular (${r.status}).`, true);
}

/* ───────────── Mensajes ───────────── */

/** "true_573001112233@c.us_3EB0…" → la clave del mensaje, igual en el envío, el aviso de entrega y el reintento. */
export const claveMensaje = (id: string) => (id.split("_")[2] ?? id).slice(0, 100);
const chatDe = (telefono: string) => (telefono.includes("@") ? telefono : `${telefono}@c.us`);

export async function enviarPorPuente(o: { telefono: string; texto: string; documento?: { nombre: string; mime: string; datos: Uint8Array } | null; iniciado: boolean }) {
  let chatId = chatDe(o.telefono);
  if (o.iniciado && !o.telefono.includes("@")) {
    const c = await pedir(`/api/contacts/check-exists?${new URLSearchParams({ phone: o.telefono, session: SESION })}`);
    if (c.ok) {
      const j = (await c.json()) as { numberExists?: boolean; chatId?: string };
      if (j.numberExists === false) throw new ErrorServicio("Ese número no tiene WhatsApp.");
      chatId = j.chatId ?? chatId;
    }
  }
  const r = o.documento
    ? await pedir("/api/sendFile", { metodo: "POST", espera: 45_000, cuerpo: { session: SESION, chatId, caption: o.texto, file: { mimetype: o.documento.mime, filename: o.documento.nombre, data: Buffer.from(o.documento.datos).toString("base64") } } })
    : await pedir("/api/sendText", { metodo: "POST", cuerpo: { session: SESION, chatId, text: o.texto, linkPreview: false } });
  if (r.status === 404 || r.status === 422) throw new ErrorServicio("WhatsApp está desconectado. El administrador lo vuelve a vincular en Chat → Conexión.", true);
  if (!r.ok) throw new ErrorServicio(`WhatsApp no aceptó el mensaje (${r.status}).`, true);
  const j = (await r.json().catch(() => ({}))) as { id?: string | { _serialized?: string } };
  const id = typeof j.id === "string" ? j.id : j.id?._serialized;
  return id ? claveMensaje(id) : null;
}

/** WhatsApp a veces identifica a la persona con un código interno (LID) en vez del celular: se le pregunta al puente. */
export async function telefonoDe(chat: string, alterno?: string) {
  if (alterno && /@(c\.us|s\.whatsapp\.net)$/.test(alterno)) return alterno.split("@")[0].split(":")[0];
  if (!chat.endsWith("@lid")) return chat.split("@")[0].split(":")[0];
  try {
    const r = await pedir(`/api/${SESION}/lids/${encodeURIComponent(chat)}`);
    const pn = r.ok ? ((await r.json()) as { pn?: string | null }).pn : null;
    if (pn) return pn.split("@")[0].split(":")[0];
  } catch {
    /* sin el celular se le puede contestar igual, usando el código */
  }
  return chat.slice(0, 20);
}

/** Descarga lo que mandó el paciente. Sólo rutas de archivos del propio puente, nunca una dirección que venga en el aviso. */
export async function descargarDelPuente(ruta: string, maximo: number) {
  if (!/^\/api\/files\/[\w@.%/-]+$/.test(ruta) || ruta.includes("..")) throw new ErrorServicio("Dirección de archivo inesperada.");
  const r = await pedir(ruta, { acepta: "*/*" });
  if (!r.ok) throw new ErrorServicio("WhatsApp no entregó el archivo.");
  if (Number(r.headers.get("content-length") ?? 0) > maximo) throw new ErrorServicio("El archivo pesa más de 4 MB.");
  return { datos: new Uint8Array(await r.arrayBuffer()), mime: (r.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase() };
}

/** Los avisos seguidos parecen correo masivo: entre uno y otro se espera de 2 a 5 segundos. */
export async function pausaEntreEnvios() {
  if (proveedorWhatsapp() === "qr" && modo("whatsapp") === "real") await new Promise((f) => setTimeout(f, 2_000 + Math.random() * 3_000));
}

/* ───────────── Avisos firmados ───────────── */

const secretoAvisos = () => createHmac("sha256", clave()).update("avisos-de-whatsapp").digest("hex");

export function firmaValida(cuerpo: string, firma: string) {
  if (!clave()) return false;
  const esperada = Buffer.from(createHmac("sha512", secretoAvisos()).update(cuerpo).digest("hex"));
  const recibida = Buffer.from(firma);
  return recibida.length === esperada.length && timingSafeEqual(recibida, esperada);
}
