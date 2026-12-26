"use server";

/** Factura electrónica DIAN: crear, corregir, emitir, reenviar y administrar los rangos de numeración. */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { borradorDesdeTurno, borradorDesdeVenta, cambiarFactura, completarArchivos, crearFacturaElectronica, emitirFactura, impideSalud, reenviarFactura } from "./fe";
import { digitoVerificacion, type LineaFactura } from "./fe-calculo";
import { rangosFactus } from "./factus";
import { auditar } from "./hc";
import { ErrorServicio } from "./modos";
import { puedeOperarEnSede, requerirSede } from "./sede";

const { facturasElectronicas: fe, feRangos } = schema;

const ClienteSchema = z
  .object({
    clienteTipoDoc: z.enum(["CC", "TI", "CE", "PA", "RC", "PT", "PE", "NIT"]),
    clienteDocumento: z.string("escribe el documento del cliente").trim().regex(/^[A-Za-z0-9]{4,30}$/, "documento sin puntos ni guiones"),
    clienteNombre: z.string("escribe el nombre o razón social").trim().min(3, "escribe el nombre o razón social").max(200),
    clienteEmail: z.email("correo inválido").max(120).optional(),
    clienteTelefono: z.string().max(30).optional(),
    clienteDireccion: z.string().max(200).optional(),
    clienteMunicipio: z.string().regex(/^\d{5}$/, "código DANE de 5 dígitos").optional(),
    metodoPago: z.enum(["efectivo", "tarjeta", "transferencia"]),
    venceEn: z.iso.date().optional(),
    observacion: z.string().max(250).optional(),
  })
  .transform((d) => ({ ...d, clienteDv: d.clienteTipoDoc === "NIT" ? digitoVerificacion(d.clienteDocumento) : null }));

const LineaSchema = z.object({
  codigo: z.string().trim().min(1, "código").max(40),
  descripcion: z.string().trim().min(2, "describe cada línea").max(200),
  cantidad: z.coerce.number().int().min(1).max(10_000),
  precioUnitario: z.coerce.number().positive("cada línea necesita un precio").max(500_000_000),
  descuentoPct: z.coerce.number().min(0).max(100).default(0),
  iva: z.enum(["excluido", "0", "5", "19"]),
});

const facturaPermitida = async (id: number) => {
  const [f] = await db.select().from(fe).where(eq(fe.id, id));
  return f && (await puedeOperarEnSede(f.sedeId)) ? f : null;
};

/** Lo que se cobra, tal como llega del formulario. */
function leerLineas(fd: FormData): { error: string } | { error: null; lineas: LineaFactura[] } {
  const cols = ["codigo", "descripcion", "cantidad", "precioUnitario", "descuentoPct", "iva"] as const;
  const lineas: LineaFactura[] = [];
  for (let i = 0; i < fd.getAll("descripcion").length; i++) {
    const l = LineaSchema.safeParse(Object.fromEntries(cols.map((k) => [k, fd.getAll(k)[i] || undefined])));
    if (!l.success) return { error: `Línea ${i + 1}: ${primerError(l.error) ?? "revisa los datos"}` };
    const { iva, ...resto } = l.data;
    lineas.push({ ...resto, ivaPct: iva === "excluido" ? 0 : Number(iva), excluido: iva === "excluido" });
  }
  return { error: null, lineas };
}

export async function crearFactura(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("emitirFactura");
  const sede = await requerirSede();
  const c = ClienteSchema.safeParse(formToObject(fd));
  if (!c.success) return { error: primerError(c.error) };
  const l = leerLineas(fd);
  if (l.error !== null) return { error: l.error };
  const lineas = l.lineas;
  const origen = z.object({ turnoId: z.coerce.number().int().positive().optional(), ventaId: z.coerce.number().int().positive().optional(), pacienteId: z.coerce.number().int().positive().optional() }).parse(formToObject(fd));
  let sedeId = sede.id;
  let pacienteId = origen.pacienteId ?? null;
  const base = origen.turnoId ? await borradorDesdeTurno(origen.turnoId) : origen.ventaId ? await borradorDesdeVenta(origen.ventaId) : null;
  if ((origen.turnoId || origen.ventaId) && !base) return { error: "La cita o venta ya no está disponible." };
  if (base) {
    if (!(await puedeOperarEnSede(base.sedeId))) return { error: "Esa cita o venta es de otra sede." };
    sedeId = base.sedeId;
    pacienteId = base.paciente?.id ?? null;
  }
  const d = c.data;
  const salud = fd.get("salud") === "on";
  if (salud) {
    const motivo = origen.turnoId ? await impideSalud(origen.turnoId, lineas) : "La factura de salud se hace desde una cita atendida.";
    if (motivo) return { error: motivo };
  }
  let id: number;
  try {
    id = await crearFacturaElectronica({
      sedeId,
      pacienteId,
      turnoId: origen.turnoId,
      ventaId: origen.ventaId,
      cliente: { tipoDoc: d.clienteTipoDoc, documento: d.clienteDocumento, dv: d.clienteDv, nombre: d.clienteNombre, email: d.clienteEmail, telefono: d.clienteTelefono, direccion: d.clienteDireccion, municipio: d.clienteMunicipio },
      metodoPago: d.metodoPago,
      venceEn: d.venceEn,
      observacion: d.observacion,
      salud,
      lineas,
      creadoPor: u.id,
    });
  } catch (e) {
    if (e instanceof ErrorServicio) return { error: e.message };
    throw e;
  }
  await auditar(u, "factura_electronica", { pacienteId: pacienteId ?? undefined, detalle: `Creó la factura #${id}` });
  revalidatePath("/factura-electronica");
  redirect(`/factura-electronica/${id}`);
}

/** Edita un borrador o una rechazada: cliente y lo que se cobra. */
export async function editarFactura(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("emitirFactura");
  const f = await facturaPermitida(Number(fd.get("id")));
  if (!f) return { error: "Factura no encontrada." };
  const c = ClienteSchema.safeParse(formToObject(fd));
  if (!c.success) return { error: primerError(c.error) };
  const l = leerLineas(fd);
  if (l.error !== null) return { error: l.error };
  if (f.salud) {
    const motivo = await impideSalud(f.turnoId ?? 0, l.lineas);
    if (motivo) return { error: motivo };
  }
  try {
    await cambiarFactura(f.id, c.data, l.lineas, u.id);
  } catch (e) {
    if (e instanceof ErrorServicio) return { error: e.message };
    throw e;
  }
  await auditar(u, "factura_electronica", { pacienteId: f.pacienteId ?? undefined, detalle: `Editó la factura #${f.id}` });
  revalidatePath("/factura-electronica", "layout");
  return { error: null };
}

export async function emitir(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("emitirFactura");
  const f = await facturaPermitida(Number(fd.get("id")));
  if (!f) return { error: "Factura no encontrada." };
  let error: string | null = null;
  try {
    await emitirFactura(f.id, u.id);
  } catch (e) {
    if (!(e instanceof ErrorServicio)) throw e;
    error = e.message;
  }
  await auditar(u, "factura_electronica", { pacienteId: f.pacienteId ?? undefined, detalle: `Emitió la factura #${f.id}${error ? `: ${error}` : ""}` });
  revalidatePath("/factura-electronica", "layout");
  return { error };
}

export async function reenviar(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("emitirFactura");
  const f = await facturaPermitida(Number(fd.get("id")));
  if (!f) return { error: "Factura no encontrada." };
  const r = await reenviarFactura(f.id, u.id);
  revalidatePath(`/factura-electronica/${f.id}`);
  return r;
}

export async function actualizarArchivos(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("emitirFactura");
  const f = await facturaPermitida(Number(fd.get("id")));
  if (!f) return { error: "Factura no encontrada." };
  try {
    await completarArchivos(f.id, u.id);
  } catch (e) {
    if (e instanceof ErrorServicio) return { error: e.message };
    throw e;
  }
  revalidatePath(`/factura-electronica/${f.id}`);
  return { error: null };
}

/** Elimina un borrador o una rechazada: sale de la lista y libera la cita o venta. Queda en «Anulada» con su rastro. */
export async function eliminarFactura(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("emitirFactura");
  const f = await facturaPermitida(Number(fd.get("id")));
  if (!f) return { error: "Factura no encontrada." };
  const [ok] = await db.update(fe).set({ estado: "anulada" }).where(and(eq(fe.id, f.id), inArray(fe.estado, ["borrador", "rechazada"]))).returning({ id: fe.id });
  if (!ok) return { error: "Una factura enviada o aceptada no se elimina." };
  await db.insert(schema.feEventos).values({ facturaId: f.id, estado: "anulada", detalle: "Eliminada: nunca fue válida ante la DIAN", usuarioId: u.id });
  await auditar(u, "factura_electronica", { pacienteId: f.pacienteId ?? undefined, detalle: `Eliminó la factura #${f.id}` });
  revalidatePath("/factura-electronica", "layout");
  redirect("/factura-electronica");
}

export async function sincronizarRangos(): Promise<ActionState> {
  const u = await requerir("configuracion");
  try {
    const lista = await rangosFactus();
    if (!lista.length) return { error: "Factus no devolvió rangos de factura de venta. Créalos en Factus con la resolución de la DIAN." };
    for (const x of lista) {
      const { siguiente, ...fijo } = x;
      await db.insert(feRangos).values(x).onConflictDoUpdate({ target: feRangos.factusId, set: { ...fijo, siguiente: sql`greatest(${feRangos.siguiente}, ${siguiente})` } });
    }
    await auditar(u, "configuracion", { detalle: `Sincronizó ${lista.length} rango(s) de numeración desde Factus` });
  } catch (e) {
    if (e instanceof ErrorServicio) return { error: e.message };
    throw e;
  }
  revalidatePath("/factura-electronica/configuracion");
  return { error: null };
}

export async function alternarRango(fd: FormData) {
  await requerir("configuracion");
  await db.update(feRangos).set({ activo: sql`not ${feRangos.activo}` }).where(eq(feRangos.id, Number(fd.get("id"))));
  revalidatePath("/factura-electronica/configuracion");
}
