"use server";

/**
 * Editar y eliminar registros de los catálogos.
 *
 * Regla general para ELIMINAR: sólo se borra lo que no tiene historia. Si un profesional ya
 * atendió, un servicio ya se cobró o un paciente ya tiene turnos, borrarlo rompería la
 * historia clínica, la caja o la facturación (y la ley exige conservarlas): en ese caso la
 * acción responde con el motivo y se ofrece desactivar en su lugar.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { requerir } from "./auth";
import { formToObject, primerError, type ActionState } from "./action-state";
import { errorFicha } from "./ficha";
import { auditar } from "./hc";
import { borrarHistoriaPrueba, esDePrueba } from "./prueba";
import { puede, ROLES } from "./permisos";

const { pacientes, profesionales, usuarios, sedes, especialidades, aseguradoras, planes, servicios, packs } = schema;

const optStr = z.string().max(200).optional();
const idDe = (fd: FormData) => z.coerce.number().int().positive().parse(fd.get("id"));
const OK: ActionState = { error: null };

/** Código de error de Postgres, venga directo (PGlite/Neon) o envuelto por Drizzle. */
function codigoPg(e: unknown): string | undefined {
  const x = e as { code?: string; cause?: { code?: string } };
  return x?.code ?? x?.cause?.code;
}

/** Ejecuta un borrado; si la base lo impide por registros relacionados, devuelve `motivo`. */
async function borrar(fn: () => Promise<unknown>, motivo: string): Promise<ActionState> {
  try {
    await fn();
    return OK;
  } catch (e) {
    if (codigoPg(e) === "23503" || codigoPg(e) === "P0001") return { error: motivo };
    throw e;
  }
}

const usos = async (consulta: ReturnType<typeof sql>) => {
  const r = (await db.execute(consulta)) as unknown as { rows?: { n: number }[] } | { n: number }[];
  const filas = Array.isArray(r) ? r : (r.rows ?? []);
  return Number(filas[0]?.n ?? 0);
};

/* ───────────── Pacientes ───────────── */

export async function eliminarPaciente(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("editarPaciente");
  const id = idDe(fd);
  if (await esDePrueba(id)) {
    const r = await borrarHistoriaPrueba(id);
    if (r.error) return r;
    await auditar(u, "configuracion", { pacienteId: id, detalle: "Borró una historia de prueba completa" });
    revalidatePath("/pacientes");
    revalidatePath("/vitrina");
    redirect("/pacientes");
  }
  const historia = await usos(sql`select (
      (select count(*) from turnos where paciente_id = ${id}) + (select count(*) from consultas where paciente_id = ${id}) +
      (select count(*) from pagos where paciente_id = ${id}) + (select count(*) from packs_vendidos where paciente_id = ${id}) +
      (select count(*) from consentimientos_firmados where paciente_id = ${id}) + (select count(*) from consentimientos where paciente_id = ${id}) +
      (select count(*) from fotos_paciente where paciente_id = ${id}) + (select count(*) from lesiones where paciente_id = ${id}) + (select count(*) from aplicaciones_faciales where paciente_id = ${id}) + (select count(*) from movimientos_saldo where paciente_id = ${id}))::int as n`);
  if (historia > 0)
    return { error: "No se puede eliminar: ya tiene atenciones, consentimientos, fotos o pagos, y la historia clínica se conserva mínimo 20 años. Corrige sus datos con Editar." };
  const r = await borrar(() => db.delete(pacientes).where(eq(pacientes.id, id)), "No se puede eliminar: tiene registros relacionados.");
  if (r.error) return r;
  revalidatePath("/pacientes");
  redirect("/pacientes");
}

/* ───────────── Profesionales ───────────── */

const ProfesionalEdit = z.object({
  nombre: z.string().trim().min(3).max(120),
  especialidadId: z.coerce.number().int().positive("elige una especialidad"),
  registro: z.string("escribe el registro médico o tarjeta profesional").trim().min(3, "escribe el registro médico o tarjeta profesional").max(40),
  email: z.email("correo inválido").optional(),
  telefono: optStr,
  duracionTurno: z.coerce.number().int().min(10).max(120),
  maxSobreturnos: z.coerce.number().int().min(0).max(10),
});

export async function editarProfesional(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("profesionales");
  const parsed = ProfesionalEdit.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  await db
    .update(profesionales)
    .set({ email: null, telefono: null, ...parsed.data })
    .where(eq(profesionales.id, idDe(fd)));
  revalidatePath("/profesionales");
  return OK;
}

export async function eliminarProfesional(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("profesionales");
  const id = idDe(fd);
  // Si es un usuario médico sin movimientos propios, se elimina junto con la ficha; si ya tiene historial, se pide Desactivar.
  const r = await borrar(
    () =>
      db.transaction(async (tx) => {
        await tx.delete(usuarios).where(and(eq(usuarios.profesionalId, id), eq(usuarios.rol, "medico")));
        await tx.delete(profesionales).where(eq(profesionales.id, id));
      }),
    "Ya tiene turnos, consultas, honorarios o un usuario con movimientos registrados: no se puede borrar. Usa Desactivar.",
  );  if (!r.error) revalidatePath("/profesionales");
  return r;
}

/* ───────────── Usuarios ───────────── */

const UsuarioEdit = z.object({
  nombre: z.string().trim().min(3).max(120),
  email: z.email("correo inválido").max(160).toLowerCase().optional(),
  rol: z.enum(ROLES),
  profesionalId: z.coerce.number().int().positive().optional(),
});

export async function editarUsuario(_: ActionState, fd: FormData): Promise<ActionState> {
  const yo = await requerir("usuarios");
  const id = idDe(fd);
  const parsed = UsuarioEdit.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  if (id === yo.id && d.rol !== yo.rol) return { error: "No puedes cambiar tu propio rol (podrías quedarte sin acceso). Pídeselo a otro administrador." };
  const profesionalId = puede(d.rol, "consultar") ? (d.profesionalId ?? null) : null;
  const [antes] = await db.select({ profesionalId: usuarios.profesionalId }).from(usuarios).where(eq(usuarios.id, id));
  if (profesionalId && profesionalId !== antes?.profesionalId) {
    const error = await errorFicha(profesionalId);
    if (error) return { error };
  }
  if (d.rol === "medico" && !d.profesionalId) return { error: "Un usuario médico debe estar vinculado a su ficha de profesional." };
  if (d.email) {
    const [dup] = await db.select({ id: usuarios.id }).from(usuarios).where(and(eq(usuarios.email, d.email), ne(usuarios.id, id)));
    if (dup) return { error: "Ya existe otro usuario con ese correo." };
  }
  await db
    .update(usuarios)
    .set({ nombre: d.nombre, email: d.email ?? null, rol: d.rol, profesionalId })
    .where(eq(usuarios.id, id));
  revalidatePath("/usuarios");
  return OK;
}

export async function eliminarUsuario(_: ActionState, fd: FormData): Promise<ActionState> {
  const yo = await requerir("usuarios");
  const id = idDe(fd);
  if (id === yo.id) return { error: "No puedes eliminar tu propio usuario." };
  const [u] = await db.select({ rol: usuarios.rol }).from(usuarios).where(eq(usuarios.id, id));
  if (!u) return { error: "Usuario no encontrado." };
  if (u.rol === "admin") {
    const otros = await usos(sql`select count(*)::int as n from usuarios where rol = 'admin' and activo and id <> ${id}`);
    if (!otros) return { error: "Es el único administrador activo." };
  }
  const r = await borrar(() => db.delete(usuarios).where(eq(usuarios.id, id)), "Ya registró cajas, cobros, gastos o facturas a su nombre: no se puede borrar. Usa Desactivar.");
  if (!r.error) revalidatePath("/usuarios");
  return r;
}

/* ───────────── Sedes y especialidades ───────────── */

const SedeEdit = z.object({ nombre: z.string().trim().min(2).max(80), direccion: optStr, telefono: z.string().max(30).optional() });

export async function editarSede(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("organizacion");
  const id = idDe(fd);
  const parsed = SedeEdit.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const [dup] = await db.select({ id: sedes.id }).from(sedes).where(and(sql`lower(${sedes.nombre}) = lower(${parsed.data.nombre})`, ne(sedes.id, id)));
  if (dup) return { error: "Ya existe otra sede con ese nombre." };
  await db.update(sedes).set({ direccion: null, telefono: null, ...parsed.data }).where(eq(sedes.id, id));
  revalidatePath("/", "layout");
  return OK;
}

export async function eliminarSede(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("organizacion");
  const id = idDe(fd);
  const otras = await usos(sql`select count(*)::int as n from sedes where id <> ${id}`);
  if (!otras) return { error: "Es la única sede: la organización necesita al menos una." };
  const r = await borrar(() => db.delete(sedes).where(eq(sedes.id, id)), "Ya tiene turnos, cobros o cajas registrados: no se puede borrar. Usa Desactivar.");
  if (!r.error) revalidatePath("/", "layout");
  return r;
}

export async function editarEspecialidad(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("organizacion");
  const id = idDe(fd);
  const parsed = z.object({ nombre: z.string().trim().min(3).max(80) }).safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const [dup] = await db
    .select({ id: especialidades.id })
    .from(especialidades)
    .where(and(sql`lower(${especialidades.nombre}) = lower(${parsed.data.nombre})`, ne(especialidades.id, id)));
  if (dup) return { error: "Ya existe otra especialidad con ese nombre." };
  await db.update(especialidades).set(parsed.data).where(eq(especialidades.id, id));
  revalidatePath("/organizacion");
  return OK;
}

export async function eliminarEspecialidad(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("organizacion");
  const id = idDe(fd);
  const r = await borrar(() => db.delete(especialidades).where(eq(especialidades.id, id)), "Hay profesionales o servicios con esta especialidad: cámbialos primero o usa Desactivar.");
  if (!r.error) revalidatePath("/organizacion");
  return r;
}

/* ───────────── Convenios: aseguradoras, planes y servicios ───────────── */

const AseguradoraEdit = z.object({ nombre: z.string().trim().min(2).max(80), nit: z.string().max(30).optional(), tipo: z.enum(["eps", "prepagada", "poliza", "otro"]) });

export async function editarAseguradora(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("convenios");
  const id = idDe(fd);
  const parsed = AseguradoraEdit.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const [dup] = await db
    .select({ id: aseguradoras.id })
    .from(aseguradoras)
    .where(and(sql`lower(${aseguradoras.nombre}) = lower(${parsed.data.nombre})`, ne(aseguradoras.id, id)));
  if (dup) return { error: "Ya existe otra aseguradora con ese nombre." };
  await db.update(aseguradoras).set({ nit: null, ...parsed.data }).where(eq(aseguradoras.id, id));
  revalidatePath("/convenios");
  return OK;
}

export async function eliminarAseguradora(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("convenios");
  const id = idDe(fd);
  // Sus planes y tarifas se borrarían en cascada: no si hay pacientes afiliados.
  const afiliados = await usos(sql`select count(*)::int as n from pacientes p join planes pl on pl.id = p.plan_id where pl.aseguradora_id = ${id}`);
  if (afiliados) return { error: `Tiene ${afiliados} paciente(s) afiliado(s): cámbiales el plan primero o usa Desactivar.` };
  const r = await borrar(() => db.delete(aseguradoras).where(eq(aseguradoras.id, id)), "Ya tiene cobros o facturas registrados: no se puede borrar. Usa Desactivar.");
  if (!r.error) revalidatePath("/convenios");
  return r;
}

export async function eliminarPlan(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("convenios");
  const id = idDe(fd);
  const afiliados = await usos(sql`select count(*)::int as n from pacientes where plan_id = ${id}`);
  if (afiliados) return { error: `Tiene ${afiliados} paciente(s) afiliado(s): cámbiales el plan primero.` };
  const r = await borrar(() => db.delete(planes).where(eq(planes.id, id)), "El plan tiene registros relacionados: no se puede borrar.");
  if (!r.error) revalidatePath("/convenios");
  return r;
}

const ServicioEdit = z.object({ nombre: z.string().trim().min(3).max(160), especialidadId: z.coerce.number().int().positive().optional() });

export async function editarServicio(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("convenios");
  const parsed = ServicioEdit.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  // El código CUPS no se cambia: ya figura en RIPS y facturas emitidas.
  await db
    .update(servicios)
    .set({ nombre: parsed.data.nombre, especialidadId: parsed.data.especialidadId ?? null })
    .where(eq(servicios.id, idDe(fd)));
  revalidatePath("/convenios");
  return OK;
}

export async function eliminarServicio(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("convenios");
  const id = idDe(fd);
  const r = await borrar(() => db.delete(servicios).where(eq(servicios.id, id)), "Ya se usó en turnos o paquetes: no se puede borrar. Usa Desactivar.");
  if (!r.error) revalidatePath("/convenios");
  return r;
}

/* ───────────── Paquetes de sesiones ───────────── */

const PackEdit = z.object({
  nombre: z.string().trim().min(3).max(120),
  sesiones: z.coerce.number().int().min(2).max(60),
  precio: z.coerce.number().positive("precio inválido"),
  vigenciaDias: z.coerce.number().int().min(7).max(365),
});

/** Cambiar el catálogo no afecta lo ya vendido: cada venta guardó sus sesiones y su precio. */
export async function editarPack(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("convenios");
  const id = idDe(fd);
  const parsed = PackEdit.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const [dup] = await db.select({ id: packs.id }).from(packs).where(and(eq(packs.nombre, parsed.data.nombre), ne(packs.id, id)));
  if (dup) return { error: "Ya existe otro paquete con ese nombre." };
  await db
    .update(packs)
    .set({ ...parsed.data, precio: parsed.data.precio.toFixed(2) })
    .where(eq(packs.id, id));
  revalidatePath("/packs");
  return OK;
}

export async function eliminarPack(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("convenios");
  const id = idDe(fd);
  const r = await borrar(() => db.delete(packs).where(eq(packs.id, id)), "Ya se vendió a pacientes: no se puede borrar. Usa Retirar de la venta.");
  if (!r.error) revalidatePath("/packs");
  return r;
}
