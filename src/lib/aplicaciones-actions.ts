"use server";

/** Mapa facial: firma, anulación y fecha de retoque. Sólo quien atiende y tiene acceso a la historia. */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { guardarDocumento } from "./almacen";
import { requerir } from "./auth";
import { encolarYEnviar } from "./cola";
import { hoyISO, sumarDias } from "./fechas";
import { accesoHC, auditar } from "./hc";
import { huellaAplicacion } from "./huellas";
import { pdfPasaporte } from "./pasaporte";
import { normalizarCelular } from "./telefono";
import { MAX_PRODUCTOS, MAX_PUNTOS, redondear, tipoDe, TIPOS_APLICACION, ZONAS_FACIALES, type Contenido } from "./mapa-facial";

const { aplicacionesFaciales, aplicacionAnulaciones, profesionales, retoques } = schema;

const coord = z.number().min(-1.5).max(1.5).transform((n) => Math.round(n * 1000) / 1000);
const ContenidoSchema = z
  .object({
    productos: z
      .array(
        z.object({
          tipo: z.enum(TIPOS_APLICACION.map((t) => t.v) as [(typeof TIPOS_APLICACION)[number]["v"]]),
          nombre: z.string().trim().min(2, "escribe el nombre del producto").max(140),
          lote: z.string().trim().min(1, "escribe el lote del producto").max(40),
          venceEn: z.iso.date().optional(),
        }),
      )
      .min(1)
      .max(MAX_PRODUCTOS),
    puntos: z
      .array(z.object({ x: coord, y: coord, z: coord, n: z.tuple([coord, coord, coord]), p: z.number().int().min(0), c: z.number().positive("cada punto necesita una cantidad").transform(redondear), zona: z.enum(ZONAS_FACIALES.map((q) => q.k) as [string]) }))
      .min(1, "marca al menos un punto en el rostro")
      .max(MAX_PUNTOS),
    nota: z.string().trim().max(1500),
  })
  .refine((c) => c.puntos.every((q) => q.p < c.productos.length), "hay un punto sin producto")
  .refine((c) => c.productos.every((_, i) => c.puntos.some((q) => q.p === i)), "hay un producto sin puntos: quítalo o márcalo en el rostro")
  .refine((c) => c.puntos.every((q) => !c.productos[q.p] || q.c <= tipoDe(c.productos[q.p].tipo).max), "revisa las cantidades: hay un punto con un valor demasiado alto");

const fechaRetoque = z.iso.date("revisa la fecha del retoque").optional().or(z.literal("").transform(() => undefined));
const errorFecha = (f: string | undefined) => (f && (f <= hoyISO() || f > sumarDias(hoyISO(), 730)) ? "La fecha del retoque debe ser posterior a hoy y dentro de dos años." : null);

export async function firmarAplicacion(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("consultar");
  const base = z.object({ pacienteId: z.coerce.number().int().positive(), clave: z.uuid(), contenido: z.string().max(60_000), retoque: fechaRetoque }).safeParse(formToObject(fd));
  if (!base.success) return { error: primerError(base.error) };
  const { pacienteId, clave, retoque } = base.data;
  let crudo: unknown;
  try {
    crudo = JSON.parse(base.data.contenido);
  } catch {
    return { error: "No se pudo leer el mapa. Recarga la página e inténtalo de nuevo." };
  }
  const parsed = ContenidoSchema.safeParse(crudo);
  if (!parsed.success) return { error: primerError(parsed.error) };
  const malaFecha = errorFecha(retoque);
  if (malaFecha) return { error: malaFecha };
  if (!(await accesoHC(u, pacienteId)).ok) return { error: "No tienes acceso a la historia clínica de este paciente." };
  const [pro] = await db.select({ nombre: profesionales.nombre, registro: profesionales.registro }).from(profesionales).where(eq(profesionales.id, u.profesionalId!));
  if (!pro?.registro) return { error: "Falta tu registro médico en tu ficha y sin él no se puede firmar. Agrégalo en Profesionales; lo que marcaste sigue aquí." };

  const contenido = JSON.stringify(parsed.data satisfies Contenido);
  const datos = { pacienteId, profesionalId: u.profesionalId!, autorNombre: pro.nombre, autorRegistro: pro.registro, fecha: new Date(), contenido };
  const id = await db.transaction(async (tx) => {
    const [nueva] = await tx
      .insert(aplicacionesFaciales)
      .values({ ...datos, clave, registradaPor: u.id, huella: huellaAplicacion(datos) })
      .onConflictDoNothing()
      .returning({ id: aplicacionesFaciales.id });
    if (nueva && retoque) {
      // La fecha nueva reemplaza las que estaban abiertas: el paciente recibe un solo aviso.
      await tx.update(retoques).set({ estado: "cancelado" }).where(and(eq(retoques.pacienteId, pacienteId), ne(retoques.estado, "cancelado")));
      await tx.insert(retoques).values({ aplicacionId: nueva.id, pacienteId, fecha: retoque });
    }
    return nueva?.id;
  });
  if (id) await auditar(u, "registro_dermato", { pacienteId, detalle: `Aplicación facial n.º ${id} firmada, ${parsed.data.puntos.length} puntos` });
  revalidatePath(`/pacientes/${pacienteId}`, "layout");
  redirect(`/pacientes/${pacienteId}/mapa-facial?firmada=1`);
}

async function propia(fd: FormData) {
  const u = await requerir("consultar");
  const id = z.coerce.number().int().positive().safeParse(fd.get("id"));
  const [ap] = id.success ? await db.select({ id: aplicacionesFaciales.id, pacienteId: aplicacionesFaciales.pacienteId }).from(aplicacionesFaciales).where(eq(aplicacionesFaciales.id, id.data)) : [];
  if (!ap || !(await accesoHC(u, ap.pacienteId)).ok) return null;
  return { u, ap };
}

/** Lo firmado no se corrige: se anula con un motivo, queda a la vista y se registra de nuevo. */
export async function anularAplicacion(_: ActionState, fd: FormData): Promise<ActionState> {
  const c = await propia(fd);
  if (!c) return { error: "Aplicación no encontrada." };
  const motivo = z.string().trim().min(5, "escribe el motivo de la anulación").max(300).safeParse(fd.get("motivo"));
  if (!motivo.success) return { error: primerError(motivo.error) };
  await db.transaction(async (tx) => {
    await tx.insert(aplicacionAnulaciones).values({ aplicacionId: c.ap.id, motivo: motivo.data, autor: c.u.nombre.slice(0, 120), anuladaPor: c.u.id }).onConflictDoNothing();
    await tx.update(retoques).set({ estado: "cancelado" }).where(eq(retoques.aplicacionId, c.ap.id));
  });
  await auditar(c.u, "registro_dermato", { pacienteId: c.ap.pacienteId, detalle: `Aplicación facial n.º ${c.ap.id} anulada` });
  revalidatePath(`/pacientes/${c.ap.pacienteId}`, "layout");
  return { error: null };
}

export async function cambiarRetoque(_: ActionState, fd: FormData): Promise<ActionState> {
  const c = await propia(fd);
  if (!c) return { error: "Aplicación no encontrada." };
  const f = fechaRetoque.safeParse(fd.get("retoque") ?? "");
  if (!f.success) return { error: primerError(f.error) };
  const malaFecha = errorFecha(f.data);
  if (malaFecha) return { error: malaFecha };
  const [anulada] = await db.select({ id: aplicacionAnulaciones.aplicacionId }).from(aplicacionAnulaciones).where(eq(aplicacionAnulaciones.aplicacionId, c.ap.id));
  if (anulada) return { error: "Esta aplicación está anulada." };
  if (f.data)
    await db
      .insert(retoques)
      .values({ aplicacionId: c.ap.id, pacienteId: c.ap.pacienteId, fecha: f.data })
      .onConflictDoUpdate({ target: retoques.aplicacionId, set: { fecha: f.data, estado: "pendiente", avisadoEn: null, simulado: false } });
  else await db.update(retoques).set({ estado: "cancelado" }).where(eq(retoques.aplicacionId, c.ap.id));
  revalidatePath(`/pacientes/${c.ap.pacienteId}`, "layout");
  return { error: null };
}

/** Le manda al paciente su pasaporte estético por WhatsApp, a petición de quien lo atiende. */
export async function enviarPasaporte(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("consultar");
  const id = z.coerce.number().int().positive().safeParse(fd.get("pacienteId"));
  if (!id.success || !(await accesoHC(u, id.data)).ok) return { error: "No tienes acceso a la historia clínica de este paciente." };
  const r = await pdfPasaporte(id.data);
  if (!r) return { error: "Este paciente aún no tiene aplicaciones firmadas." };
  const telefono = normalizarCelular(r.paciente.telefonoWhatsapp ?? r.paciente.telefono);
  if (!telefono || r.paciente.canalRecordatorio !== "whatsapp") return { error: "Este paciente no tiene celular o no autorizó mensajes por WhatsApp. Descárgalo y entrégaselo tú." };
  const documentoId = await guardarDocumento({ tipo: "pasaporte", nombre: "pasaporte-estetico.pdf", mime: "application/pdf", datos: r.pdf, pacienteId: id.data, creadoPor: u.id });
  const envio = await encolarYEnviar(`pasaporte-${documentoId}`, { tipo: "wa_documento", telefono, pacienteId: id.data, documentoId, modulo: "whatsapp", texto: `Hola ${r.paciente.nombres.split(" ")[0]}, te enviamos el documento que te entregó la Dra. Angélica Gnecco. Guárdalo en tu celular.` });
  await auditar(u, "exportar", { pacienteId: id.data, detalle: "Envió el pasaporte estético por WhatsApp" });
  return { error: envio.error };
}
