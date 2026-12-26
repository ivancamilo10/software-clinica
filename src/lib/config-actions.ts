"use server";

/** Parámetros editables, supervisión de calidad, cola de envíos y firma del profesional. */
import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { getUsuarioActual, requerir } from "./auth";
import { analizarConversaciones, generarResumen } from "./calidad";
import { ESQUEMAS, guardarConfig, type ClaveConfig } from "./configuracion";
import { esEnlaceGoogle } from "./despues-cita-reglas";
import { digitoVerificacion } from "./fe-calculo";
import { auditar } from "./hc";
import { normalizarCelular } from "./telefono";
import { reintentarFallidos } from "./cola";

const n = z.coerce.number();
const si = z.literal("on").optional().transform((v) => v === "on");
const celular = z.string().default("").transform((v, ctx) => {
  const n = normalizarCelular(v);
  if (v.trim() && !n) ctx.addIssue({ code: "custom", message: "escribe un celular de 10 dígitos" });
  return n ?? "";
});
const FORMULARIOS = {
  recordatorios: z.object({ horas1: n.optional(), horas2: n.optional(), anamnesisHoras: n.default(0), consentimientoAlAgendar: si, indicacionesAlAtender: si }).transform(({ horas1, horas2, ...d }) => ({ ...d, horasAntes: [...new Set([horas1, horas2].filter((x): x is number => !!x))] })),
  asistente: z.object({ activo: si, nombre: z.string("ponle un nombre"), bienvenida: z.string("escribe el saludo") }),
  presupuesto: z.object({ topeIaUsd: n, topeTotalUsd: n, avisoPct: n, trm: n }),
  calidad: z.object({ primeraRespuestaMin: n, desatencionMin: n, resumenDiario: si, resumenSemanal: si }),
  informeMensual: z.object({ activo: si, correos: z.string().default(""), dia: n }).transform((d) => ({ ...d, correos: [...new Set(d.correos.split(/[\s,;]+/).filter(Boolean).map((x) => x.toLowerCase()))] })),
  automatizaciones: z.object({ inasistencias: si, paquetes: si, presupuestos: si, saldos: si, cumpleanos: si }),
  opinion: z.object({
    activo: si,
    horas: n,
    google: z.string().trim().default("").refine((v) => !v || esEnlaceGoogle(v), "pega el enlace de reseñas que te da Google; empieza por https://g.page, https://search.google.com o https://maps.app.goo.gl"),
  }),
  pantalla: z.object({
    mensajes: z.string().default("").transform((t) => t.split("\n").map((x) => x.trim()).filter(Boolean)),
    vitrina: si,
    llamados: si,
    voz: si,
    whatsapp: celular,
  }),
  soporte: z.object({
    nombre: z.string().trim().default(""),
    whatsapp: celular,
    correo: z.union([z.literal(""), z.email("el correo no está bien escrito")]).default(""),
    horario: z.string().trim().default(""),
  }),
  emisor: z.object({ razonSocial: z.string().default(""), nit: z.string().default(""), direccion: z.string().default(""), municipio: z.string().default("08001"), telefono: z.string().default(""), email: z.string().default(""), responsabilidad: z.string().default(""), reenvioAutomatico: si, sectorSalud: si }).transform((d) => {
    const nit = d.nit.split("-")[0].replace(/\D/g, "");
    return { ...d, nit, dv: nit ? (digitoVerificacion(nit) ?? "") : "" };
  }),
} satisfies Record<ClaveConfig, z.ZodType>;

export async function guardarParametros(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("configuracion");
  const clave = z.enum(Object.keys(ESQUEMAS) as [ClaveConfig, ...ClaveConfig[]]).parse(fd.get("clave"));
  const formulario = FORMULARIOS[clave].safeParse(formToObject(fd));
  if (!formulario.success) return { error: primerError(formulario.error) };
  if (clave === "informeMensual" && !z.array(z.email()).safeParse((formulario.data as { correos: string[] }).correos).success) return { error: "Revisa los correos: alguno no está bien escrito." };
  if (clave === "informeMensual" && (formulario.data as { activo: boolean }).activo && !(formulario.data as { correos: string[] }).correos.length) return { error: "Escribe a qué correo se envía el informe." };
  const valor = ESQUEMAS[clave].safeParse(formulario.data);
  if (!valor.success) return { error: primerError(valor.error) };
  await guardarConfig(clave, valor.data as never, u.id);
  await auditar(u, "configuracion", { detalle: `Cambió los parámetros de ${clave}` });
  revalidatePath("/", "layout");
  return { error: null };
}

/* ───────────── Supervisión ───────────── */

export async function analizarAhora() {
  await requerir("gestionarSupervision");
  await analizarConversaciones(100);
  revalidatePath("/supervision");
}

export async function atenderAlerta(fd: FormData) {
  const u = await requerir("gestionarSupervision");
  await db.update(schema.alertasCalidad).set({ atendidaPor: u.id, atendidaEn: new Date() }).where(and(eq(schema.alertasCalidad.id, Number(fd.get("id"))), isNull(schema.alertasCalidad.atendidaEn)));
  revalidatePath("/supervision");
}

export async function crearResumen(fd: FormData) {
  await requerir("gestionarSupervision");
  await analizarConversaciones(100);
  await generarResumen(fd.get("periodo") === "semanal" ? "semanal" : "diario");
  revalidatePath("/supervision");
}

export async function reintentarCola() {
  await requerir("recordatorios");
  await reintentarFallidos();
  revalidatePath("/recordatorios");
}

/* ───────────── Firma del profesional ───────────── */

const FirmaSchema = z.object({ profesionalId: z.coerce.number().int().positive(), firma: z.string("dibuja o sube la firma").startsWith("data:image/png;base64,", "la firma debe ser una imagen PNG").max(300_000, "la imagen de la firma pesa demasiado") });

/** Cada profesional guarda SU firma; el administrador puede cargar la de cualquiera. Lo ya firmado conserva la anterior. */
export async function guardarFirmaProfesional(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await getUsuarioActual();
  const p = FirmaSchema.safeParse(formToObject(fd));
  if (!p.success) return { error: primerError(p.error) };
  if (u.rol !== "admin" && u.profesionalId !== p.data.profesionalId) return { error: "Sólo puedes cambiar tu propia firma." };
  await db.update(schema.profesionales).set({ firma: p.data.firma }).where(eq(schema.profesionales.id, p.data.profesionalId));
  await auditar(u, "configuracion", { detalle: `Actualizó la firma del profesional #${p.data.profesionalId}` });
  revalidatePath("/cuenta");
  revalidatePath("/profesionales");
  return { error: null };
}
