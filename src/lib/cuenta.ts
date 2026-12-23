import "server-only";
import { connection } from "next/server";
import { and, asc, desc, eq, isNull, lte, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { getDeudores } from "./deudas";
import { hoyISO, sumarDias } from "./fechas";
import { saldoDe } from "./saldo";

const { pagos, turnos, profesionales, sedes, servicios, movimientosSaldo, tarjetasRegalo, notasPaciente, usuarios, pacientes } = schema;

export const METODO_PAGO: Record<string, string> = { efectivo: "Efectivo", tarjeta: "Tarjeta", transferencia: "Transferencia", seguro: "Aseguradora", saldo: "Saldo a favor" };

/** Todo el dinero de un paciente. Lo pagado con saldo no se suma otra vez: ya se contó al entrar. */
export async function getCuenta(pacienteId: number) {
  await connection();
  const [lista, saldo, movimientos, tarjetas, [deudor]] = await Promise.all([
    db.select().from(pagos).where(eq(pagos.pacienteId, pacienteId)).orderBy(desc(pagos.fecha), desc(pagos.id)),
    saldoDe(pacienteId),
    db.select().from(movimientosSaldo).where(eq(movimientosSaldo.pacienteId, pacienteId)).orderBy(desc(movimientosSaldo.fecha), desc(movimientosSaldo.id)),
    db.select().from(tarjetasRegalo).where(eq(tarjetasRegalo.compradorId, pacienteId)).orderBy(desc(tarjetasRegalo.creadaEn)),
    getDeudores(null, pacienteId),
  ]);
  const suma = (f: (p: (typeof lista)[number]) => boolean) => lista.filter(f).reduce((a, p) => a + Number(p.monto), 0);
  return {
    pagos: lista,
    saldo,
    movimientos,
    tarjetas,
    deudas: deudor?.deudas ?? [],
    debe: deudor?.total ?? 0,
    pagado: suma((p) => p.estado === "pagado" && p.metodo !== "saldo" && p.metodo !== "seguro"),
    aseguradora: suma((p) => p.estado === "pendiente" && p.metodo === "seguro"),
  };
}

export async function getCitasPaciente(pacienteId: number) {
  await connection();
  return db
    .select({ t: turnos, profesional: profesionales.nombre, sede: sedes.nombre, servicio: servicios.nombre })
    .from(turnos)
    .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
    .innerJoin(sedes, eq(turnos.sedeId, sedes.id))
    .leftJoin(servicios, eq(turnos.servicioId, servicios.id))
    .where(eq(turnos.pacienteId, pacienteId))
    .orderBy(desc(turnos.inicio));
}

/** Alertas y tareas abiertas (y lo último que se cerró). */
export async function getNotas(pacienteId: number) {
  await connection();
  const lista = await db
    .select({ n: notasPaciente, autor: usuarios.nombre })
    .from(notasPaciente)
    .leftJoin(usuarios, eq(usuarios.id, notasPaciente.autorId))
    .where(eq(notasPaciente.pacienteId, pacienteId))
    .orderBy(sql`${notasPaciente.para} asc nulls last`, desc(notasPaciente.creadaEn));
  const abiertas = lista.filter((x) => !x.n.cerradaEn);
  return { alertas: abiertas.filter((x) => x.n.tipo === "alerta"), tareas: abiertas.filter((x) => x.n.tipo === "tarea"), cerradas: lista.filter((x) => x.n.cerradaEn).sort((a, b) => +b.n.cerradaEn! - +a.n.cerradaEn!).slice(0, 15) };
}

/** Tareas de todos los pacientes para esta semana, vencidas o sin fecha. */
export async function tareasDePacientes() {
  await connection();
  return db
    .select({ n: notasPaciente, paciente: sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`, telefono: sql<string | null>`coalesce(${pacientes.telefonoWhatsapp}, ${pacientes.telefono})` })
    .from(notasPaciente)
    .innerJoin(pacientes, eq(pacientes.id, notasPaciente.pacienteId))
    .where(and(eq(notasPaciente.tipo, "tarea"), isNull(notasPaciente.cerradaEn), or(isNull(notasPaciente.para), lte(notasPaciente.para, sumarDias(hoyISO(), 7)))))
    .orderBy(sql`${notasPaciente.para} asc nulls last`, asc(notasPaciente.creadaEn))
    .limit(60);
}
