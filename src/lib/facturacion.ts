import "server-only";
import { connection } from "next/server";
import { and, asc, desc, eq, gte, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { hoyISO, rangoDia } from "./fechas";
import { REGIMENES } from "./hc-legal";

const { aseguradoras, consultas, egresos, facturas, honorarios, organizacion, pacientes, pagos, profesionales, especialidades, servicios, sedes, turnos } = schema;

export const numeroFactura = (consecutivo: number) => `FEV-${String(consecutivo).padStart(6, "0")}`;

/** Inicio y fin (exclusivo) de un mes YYYY-MM en hora de Colombia. */
export function rangoMes(mes: string) {
  const [y, m] = mes.split("-").map(Number);
  const sig = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { inicio: rangoDia(`${mes}-01`).inicio, fin: rangoDia(`${sig}-01`).inicio, sig };
}

export const mesAnterior = (mes: string) => {
  const [y, m] = mes.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};

/** Filas de un db.execute (PGlite y Neon devuelven { rows }). */
export const filas = <T>(r: unknown) => ((r as { rows?: T[] }).rows ?? (r as T[])) as T[];

/** Lo que cada aseguradora debe y aún no se le ha facturado. */
export async function getPorFacturar() {
  await connection();
  return db
    .select({
      aseguradoraId: aseguradoras.id,
      aseguradora: aseguradoras.nombre,
      n: sql<number>`count(*)::int`,
      total: sql<number>`sum(${pagos.monto})::float`,
      desde: sql<string>`min(${pagos.fecha} at time zone 'America/Bogota')::date::text`,
      hasta: sql<string>`max(${pagos.fecha} at time zone 'America/Bogota')::date::text`,
    })
    .from(pagos)
    .innerJoin(aseguradoras, eq(pagos.aseguradoraId, aseguradoras.id))
    .where(and(eq(pagos.metodo, "seguro"), eq(pagos.estado, "pendiente"), isNull(pagos.facturaId)))
    .groupBy(aseguradoras.id, aseguradoras.nombre)
    .orderBy(asc(aseguradoras.nombre));
}

export async function listFacturas() {
  await connection();
  return db
    .select({
      f: facturas,
      aseguradora: aseguradoras.nombre,
      items: sql<number>`(select count(*)::int from ${pagos} where ${pagos.facturaId} = ${facturas.id})`,
    })
    .from(facturas)
    .innerJoin(aseguradoras, eq(facturas.aseguradoraId, aseguradoras.id))
    .orderBy(desc(facturas.consecutivo))
    .limit(100);
}

/** Cartera: lo radicado y no pagado, por antigüedad (las EPS suelen pagar a 30–90 días). */
export function edadCartera(radicadaEn: string | null) {
  if (!radicadaEn) return null;
  return Math.round((Date.parse(hoyISO()) - Date.parse(radicadaEn)) / 86_400_000);
}

export async function getFactura(id: number) {
  await connection();
  const [cab] = await db
    .select({ f: facturas, aseguradora: aseguradoras })
    .from(facturas)
    .innerJoin(aseguradoras, eq(facturas.aseguradoraId, aseguradoras.id))
    .where(eq(facturas.id, id));
  if (!cab) return null;
  const lineas = await db
    .select({
      p: pagos,
      paciente: sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`,
      documento: sql<string>`${pacientes.tipoDocumento} || ' ' || ${pacientes.documento}`,
      atencion: turnos.inicio,
      servicio: servicios.codigo,
      servicioNombre: servicios.nombre,
      profesional: profesionales.nombre,
      sede: sedes.nombre,
    })
    .from(pagos)
    .innerJoin(pacientes, eq(pagos.pacienteId, pacientes.id))
    .innerJoin(sedes, eq(pagos.sedeId, sedes.id))
    .leftJoin(turnos, eq(pagos.turnoId, turnos.id))
    .leftJoin(servicios, eq(turnos.servicioId, servicios.id))
    .leftJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
    .where(eq(pagos.facturaId, id))
    .orderBy(asc(pagos.fecha));
  return { ...cab, lineas };
}

/* ───────────── RIPS (JSON; estructura de la Res. 2275 de 2023, reemplazada por la 948 de 2026: falta contrastar sus anexos técnicos) ───────────── */

/** CIE-10 en RIPS: 4 caracteres sin punto, completando con X (I10 → I10X, J06.9 → J069). */
const cie4 = (c: string | null) => (c ? c.replace(".", "").toUpperCase().padEnd(4, "X").slice(0, 4) : null);
const fechaHora = (d: Date) => {
  const p = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota", dateStyle: "short", timeStyle: "short" }).format(d);
  return p.replace(",", "");
};

/**
 * Arma el RIPS de una factura: un usuario por paciente y, dentro, sus consultas y procedimientos
 * con el valor total del servicio y lo que pagó el paciente (cuota moderadora / copago).
 * Es la estructura base: antes de enviarlo, pásalo por el validador del Ministerio (MUV).
 */
export async function ripsDeFactura(id: number) {
  const fac = await getFactura(id);
  if (!fac) return null;
  return armarRips(numeroFactura(fac.f.consecutivo), fac.lineas.map((l) => l.p.turnoId).filter((x): x is number => x != null));
}

/**
 * RIPS de una factura electrónica del sector salud (una cita de un paciente particular). Si falta algo que no se puede
 * suponer, no arma el archivo: devuelve la lista de lo que hay que completar.
 */
export async function ripsDeFacturaElectronica(f: typeof schema.facturasElectronicas.$inferSelect) {
  if (!f.salud || !f.turnoId || !f.numero) return null;
  const [d] = await db
    .select({
      codigo: servicios.codigo,
      registro: profesionales.registro,
      nacimiento: pacientes.fechaNacimiento,
      sexo: pacientes.sexo,
      cie10: sql<string | null>`(select ${consultas.codigoCie10} from ${consultas} where ${consultas.turnoId} = ${turnos.id} order by ${consultas.fecha} desc limit 1)`,
    })
    .from(turnos)
    .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
    .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
    .leftJoin(servicios, eq(turnos.servicioId, servicios.id))
    .where(eq(turnos.id, f.turnoId));
  const [org] = await db.select().from(organizacion).limit(1);
  const falta = [
    !org?.nit && "El NIT, en Organización",
    !/^\d{12}$/.test(org?.codigoPrestador?.replace(/\D/g, "") ?? "") && "El código de prestador de 12 dígitos (con la sede), en Organización",
    !d?.cie10 && "El diagnóstico CIE-10, en la historia de esta cita",
    !/^\d{6}$/.test(d?.codigo ?? "") && "Un código CUPS de 6 dígitos en el servicio de la cita",
    !d?.registro?.replace(/\D/g, "") && "El registro del profesional",
    !d?.nacimiento && "La fecha de nacimiento del paciente",
    !d?.sexo && "El sexo del paciente",
  ].filter((x): x is string => !!x);
  if (falta.length) return { falta, rips: null };
  return { falta, rips: await armarRips(f.numero, [f.turnoId], Math.round(Number(f.total))) };
}

/** Con `particular` (lo facturado), el paciente paga todo: no hay cuota moderadora ni copago que informar. */
async function armarRips(numFactura: string, turnoIds: number[], particular: number | null = null) {
  const [org] = await db.select().from(organizacion).limit(1);

  const detalle = turnoIds.length
    ? await db
        .select({
          turnoId: turnos.id,
          inicio: turnos.inicio,
          paciente: pacientes,
          servicio: servicios.codigo,
          profesionalDoc: profesionales.registro,
          cie10: sql<string | null>`(select ${consultas.codigoCie10} from ${consultas} where ${consultas.turnoId} = ${turnos.id} order by ${consultas.fecha} desc limit 1)`,
          valorTotal: sql<number>`(select coalesce(sum(${pagos.monto}), 0)::float from ${pagos} where ${pagos.turnoId} = ${turnos.id} and ${pagos.estado} <> 'anulado')`,
          valorPaciente: sql<number>`(select coalesce(sum(${pagos.monto}), 0)::float from ${pagos} where ${pagos.turnoId} = ${turnos.id} and ${pagos.estado} <> 'anulado' and ${pagos.metodo} <> 'seguro')`,
        })
        .from(turnos)
        .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
        .leftJoin(servicios, eq(turnos.servicioId, servicios.id))
        .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
        .where(inArray(turnos.id, turnoIds))
        .orderBy(asc(turnos.inicio))
    : [];

  const porPaciente = new Map<number, typeof detalle>();
  for (const d of detalle) porPaciente.set(d.paciente.id, [...(porPaciente.get(d.paciente.id) ?? []), d]);

  let usuarioN = 0;
  return {
    // NIT sin dígito de verificación: "900.123.456-7" → "900123456".
    numDocumentoIdObligado: org?.nit?.split("-")[0].replace(/\D/g, "") ?? "",
    numFactura,
    tipoNota: null,
    numNota: null,
    usuarios: [...porPaciente.values()].map((atenciones) => {
      const p = atenciones[0].paciente;
      let consN = 0;
      let procN = 0;
      const item = (d: (typeof atenciones)[number]) => ({
        codPrestador: org?.codigoPrestador ?? "",
        fechaInicioAtencion: fechaHora(d.inicio),
        numAutorizacion: null,
        tipoDocumentoIdentificacion: "CC",
        numDocumentoIdentificacion: d.profesionalDoc?.replace(/\D/g, "") ?? "",
        codDiagnosticoPrincipal: cie4(d.cie10) ?? "Z000",
        vrServicio: particular ?? Math.round(d.valorTotal),
        conceptoRecaudo: particular == null && d.valorPaciente > 0 ? "02" : "05", // 02 = cuota moderadora/copago, 05 = no aplica
        valorPagoModerador: particular == null ? Math.round(d.valorPaciente) : 0,
        numFEVPagoModerador: null,
      });
      // Los códigos CUPS 89xxxx de "consulta" van en consultas; el resto (ej. 895100 electrocardiograma) en procedimientos.
      const esConsulta = (cod: string | null) => !!cod && /^890/.test(cod);
      return {
        tipoDocumentoIdentificacion: p.tipoDocumento,
        numDocumentoIdentificacion: p.documento,
        tipoUsuario: particular != null ? "12" : (REGIMENES.find((r) => r.v === p.regimen)?.rips ?? "01"), // sin dato: contributivo cotizante
        fechaNacimiento: p.fechaNacimiento,
        codSexo: p.sexo === "F" ? "F" : p.sexo === "M" ? "M" : "I",
        codPaisResidencia: "170",
        codMunicipioResidencia: p.municipioCodigo ?? "08001",
        codZonaTerritorialResidencia: p.zona === "rural" ? "02" : "01",
        incapacidad: "NO",
        consecutivo: ++usuarioN,
        codPaisOrigen: "170",
        servicios: {
          consultas: atenciones
            .filter((d) => esConsulta(d.servicio))
            .map((d) => ({
              ...item(d),
              codConsulta: d.servicio,
              modalidadGrupoServicioTecSal: "01", // intramural
              grupoServicios: "01", // consulta externa
              codServicio: 334,
              finalidadTecnologiaSalud: "15", // diagnóstico
              causaMotivoAtencion: "38", // enfermedad general
              tipoDiagnosticoPrincipal: "01", // impresión diagnóstica
              codDiagnosticoRelacionado1: null,
              codDiagnosticoRelacionado2: null,
              codDiagnosticoRelacionado3: null,
              consecutivo: ++consN,
            })),
          procedimientos: atenciones
            .filter((d) => !esConsulta(d.servicio))
            .map((d) => ({
              ...item(d),
              idMIPRES: null,
              codProcedimiento: d.servicio,
              viaIngresoServicioSalud: "01",
              modalidadGrupoServicioTecSal: "01",
              grupoServicios: "02", // apoyo diagnóstico
              codServicio: 706,
              finalidadTecnologiaSalud: "15",
              codDiagnosticoRelacionado: null,
              codComplicacion: null,
              consecutivo: ++procN,
            })),
        },
      };
    }),
  };
}

/* ───────────── Honorarios ───────────── */

/**
 * Para cada profesional: atenciones del mes (turnos atendidos) y la base = todo lo cobrado por ellas
 * (parte del paciente + parte de la EPS, sin anulados). Honorario = base × porcentaje.
 */
export async function getHonorariosMes(mes: string) {
  await connection();
  const { inicio, fin } = rangoMes(mes);
  const [calc, liquidados] = await Promise.all([
    db
      .select({
        pro: profesionales,
        especialidad: especialidades.nombre,
        atenciones: sql<number>`count(distinct ${turnos.id})::int`,
        // Lo cobrado por sus atenciones + la parte de cada sesión de paquete atendida (precio ÷ sesiones).
        base: sql<number>`(coalesce(sum(${pagos.monto}) filter (where ${pagos.estado} <> 'anulado'), 0)
          + coalesce((select sum(pv.precio / pv.sesiones) from ${turnos} t2 join packs_vendidos pv on pv.id = t2.pack_vendido_id
              where t2.profesional_id = ${profesionales.id} and t2.estado = 'atendido' and not pv.anulado
                and t2.inicio >= ${inicio.toISOString()} and t2.inicio < ${fin.toISOString()}), 0))::float`,
      })
      .from(profesionales)
      .innerJoin(especialidades, eq(profesionales.especialidadId, especialidades.id))
      .leftJoin(turnos, and(eq(turnos.profesionalId, profesionales.id), eq(turnos.estado, "atendido"), gte(turnos.inicio, inicio), lt(turnos.inicio, fin)))
      .leftJoin(pagos, eq(pagos.turnoId, turnos.id))
      .where(eq(profesionales.activo, true))
      .groupBy(profesionales.id, especialidades.nombre)
      .orderBy(asc(profesionales.nombre)),
    db
      .select({ h: honorarios, pagadoEn: egresos.fecha, anulado: egresos.anulado })
      .from(honorarios)
      .leftJoin(egresos, eq(honorarios.egresoId, egresos.id))
      .where(eq(honorarios.mes, mes)),
  ]);
  return calc.map((c) => ({ ...c, liquidacion: liquidados.find((l) => l.h.profesionalId === c.pro.id) ?? null }));
}

/** Facturas emitidas en un mes (para exportar). */
export async function facturasDelMes(mes: string) {
  const { inicio, fin } = rangoMes(mes);
  return db
    .select({ f: facturas, aseguradora: aseguradoras.nombre, nit: aseguradoras.nit })
    .from(facturas)
    .innerJoin(aseguradoras, eq(facturas.aseguradoraId, aseguradoras.id))
    .where(and(gte(facturas.emitidaEn, inicio), lt(facturas.emitidaEn, fin), ne(facturas.estado, "anulada")))
    .orderBy(asc(facturas.consecutivo));
}
