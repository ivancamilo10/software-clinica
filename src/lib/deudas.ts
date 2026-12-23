/** Quién le debe dinero a la consulta: cobros pendientes, atenciones sin cobrar y presupuestos con saldo. Lo de aseguradoras va aparte (Facturación EPS). */
import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { filas } from "./facturacion";
import { hoyISO } from "./fechas";
import { liquidar, servicioPorDefecto } from "./tarifas";

export type Deuda = { tipo: "pago" | "turno" | "presupuesto"; id: number; concepto: string; monto: number; desde: Date };
export type Deudor = { pacienteId: number; paciente: string; telefono: string | null; total: number; desde: Date; deudas: Deuda[] };

type Fila = { tipo: Deuda["tipo"]; id: number; paciente_id: number; paciente: string; telefono: string | null; concepto: string; monto: number; desde: string | Date; servicio_id: number | null; especialidad_id: number | null };

export async function getDeudores(sedeId: number | null, pacienteId?: number): Promise<Deudor[]> {
  await connection();
  const { pagos, turnos, pacientes, profesionales, servicios, presupuestos } = schema;
  const de = (t: string) => sql`${sedeId ? sql`and ${sql.raw(t)}.sede_id = ${sedeId}` : sql``} ${pacienteId ? sql`and p.id = ${pacienteId}` : sql``}`;
  const persona = sql`p.id as paciente_id, p.nombres || ' ' || p.apellidos as paciente, coalesce(p.telefono_whatsapp, p.telefono) as telefono`;
  const lista = filas<Fila>(
    await db.execute(sql`
      select 'pago' as tipo, g.id, ${persona}, g.concepto, g.monto::float as monto, g.fecha as desde, null::int as servicio_id, null::int as especialidad_id
      from ${pagos} g join ${pacientes} p on p.id = g.paciente_id
      where g.estado = 'pendiente' and g.metodo <> 'seguro' ${de("g")}
      union all
      select 'turno', t.id, ${persona}, coalesce(s.nombre, 'Consulta'), 0, t.inicio, t.servicio_id, pr.especialidad_id
      from ${turnos} t join ${pacientes} p on p.id = t.paciente_id join ${profesionales} pr on pr.id = t.profesional_id left join ${servicios} s on s.id = t.servicio_id
      where t.estado = 'atendido' ${de("t")} and t.pack_vendido_id is null and t.inicio > now() - interval '1 year'
        and not exists (select 1 from ${pagos} g where g.turno_id = t.id and g.estado <> 'anulado')
      union all
      select 'presupuesto', b.id, ${persona}, b.titulo,
        (coalesce((select sum(i.cantidad * i.precio_unitario) from presupuesto_items i where i.presupuesto_id = b.id), 0) - b.descuento
          - coalesce((select sum(g.monto) from presupuesto_abonos a join ${pagos} g on g.id = a.pago_id where a.presupuesto_id = b.id and g.estado = 'pagado'), 0))::float,
        coalesce(b.aceptado_en, b.creado_en), null, null
      from ${presupuestos} b join ${pacientes} p on p.id = b.paciente_id
      where b.estado = 'aceptado' ${pacienteId ? sql`and p.id = ${pacienteId}` : sql``}`),
  );

  // Lo atendido sin cobrar vale lo que diga el tarifario del día; sólo cuenta la parte del paciente.
  const conMonto = await Promise.all(
    lista.map(async (f) => {
      const desde = new Date(f.desde);
      if (f.tipo !== "turno") return { ...f, desde };
      const servicioId = f.servicio_id ?? (f.especialidad_id ? await servicioPorDefecto(f.especialidad_id) : null);
      const liq = servicioId ? await liquidar(servicioId, f.paciente_id, hoyISO(desde)) : null;
      return { ...f, desde, monto: liq && !("error" in liq) ? liq.paciente : 0 };
    }),
  );

  const por = new Map<number, Deudor>();
  for (const f of conMonto) {
    if (f.monto <= 0) continue;
    const d = por.get(f.paciente_id) ?? { pacienteId: f.paciente_id, paciente: f.paciente, telefono: f.telefono, total: 0, desde: f.desde, deudas: [] };
    d.total += f.monto;
    if (f.desde < d.desde) d.desde = f.desde;
    d.deudas.push({ tipo: f.tipo, id: f.id, concepto: f.concepto, monto: f.monto, desde: f.desde });
    por.set(f.paciente_id, d);
  }
  for (const d of por.values()) d.deudas.sort((a, b) => +a.desde - +b.desde);
  return [...por.values()].sort((a, b) => +a.desde - +b.desde); // primero lo más antiguo
}
