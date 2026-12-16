/**
 * Descarga de reportes para Excel (CSV con separador ";" y BOM UTF-8, como lo abre Excel en español).
 * /exportar/pagos?mes=2026-11 · egresos · facturas · honorarios
 */
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { requerir } from "@/lib/auth";
import { auditar } from "@/lib/hc";
import { facturasDelMes, getHonorariosMes, numeroFactura, rangoMes } from "@/lib/facturacion";
import { hoyISO } from "@/lib/fechas";
import { CATEGORIAS_EGRESO } from "@/lib/arqueo";

const { aseguradoras, egresos, pacientes, pagos, sedes } = schema;

const celda = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // Evita inyección de fórmulas en Excel (=, +, -, @ al inicio).
  const seguro = /^[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[";\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
};
const csv = (encabezado: string[], filas: unknown[][]) =>
  "﻿" + [encabezado, ...filas].map((f) => f.map(celda).join(";")).join("\r\n") + "\r\n";
const dia = (d: Date) => hoyISO(d);
const pesos = (n: number | string | null) => (n == null ? "" : Math.round(Number(n)));

export async function GET(req: Request, ctx: RouteContext<"/exportar/[tipo]">) {
  const u = await requerir("exportar");
  const { tipo } = await ctx.params;
  const mesParam = new URL(req.url).searchParams.get("mes") ?? "";
  const mes = /^\d{4}-\d{2}$/.test(mesParam) ? mesParam : hoyISO().slice(0, 7);
  const { inicio, fin } = rangoMes(mes);
  let cuerpo: string;

  switch (tipo) {
    case "pagos": {
      const rows = await db
        .select({ p: pagos, sede: sedes.nombre, doc: pacientes.documento, nombres: pacientes.nombres, apellidos: pacientes.apellidos, aseguradora: aseguradoras.nombre })
        .from(pagos)
        .innerJoin(pacientes, eq(pagos.pacienteId, pacientes.id))
        .innerJoin(sedes, eq(pagos.sedeId, sedes.id))
        .leftJoin(aseguradoras, eq(pagos.aseguradoraId, aseguradoras.id))
        .where(and(gte(pagos.fecha, inicio), lt(pagos.fecha, fin)))
        .orderBy(asc(pagos.fecha));
      cuerpo = csv(
        ["Fecha", "Sede", "Documento", "Paciente", "Concepto", "Método", "Aseguradora", "Estado", "Valor"],
        rows.map((r) => [dia(r.p.fecha), r.sede, r.doc, `${r.nombres} ${r.apellidos}`, r.p.concepto, r.p.metodo, r.aseguradora, r.p.estado, pesos(r.p.monto)]),
      );
      break;
    }
    case "egresos": {
      const rows = await db
        .select({ e: egresos, sede: sedes.nombre })
        .from(egresos)
        .innerJoin(sedes, eq(egresos.sedeId, sedes.id))
        .where(and(gte(egresos.fecha, inicio), lt(egresos.fecha, fin), eq(egresos.anulado, false)))
        .orderBy(asc(egresos.fecha));
      cuerpo = csv(
        ["Fecha", "Sede", "Categoría", "Concepto", "Proveedor", "Método", "Valor"],
        rows.map((r) => [dia(r.e.fecha), r.sede, CATEGORIAS_EGRESO[r.e.categoria], r.e.concepto, r.e.proveedor, r.e.metodo, pesos(r.e.monto)]),
      );
      break;
    }
    case "facturas": {
      const rows = await facturasDelMes(mes);
      cuerpo = csv(
        ["Factura", "Emitida", "Aseguradora", "NIT", "Periodo desde", "Periodo hasta", "Estado", "Radicado", "Fecha radicación", "Total", "Pagado", "Glosa", "Fecha pago"],
        rows.map(({ f, aseguradora, nit }) => [
          numeroFactura(f.consecutivo),
          dia(f.emitidaEn),
          aseguradora,
          nit,
          f.periodoDesde,
          f.periodoHasta,
          f.estado,
          f.numeroRadicado,
          f.radicadaEn,
          pesos(f.total),
          pesos(f.valorPagado),
          pesos(f.glosa),
          f.pagadaEn,
        ]),
      );
      break;
    }
    case "honorarios": {
      const rows = await getHonorariosMes(mes);
      cuerpo = csv(
        ["Mes", "Profesional", "Especialidad", "Registro", "Atenciones", "Base facturada", "%", "Honorario", "Estado"],
        rows.map((r) => {
          const l = r.liquidacion?.h;
          return [
            mes,
            r.pro.nombre,
            r.especialidad,
            r.pro.registro,
            l?.atenciones ?? r.atenciones,
            pesos(l?.base ?? r.base),
            l?.porcentaje ?? r.pro.porcentajeHonorario,
            pesos(l?.monto ?? Math.round((r.base * r.pro.porcentajeHonorario) / 100)),
            !l ? "Sin liquidar" : l.egresoId ? "Pagado" : "Liquidado",
          ];
        }),
      );
      break;
    }
    default:
      return new Response("Reporte no encontrado", { status: 404 });
  }

  // Los reportes con datos de pacientes salen de la clínica: queda registrado quién los descargó.
  if (tipo === "pagos") await auditar(u, "exportar", { detalle: `Pagos ${mes}` });

  return new Response(cuerpo, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${tipo}-${mes}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
