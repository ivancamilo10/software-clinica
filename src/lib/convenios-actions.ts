"use server";

/** Paso 5: aseguradoras, planes, nomenclador de servicios, tarifas con vigencia y cobro de turnos. */
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, gt, isNull, lt, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { gastarSaldo } from "./saldo";
import { requerir } from "./auth";
import { puedeOperarEnSede } from "./sede";
import { hoyISO, sumarDias } from "./fechas";
import { liquidar, servicioPorDefecto, tarifaVigente } from "./tarifas";
import { getCajaAbierta } from "./caja";

const { aseguradoras, planes, servicios, tarifas, turnos, pagos, profesionales } = schema;

const ymd = z.iso.date("fecha inválida");
/** "" en el formulario = tarifa particular (sin plan). */
const planIdDe = (v: FormDataEntryValue | null) => (v && Number(v) > 0 ? Number(v) : null);

/* ───────────── Aseguradoras y planes ───────────── */

const AseguradoraSchema = z.object({
  nombre: z.string().trim().min(2, "nombre muy corto").max(80),
  nit: z.string().max(30).optional(),
  tipo: z.enum(["eps", "prepagada", "poliza", "otro"]),
});

export async function crearAseguradora(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("convenios");
  const parsed = AseguradoraSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const [dup] = await db.select({ id: aseguradoras.id }).from(aseguradoras).where(sql`lower(${aseguradoras.nombre}) = lower(${parsed.data.nombre})`);
  if (dup) return { error: "Ya existe una aseguradora con ese nombre." };
  const [a] = await db.insert(aseguradoras).values(parsed.data).returning({ id: aseguradoras.id });
  // Toda aseguradora nace con un plan "General" para poder asignarla a pacientes enseguida.
  await db.insert(planes).values({ aseguradoraId: a.id, nombre: "General" });
  revalidatePath("/convenios");
  redirect("/convenios?ok=aseguradora");
}

export async function alternarAseguradora(fd: FormData) {
  await requerir("convenios");
  await db.update(aseguradoras).set({ activa: sql`not ${aseguradoras.activa}` }).where(eq(aseguradoras.id, Number(fd.get("id"))));
  revalidatePath("/convenios");
}

const PlanSchema = z.object({
  aseguradoraId: z.coerce.number().int().positive("elige la aseguradora"),
  nombre: z.string().trim().min(2, "nombre muy corto").max(80),
  copagoFijo: z.coerce.number().min(0).max(10_000_000).default(0),
  copagoPorcentaje: z.coerce.number().int().min(0, "0 a 100 %").max(100, "0 a 100 %").default(0),
});

export async function crearPlan(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("convenios");
  const parsed = PlanSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  const [dup] = await db
    .select({ id: planes.id })
    .from(planes)
    .where(and(eq(planes.aseguradoraId, d.aseguradoraId), sql`lower(${planes.nombre}) = lower(${d.nombre})`));
  if (dup) return { error: "Esa aseguradora ya tiene un plan con ese nombre." };
  await db.insert(planes).values({ ...d, copagoFijo: d.copagoFijo.toFixed(2) });
  revalidatePath("/convenios");
  redirect("/convenios?ok=plan");
}

/** Cambia cuota moderadora / copago de un plan (afecta los cobros desde ahora). */
export async function actualizarPlan(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("convenios");
  const id = Number(fd.get("id"));
  const parsed = PlanSchema.pick({ copagoFijo: true, copagoPorcentaje: true }).safeParse(formToObject(fd));
  if (!id || !parsed.success) return { error: parsed.error ? primerError(parsed.error) : "Plan inválido." };
  await db
    .update(planes)
    .set({ copagoFijo: parsed.data.copagoFijo.toFixed(2), copagoPorcentaje: parsed.data.copagoPorcentaje })
    .where(eq(planes.id, id));
  revalidatePath("/convenios");
  redirect("/convenios?ok=plan");
}

/* ───────────── Nomenclador ───────────── */

const ServicioSchema = z.object({
  codigo: z.string().trim().regex(/^[A-Za-z0-9.-]{2,20}$/, "código inválido (ej. 890201)"),
  nombre: z.string().trim().min(3, "nombre muy corto").max(160),
  especialidadId: z.coerce.number().int().positive().optional(),
  precio: z.coerce.number().positive("indica el precio particular").max(100_000_000),
});

export async function crearServicio(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("convenios");
  const parsed = ServicioSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const { precio, ...d } = parsed.data;
  const [dup] = await db.select({ id: servicios.id }).from(servicios).where(eq(servicios.codigo, d.codigo));
  if (dup) return { error: `El código ${d.codigo} ya existe.` };
  const [s] = await db.insert(servicios).values(d).returning({ id: servicios.id });
  // Nace con precio particular: así siempre se puede cobrar.
  await db.insert(tarifas).values({ servicioId: s.id, planId: null, precio: precio.toFixed(2), vigenteDesde: hoyISO() });
  revalidatePath("/convenios");
  redirect("/convenios?ok=servicio");
}

export async function alternarServicio(fd: FormData) {
  await requerir("convenios");
  await db.update(servicios).set({ activo: sql`not ${servicios.activo}` }).where(eq(servicios.id, Number(fd.get("id"))));
  revalidatePath("/convenios");
}

/* ───────────── Tarifas con vigencia ───────────── */

/**
 * Programa un precio desde una fecha. No borra el anterior: lo cierra el día previo.
 * Si ya había un precio que empieza ese mismo día, lo corrige.
 */
async function programarPrecio(servicioId: number, planId: number | null, precio: number, desde: string): Promise<string | null> {
  const delPlan = planId ? eq(tarifas.planId, planId) : isNull(tarifas.planId);
  const [futura] = await db
    .select({ desde: tarifas.vigenteDesde })
    .from(tarifas)
    .where(and(eq(tarifas.servicioId, servicioId), delPlan, gt(tarifas.vigenteDesde, desde)))
    .limit(1);
  if (futura) return `ya hay un precio programado desde el ${futura.desde}; corrígelo con esa fecha.`;

  const [mismoDia] = await db
    .select({ id: tarifas.id })
    .from(tarifas)
    .where(and(eq(tarifas.servicioId, servicioId), delPlan, eq(tarifas.vigenteDesde, desde)));
  if (mismoDia) {
    await db.update(tarifas).set({ precio: precio.toFixed(2) }).where(eq(tarifas.id, mismoDia.id));
    return null;
  }
  await db
    .update(tarifas)
    .set({ vigenteHasta: sumarDias(desde, -1) })
    .where(
      and(
        eq(tarifas.servicioId, servicioId),
        delPlan,
        lt(tarifas.vigenteDesde, desde),
        or(isNull(tarifas.vigenteHasta), sql`${tarifas.vigenteHasta} >= ${desde}`),
      ),
    );
  await db.insert(tarifas).values({ servicioId, planId, precio: precio.toFixed(2), vigenteDesde: desde });
  return null;
}

const TarifaSchema = z.object({
  servicioId: z.coerce.number().int().positive("elige el servicio"),
  precio: z.coerce.number().positive("el precio debe ser mayor a 0").max(100_000_000),
  desde: ymd,
});

export async function guardarTarifa(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("convenios");
  const parsed = TarifaSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const planId = planIdDe(fd.get("planId"));
  const { servicioId, precio, desde } = parsed.data;
  const error = await programarPrecio(servicioId, planId, precio, desde);
  if (error) return { error: `No se guardó: ${error}` };
  revalidatePath("/convenios");
  redirect(`/convenios?plan=${planId ?? "particular"}&ok=tarifa`);
}

/** Aumento general (ej. ajuste anual): sube un % todos los precios vigentes del plan desde una fecha. */
export async function ajustarTarifas(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("convenios");
  const parsed = z
    .object({ porcentaje: z.coerce.number().min(-50, "entre -50 y 100 %").max(100, "entre -50 y 100 %"), desde: ymd })
    .safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const planId = planIdDe(fd.get("planId"));
  const { porcentaje, desde } = parsed.data;
  if (porcentaje === 0) return { error: "Indica un porcentaje distinto de 0." };

  const svs = await db.select({ id: servicios.id }).from(servicios).where(eq(servicios.activo, true));
  let n = 0;
  const omitidos: number[] = [];
  for (const s of svs) {
    const t = await tarifaVigente(s.id, planId, desde);
    if (!t) continue;
    const nuevo = Math.round((Number(t.precio) * (1 + porcentaje / 100)) / 100) * 100; // redondeo a $100
    if ((await programarPrecio(s.id, planId, nuevo, desde)) === null) n++;
    else omitidos.push(s.id);
  }
  if (!n) return { error: omitidos.length ? "Todos los servicios ya tienen un precio programado después de esa fecha." : "Ese plan no tiene precios vigentes en esa fecha." };
  revalidatePath("/convenios");
  redirect(`/convenios?plan=${planId ?? "particular"}&ok=ajuste&n=${n}`);
}

/* ───────────── Cobro de un turno (caja) ───────────── */

/**
 * Cobra un turno con el tarifario: el paciente paga su parte en caja y la parte de la
 * aseguradora queda como cuenta por cobrar (pendiente) para facturarle a fin de mes.
 */
export async function cobrarTurno(fd: FormData) {
  const u = await requerir("caja");
  const id = Number(fd.get("turnoId"));
  const metodo = z.enum(["efectivo", "tarjeta", "transferencia", "saldo"]).catch("efectivo").parse(fd.get("metodo"));
  const [t] = await db
    .select({ t: turnos, especialidadId: profesionales.especialidadId })
    .from(turnos)
    .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
    .where(eq(turnos.id, id));
  if (!t || !(await puedeOperarEnSede(t.t.sedeId))) return;
  if (["cancelado", "ausente", "reprogramado"].includes(t.t.estado)) return;
  const [ya] = await db.select({ id: pagos.id }).from(pagos).where(and(eq(pagos.turnoId, id), ne(pagos.estado, "anulado"))).limit(1);
  if (ya) return; // ya cobrado: evita el doble cobro por doble clic

  const servicioId = t.t.servicioId ?? (await servicioPorDefecto(t.especialidadId));
  if (!servicioId) return;
  const liq = await liquidar(servicioId, t.t.pacienteId, hoyISO(t.t.inicio));
  if ("error" in liq) return;

  const abierta = await getCajaAbierta(t.t.sedeId);
  if (metodo === "efectivo" && liq.paciente > 0 && !abierta) return; // efectivo sólo con caja abierta
  const concepto = `${liq.servicio.codigo} ${liq.servicio.nombre}`.slice(0, 120);
  const base = { pacienteId: t.t.pacienteId, turnoId: id, sedeId: t.t.sedeId };
  const filas: (typeof pagos.$inferInsert)[] = [];
  if (liq.paciente > 0)
    filas.push({ ...base, concepto: `${concepto} · ${liq.cubierto ? "copago" : "particular"}`, monto: liq.paciente.toFixed(2), metodo, estado: "pagado", cajaId: metodo === "saldo" ? null : (abierta?.c.id ?? null) });
  if (liq.aseguradora > 0)
    filas.push({
      ...base,
      concepto: `${concepto} · a cargo de ${liq.cobertura.split(" · ")[0]}`.slice(0, 160),
      monto: liq.aseguradora.toFixed(2),
      metodo: "seguro",
      estado: "pendiente",
      aseguradoraId: liq.aseguradoraId,
    });
  const listo = await db.transaction(async (tx) => {
    // Primero el saldo: si no alcanza, no queda ningún cobro a medias.
    if (metodo === "saldo" && liq.paciente > 0 && (await gastarSaldo(tx, { pacienteId: t.t.pacienteId, monto: liq.paciente, concepto, pagoId: null, usuarioId: u.id }))) return false;
    if (filas.length) await tx.insert(pagos).values(filas);
    return true;
  });
  if (!listo) return;
  if (!t.t.servicioId) await db.update(turnos).set({ servicioId }).where(eq(turnos.id, id));
  revalidatePath("/caja");
  revalidatePath("/deudas");
  revalidatePath(`/pacientes/${t.t.pacienteId}`, "layout");
}
