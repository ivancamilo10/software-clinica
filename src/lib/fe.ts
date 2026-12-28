import "server-only";
import { randomBytes } from "node:crypto";
import { connection } from "next/server";
import { and, asc, desc, eq, gte, ilike, inArray, lt, ne, or, sql } from "drizzle-orm";
import QRCode from "qrcode";
import { db, schema } from "@/db";
import type { FacturaElectronica, FeItem } from "@/db/schema";
import { guardarDocumento } from "./almacen";
import { encolar, encolarYEnviar } from "./cola";
import { leerConfig } from "./configuracion";
import { fmtFechaHora, fmtMoneda, horaHHMM, hoyISO, rangoDia } from "./fechas";
import { calcularFactura, CONSUMIDOR_FINAL, prestadorFactura, type LineaFactura } from "./fe-calculo";
import { buscarEmitida, descargarArchivos, emitirEnFactus, RechazoFactus, type Emision, type SaludFactus } from "./factus";
import { ErrorServicio, modo } from "./modos";
import { Documento } from "./pdf";
import { normalizarCelular } from "./telefono";
import { tarifaVigente } from "./tarifas";
import { registrarUso } from "./uso";

const { facturasElectronicas: fe, feItems, feEventos, feRangos, pacientes, pagos, servicios, turnos, ventasProductos, movimientosInventario, productos } = schema;

export const ESTADOS_FE = {
  borrador: { l: "Borrador", cls: "bg-well text-ink" },
  enviada: { l: "Enviada, esperando a la DIAN", cls: "bg-sky-50 text-sky-800" },
  aceptada: { l: "Aceptada por la DIAN", cls: "bg-emerald-50 text-emerald-700" },
  rechazada: { l: "Rechazada", cls: "bg-rose-50 text-danger" },
  anulada: { l: "Anulada", cls: "bg-well text-muted" },
} as const;

export type Cliente = { tipoDoc: string; documento: string; dv?: string | null; nombre: string; email?: string | null; telefono?: string | null; direccion?: string | null; municipio?: string | null };
type Nueva = { sedeId: number; pacienteId?: number | null; turnoId?: number | null; ventaId?: number | null; cliente: Cliente; metodoPago: string; venceEn?: string | null; observacion?: string | null; salud?: boolean; lineas: LineaFactura[]; creadoPor: number };

const evento = (facturaId: number, estado: string, detalle: string | null, usuarioId: number | null) => db.insert(feEventos).values({ facturaId, estado, detalle, usuarioId });

const montos = (c: ReturnType<typeof calcularFactura>) => ({ descuento: c.descuento.toFixed(2), subtotal: c.subtotal.toFixed(2), iva: c.iva.toFixed(2), total: c.total.toFixed(2) });
const filasDe = (facturaId: number, c: ReturnType<typeof calcularFactura>) =>
  c.items.map((i) => ({
    facturaId,
    codigo: i.codigo.slice(0, 40),
    descripcion: i.descripcion.slice(0, 200),
    cantidad: i.cantidad,
    precioUnitario: i.precioUnitario.toFixed(2),
    descuentoPct: (i.descuentoPct ?? 0).toFixed(2),
    ivaPct: i.ivaPct,
    excluido: i.excluido,
    subtotal: i.subtotal.toFixed(2),
    iva: i.iva.toFixed(2),
    total: i.total.toFixed(2),
  }));

export async function crearFacturaElectronica(n: Nueva) {
  if (!n.lineas.length) throw new ErrorServicio("Agrega al menos una línea a la factura.");
  const c = calcularFactura(n.lineas);
  if (c.total <= 0) throw new ErrorServicio("El total de la factura debe ser mayor que cero.");
  return db.transaction(async (tx) => {
    const [f] = await tx
      .insert(fe)
      .values({
        referencia: `AG-${hoyISO().replace(/-/g, "")}-${randomBytes(4).toString("hex").toUpperCase()}`,
        sedeId: n.sedeId,
        pacienteId: n.pacienteId ?? null,
        turnoId: n.turnoId ?? null,
        ventaId: n.ventaId ?? null,
        salud: n.salud ?? false,
        clienteTipoDoc: n.cliente.tipoDoc,
        clienteDocumento: n.cliente.documento,
        clienteDv: n.cliente.dv || null,
        clienteNombre: n.cliente.nombre,
        clienteEmail: n.cliente.email || null,
        clienteTelefono: n.cliente.telefono || null,
        clienteDireccion: n.cliente.direccion || null,
        clienteMunicipio: n.cliente.municipio || null,
        metodoPago: n.metodoPago,
        venceEn: n.venceEn || null,
        observacion: n.observacion || null,
        ...montos(c),
        creadoPor: n.creadoPor,
      })
      .onConflictDoNothing()
      .returning();
    if (!f) throw new ErrorServicio("Esa cita o venta ya tiene una factura electrónica.");
    await tx.insert(feItems).values(filasDe(f.id, c));
    await tx.insert(feEventos).values({ facturaId: f.id, estado: "borrador", detalle: `Creada por ${fmtMoneda(c.total)}${n.salud ? ", sector salud" : ""}`, usuarioId: n.creadoPor });
    return f.id;
  });
}

type Cambios = Partial<Pick<typeof fe.$inferInsert, "clienteTipoDoc" | "clienteDocumento" | "clienteDv" | "clienteNombre" | "clienteEmail" | "clienteTelefono" | "clienteDireccion" | "clienteMunicipio" | "metodoPago" | "venceEn" | "observacion">>;

/** Cambia el cliente y las líneas de una factura que aún no es válida ante la DIAN. */
export async function cambiarFactura(id: number, datos: Cambios, lineas: LineaFactura[], usuarioId: number) {
  if (!lineas.length) throw new ErrorServicio("Agrega al menos una línea a la factura.");
  const c = calcularFactura(lineas);
  if (c.total <= 0) throw new ErrorServicio("El total de la factura debe ser mayor que cero.");
  const vacios = { clienteEmail: null, clienteTelefono: null, clienteDireccion: null, clienteMunicipio: null, venceEn: null, observacion: null };
  await db.transaction(async (tx) => {
    const [ok] = await tx.update(fe).set({ ...vacios, ...datos, ...montos(c), estado: "borrador", errores: null }).where(and(eq(fe.id, id), inArray(fe.estado, ["borrador", "rechazada"]))).returning({ id: fe.id });
    if (!ok) throw new ErrorServicio("Una factura enviada o aceptada no se modifica.");
    await tx.delete(feItems).where(eq(feItems.facturaId, id));
    await tx.insert(feItems).values(filasDe(id, c));
    await tx.insert(feEventos).values({ facturaId: id, estado: "corregida", detalle: `Editada, por ${fmtMoneda(c.total)}`, usuarioId });
  });
}

export const clienteDePaciente = (p: typeof pacientes.$inferSelect): Cliente => ({
  tipoDoc: p.tipoDocumento,
  documento: p.documento,
  nombre: `${p.nombres} ${p.apellidos}`,
  email: p.email,
  telefono: p.telefonoWhatsapp ?? p.telefono,
  direccion: p.direccion,
  municipio: p.municipioCodigo,
});

/** Por qué esta cita no puede ir en una factura del sector salud (null = sí puede). Cubre pacientes particulares, sin aseguradora. */
export async function impideSalud(turnoId: number, lineas: LineaFactura[]) {
  const [org] = await db.select({ codigo: schema.organizacion.codigoPrestador }).from(schema.organizacion).limit(1);
  if (!prestadorFactura(org?.codigo)) return "Falta el código de prestador (REPS), de 10 o 12 dígitos, en Organización.";
  if (lineas.some((l) => !l.excluido)) return "La factura de salud sólo lleva servicios excluidos de IVA. Lo que tenga IVA va en una factura libre aparte.";
  const [seguro] = await db.select({ id: pagos.id }).from(pagos).where(and(eq(pagos.turnoId, turnoId), eq(pagos.metodo, "seguro"), sql`${pagos.estado} <> 'anulado'`)).limit(1);
  return seguro ? "Esta cita tiene un registro histórico de pago a terceros y no se puede facturar como atención particular." : null;
}

async function datosSalud(f: FacturaElectronica): Promise<SaludFactus | null> {
  if (!f.salud) return null;
  const [org] = await db.select({ codigo: schema.organizacion.codigoPrestador }).from(schema.organizacion).limit(1);
  const [t] = await db.select({ t: turnos, p: pacientes }).from(turnos).innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id)).where(eq(turnos.id, f.turnoId ?? 0));
  const prestador = prestadorFactura(org?.codigo);
  if (!prestador || !t) throw new ErrorServicio(t ? "Falta el código de prestador (REPS), de 10 o 12 dígitos, en Organización." : "La factura de salud necesita la cita atendida.");
  const dia = hoyISO(t.t.inicio);
  const fin = new Date(t.t.inicio.getTime() + t.t.duracion * 60_000);
  return { prestador, dia, horaInicio: `${horaHHMM(t.t.inicio)}:00`, horaFin: hoyISO(fin) === dia ? `${horaHHMM(fin)}:00` : "23:59:59", paciente: { tipoDoc: t.p.tipoDocumento, documento: t.p.documento, nombres: t.p.nombres, apellidos: t.p.apellidos } };
}

/** Líneas y cliente sugeridos para facturar una cita atendida: lo que ya se cobró, o la tarifa vigente. */
export async function borradorDesdeTurno(turnoId: number) {
  const [t] = await db
    .select({ t: turnos, p: pacientes, s: servicios })
    .from(turnos)
    .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
    .leftJoin(servicios, eq(turnos.servicioId, servicios.id))
    .where(eq(turnos.id, turnoId));
  if (!t) return null;
  const cobros = await db.select().from(pagos).where(and(eq(pagos.turnoId, turnoId), eq(pagos.estado, "pagado"), sql`${pagos.metodo} <> 'seguro'`));
  const cobrado = cobros.reduce((a, x) => a + Number(x.monto), 0);
  const tarifa = t.s ? await tarifaVigente(t.s.id, null, hoyISO(t.t.inicio)) : null;
  const iva = t.s?.ivaPorcentaje ?? 0;
  return {
    sedeId: t.t.sedeId,
    paciente: t.p,
    cliente: clienteDePaciente(t.p),
    metodoPago: cobros.find((c) => c.metodo !== "saldo")?.metodo ?? (cobros.length ? "transferencia" : "efectivo"),
    lineas: [{ codigo: t.s?.codigo ?? "SERV", descripcion: t.s?.nombre ?? "Atención en salud", cantidad: 1, precioUnitario: cobrado || Number(tarifa?.precio ?? 0), descuentoPct: 0, ivaPct: iva, excluido: iva === 0 }] as LineaFactura[],
  };
}

export async function borradorDesdeVenta(ventaId: number) {
  const [v] = await db.select().from(ventasProductos).where(and(eq(ventasProductos.id, ventaId), eq(ventasProductos.anulada, false)));
  if (!v) return null;
  const lineas = await db
    .select({ m: movimientosInventario, p: productos })
    .from(movimientosInventario)
    .innerJoin(productos, eq(movimientosInventario.productoId, productos.id))
    .where(and(eq(movimientosInventario.ventaId, ventaId), eq(movimientosInventario.tipo, "venta")));
  return {
    sedeId: v.sedeId,
    paciente: null,
    cliente: { ...CONSUMIDOR_FINAL, nombre: v.cliente || CONSUMIDOR_FINAL.nombre } as Cliente,
    metodoPago: v.metodo as string,
    lineas: lineas.map(({ m, p }) => ({ codigo: p.codigo || `P${p.id}`, descripcion: p.nombre, cantidad: -m.cantidad, precioUnitario: Number(m.precioUnitario ?? p.precio), descuentoPct: 0, ivaPct: p.exentoIva ? 0 : p.ivaPorcentaje, excluido: p.exentoIva })) as LineaFactura[],
  };
}

/**
 * Factura con la imagen y los datos de quien factura. En pruebas es la que se guarda (el ambiente de Factus sólo sabe
 * imprimir con los suyos); en producción vale el PDF oficial de Factus y ésta queda de respaldo si aún no lo entregó.
 */
async function pdfFactura(f: FacturaElectronica, items: FeItem[], e: Emision, rango: Pick<typeof feRangos.$inferSelect, "resolucion" | "prefijo" | "desde" | "hasta" | "vigenteHasta">) {
  const em = await leerConfig("emisor");
  const doc = await Documento.crear({
    titulo: "Factura electrónica de venta",
    subtitulo: `${fmtFechaHora(new Date())} · Resolución DIAN ${rango.resolucion ?? "sin dato"}, prefijo ${rango.prefijo}, del ${rango.desde} al ${rango.hasta}${rango.vigenteHasta ? `, vigente hasta ${rango.vigenteHasta}` : ""}${e.simulada ? " (de prueba)" : ""}`,
    logo: true,
    identidad: [`No. ${e.numero}`, fmtFechaHora(new Date())],
    encabezado: [em.razonSocial || "Dra. Angélica Gnecco", em.nit && `NIT ${em.nit}-${em.dv}`, em.direccion, em.telefono && `Tel. ${em.telefono.replace(/\s/g, "")}`, em.email, em.responsabilidad],
  });
  if (e.simulada) doc.aviso("DOCUMENTO DE PRUEBA: sin validez fiscal ante la DIAN.");
  if (f.salud) doc.nota("Factura del sector salud: operación SS-SinAporte, cobertura particular, pago por evento.");
  doc.seccion("Cliente").ficha([
    ["Nombre o razón social", f.clienteNombre],
    ["Documento", `${f.clienteTipoDoc} ${f.clienteDocumento}${f.clienteDv ? `-${f.clienteDv}` : ""}`],
    ["Teléfono", f.clienteTelefono],
    ["Dirección", f.clienteDireccion],
    ["Correo", f.clienteEmail],
    ["Pago", `${f.venceEn ? `Crédito, vence ${f.venceEn}` : "Contado"}, ${f.metodoPago}`],
  ]);
  doc.seccion("Detalle").tabla(
    ["Código", "Descripción", "Cant.", "Precio con IVA", "Desc.", "IVA", "Total"],
    items.map((i) => [i.codigo, i.descripcion, i.cantidad, fmtMoneda(i.precioUnitario), Number(i.descuentoPct) ? `${Number(i.descuentoPct)}%` : "", i.excluido ? "Excluido" : `${i.ivaPct}%`, fmtMoneda(i.total)]),
    [12, 36, 8, 18, 9, 12, 16],
    [2, 3, 4, 5, 6],
  );
  await doc.cierre({
    qr: e.qr ? await QRCode.toDataURL(e.qr, { margin: 1, width: 300 }) : null,
    cifras: [["Subtotal sin IVA", fmtMoneda(f.subtotal)], ...(Number(f.descuento) ? [["Descuento aplicado", fmtMoneda(f.descuento)] as [string, string]] : []), ["IVA", fmtMoneda(f.iva)]],
    total: fmtMoneda(f.total),
  });
  if (f.observacion) doc.dato("Observaciones", f.observacion);
  doc.nota(`CUFE: ${e.cufe}`);
  return doc.terminar(`${e.numero} · Generada por el software de la consulta${e.simulada ? " · Documento de prueba" : ""}`);
}

/**
 * Emite (o reintenta) una factura. Guarda número, CUFE, QR, PDF y XML. Los rechazos quedan con sus reglas para corregir;
 * si Factus no responde, la factura queda "enviada" y la cola la reintenta sin duplicarla.
 */
export async function emitirFactura(id: number, usuarioId: number | null): Promise<void> {
  const [f] = await db.select().from(fe).where(eq(fe.id, id));
  if (!f) throw new ErrorServicio("Factura no encontrada.");
  if (f.estado === "aceptada") return;
  if (f.estado === "anulada") throw new ErrorServicio("La factura está anulada.");
  const items = await db.select().from(feItems).where(eq(feItems.facturaId, id)).orderBy(asc(feItems.id));
  const reintento = f.estado === "enviada";
  const [reservada] = await db.update(fe).set({ estado: "enviada", errores: null }).where(and(eq(fe.id, id), eq(fe.estado, f.estado))).returning({ id: fe.id });
  if (!reservada) throw new ErrorServicio("Otra persona ya está emitiendo esta factura.");

  try {
    const [rango] = await db.select().from(feRangos).where(eq(feRangos.activo, true)).orderBy(desc(feRangos.id)).limit(1);
    if (!rango) throw new ErrorServicio("No hay un rango de numeración activo. Sincronízalo en Factura electrónica → Configuración.");
    if (rango.vigenteHasta && rango.vigenteHasta < hoyISO()) throw new ErrorServicio(`El rango ${rango.prefijo} venció el ${rango.vigenteHasta}. Solicita uno nuevo a la DIAN.`);
    if (rango.siguiente > rango.hasta) throw new ErrorServicio(`El rango ${rango.prefijo} se agotó. Solicita uno nuevo a la DIAN.`);
    const salud = await datosSalud(f);
    // El consecutivo se toma de forma atómica: dos facturas a la vez nunca comparten número.
    const [tomado] = await db.update(feRangos).set({ siguiente: sql`${feRangos.siguiente} + 1` }).where(eq(feRangos.id, rango.id)).returning({ siguiente: feRangos.siguiente });
    const e = (reintento ? await buscarEmitida(f.referencia) : null) ?? (await emitirEnFactus(f, items, { ...rango, siguiente: tomado.siguiente - 1 }, salud));

    const comunes = { pacienteId: f.pacienteId, referenciaId: f.id, creadoPor: usuarioId };
    const pdfId = await guardarDocumento({ ...comunes, tipo: "factura_pdf", nombre: `${e.numero}.pdf`, mime: "application/pdf", datos: (!e.simulada && e.pdf) || (await pdfFactura(f, items, e, rango)) });
    const xmlId = e.xml ? await guardarDocumento({ ...comunes, tipo: "factura_xml", nombre: `${e.numero}.xml`, mime: "application/xml", datos: e.xml }) : null;
    await db.update(fe).set({ estado: "aceptada", numero: e.numero, cufe: e.cufe, qr: e.qr, pdfId, xmlId, rangoId: rango.id, simulada: e.simulada, validadaEn: new Date() }).where(eq(fe.id, id));
    await evento(id, "aceptada", `Número ${e.numero}${e.simulada ? " (simulación)" : ""}`, usuarioId);
    if (e.total != null && Math.abs(e.total - Number(f.total)) > 1) await evento(id, "advertencia", `Factus liquidó ${fmtMoneda(e.total)} y el sistema ${fmtMoneda(f.total)}: revisa el IVA de los ítems.`, usuarioId);
    await registrarUso({ servicio: "factus", modulo: "facturacion", operacion: "factura", simulado: e.simulada, usuarioId, pacienteId: f.pacienteId, referencia: e.numero });
  } catch (e) {
    if (e instanceof RechazoFactus) {
      await db.update(fe).set({ estado: "rechazada", errores: e.reglas.join("\n") }).where(eq(fe.id, id));
      await evento(id, "rechazada", e.reglas.join("\n"), usuarioId);
    } else if (e instanceof ErrorServicio && !e.reintentable) {
      await db.update(fe).set({ estado: "borrador", errores: e.message }).where(eq(fe.id, id));
      await evento(id, "error", e.message, usuarioId);
    } else {
      const m = e instanceof ErrorServicio ? e.message : "Error inesperado al emitir. Se reintentará.";
      await db.update(fe).set({ errores: m }).where(eq(fe.id, id));
      await evento(id, "error", m, usuarioId);
      if (usuarioId !== null) await encolar(`factus-${id}-${Date.now()}`, { tipo: "factus", facturaId: id });
      if (!(e instanceof ErrorServicio)) console.error("Factus:", e);
      throw new ErrorServicio(m, true);
    }
    throw e;
  }
  // Reenvío automático al paciente. Si WhatsApp falla, la factura sigue siendo válida: queda en cola.
  if ((await leerConfig("emisor")).reenvioAutomatico && modo("whatsapp") !== "sin_configurar") await reenviarFactura(id, usuarioId, "auto").catch(() => undefined);
}

export async function reenviarFactura(id: number, usuarioId: number | null, clave = String(Date.now())) {
  const [f] = await db.select().from(fe).where(eq(fe.id, id));
  if (!f?.pdfId || f.estado !== "aceptada") return { error: "Sólo se envía una factura aceptada." };
  if (f.simulada && modo("whatsapp") === "real") return { error: "Es una factura de prueba, sin validez: no se envía al paciente." };
  const telefono = normalizarCelular(f.clienteTelefono);
  if (!telefono) return { error: "El cliente no tiene un celular válido." };
  const r = await encolarYEnviar(`fe-wa-${id}-${clave}`, { tipo: "wa_documento", telefono, pacienteId: f.pacienteId, documentoId: f.pdfId, modulo: "facturacion", texto: `Hola, te enviamos tu factura electrónica ${f.numero} por ${fmtMoneda(f.total)}. Gracias por tu confianza.` });
  if (!r.error) {
    await db.update(fe).set({ enviadaPacienteEn: new Date() }).where(eq(fe.id, id));
    await evento(id, "reenvio", `Enviada por WhatsApp a ${telefono}`, usuarioId);
  }
  return { error: r.error };
}

/** Pide de nuevo el PDF y el XML oficiales (si Factus aún no los tenía listos al emitir). */
export async function completarArchivos(id: number, usuarioId: number) {
  const [f] = await db.select().from(fe).where(eq(fe.id, id));
  if (!f?.numero || f.simulada) return;
  const { pdf, xml } = await descargarArchivos(f.numero);
  const comunes = { pacienteId: f.pacienteId, referenciaId: f.id, creadoPor: usuarioId };
  await db
    .update(fe)
    .set({
      ...(pdf && { pdfId: await guardarDocumento({ ...comunes, tipo: "factura_pdf", nombre: `${f.numero}.pdf`, mime: "application/pdf", datos: pdf }) }),
      ...(xml && { xmlId: await guardarDocumento({ ...comunes, tipo: "factura_xml", nombre: `${f.numero}.xml`, mime: "application/xml", datos: xml }) }),
    })
    .where(eq(fe.id, id));
  await evento(id, "archivos", "PDF y XML oficiales actualizados", usuarioId);
}

/* ───────────── Factura de ejemplo ───────────── */

/** Muestra de cómo queda una factura. No está en la base: no suma, no gasta numeración ni llega a Factus. */
export function facturaDeEjemplo() {
  const c = calcularFactura([
    { codigo: "CONS", descripcion: "Consulta dermatológica", cantidad: 1, precioUnitario: 200_000, descuentoPct: 0, ivaPct: 0, excluido: true },
    { codigo: "LIMP", descripcion: "Limpieza facial profunda", cantidad: 1, precioUnitario: 178_500, descuentoPct: 0, ivaPct: 19, excluido: false },
    { codigo: "SOLAR", descripcion: "Protector solar FPS 50", cantidad: 2, precioUnitario: 95_200, descuentoPct: 10, ivaPct: 19, excluido: false },
  ]);
  const ahora = new Date();
  const f: FacturaElectronica = {
    id: 0, referencia: "EJEMPLO", sedeId: 0, pacienteId: null, turnoId: null, ventaId: null, rangoId: null, estado: "aceptada", salud: false,
    clienteTipoDoc: "CC", clienteDocumento: "1000000000", clienteDv: null, clienteNombre: "Paciente De Ejemplo", clienteEmail: "paciente@example.com", clienteTelefono: "300 000 0000", clienteDireccion: "Calle 1 # 2-3, Barranquilla", clienteMunicipio: "08001",
    metodoPago: "tarjeta", venceEn: null, observacion: "Factura de ejemplo con datos inventados.", ...montos(c),
    numero: "EJEMPLO-1", cufe: "Aquí va el código único que asigna la DIAN", qr: "Factura de ejemplo, sin validez ante la DIAN", pdfId: null, xmlId: null, errores: null, simulada: true,
    creadoPor: null, creadoEn: ahora, validadaEn: ahora, enviadaPacienteEn: null,
  };
  return { f, items: filasDe(0, c).map((x, i): FeItem => ({ ...x, id: i + 1 })), eventos: [] };
}

export function pdfDeEjemplo() {
  const { f, items } = facturaDeEjemplo();
  return pdfFactura(f, items, { numero: f.numero!, cufe: f.cufe!, qr: f.qr!, total: null, simulada: true, pdf: null, xml: null }, { resolucion: null, prefijo: "EJEMPLO", desde: 1, hasta: 1000, vigenteHasta: null });
}

/** El ejemplo se muestra hasta que haya una factura con validez. */
export async function mostrarEjemplo() {
  await connection();
  const [real] = await db.select({ id: fe.id }).from(fe).where(and(eq(fe.estado, "aceptada"), eq(fe.simulada, false))).limit(1);
  return !real;
}

/* ───────────── Consultas ───────────── */

export const POR_PAGINA = 25;

export async function listFacturasElectronicas(o: { estado?: string; q?: string; pagina?: number } = {}) {
  await connection();
  const cond = and(
    o.estado && o.estado in ESTADOS_FE ? eq(fe.estado, o.estado) : ne(fe.estado, "anulada"),
    o.q ? or(ilike(fe.clienteNombre, `%${o.q}%`), ilike(fe.clienteDocumento, `%${o.q}%`), ilike(fe.numero, `%${o.q}%`)) : undefined,
  );
  const inicioMes = rangoDia(`${hoyISO().slice(0, 7)}-01`).inicio;
  const [lista, [{ n }], [mes]] = await Promise.all([
    db.select().from(fe).where(cond).orderBy(desc(fe.id)).limit(POR_PAGINA).offset(((o.pagina ?? 1) - 1) * POR_PAGINA),
    db.select({ n: sql<number>`count(*)::int` }).from(fe).where(cond),
    db
      .select({
        emitido: sql<number>`coalesce(sum(${fe.total}) filter (where ${fe.estado} = 'aceptada'), 0)::float`,
        aceptadas: sql<number>`count(*) filter (where ${fe.estado} = 'aceptada')::int`,
        porResolver: sql<number>`count(*) filter (where ${fe.estado} in ('rechazada', 'enviada', 'borrador'))::int`,
      })
      .from(fe)
      .where(gte(fe.creadoEn, inicioMes)),
  ]);
  return { lista, total: n, mes };
}

/** Atenciones y ventas recientes que todavía no tienen factura electrónica. */
export async function porFacturarElectronicamente(sedeId: number) {
  await connection();
  const desde = new Date(Date.now() - 15 * 86_400_000);
  const [citas, ventas] = await Promise.all([
    db
      .select({ id: turnos.id, inicio: turnos.inicio, paciente: sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`, servicio: servicios.nombre })
      .from(turnos)
      .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
      .leftJoin(servicios, eq(turnos.servicioId, servicios.id))
      .where(and(eq(turnos.sedeId, sedeId), eq(turnos.estado, "atendido"), gte(turnos.inicio, desde), lt(turnos.inicio, new Date()), sql`${turnos.packVendidoId} is null`, sql`not exists (select 1 from facturas_electronicas f where f.turno_id = ${turnos.id} and f.estado <> 'anulada')`))
      .orderBy(desc(turnos.inicio))
      .limit(12),
    db
      .select({ id: ventasProductos.id, fecha: ventasProductos.fecha, cliente: ventasProductos.cliente, total: ventasProductos.total })
      .from(ventasProductos)
      .where(and(eq(ventasProductos.sedeId, sedeId), eq(ventasProductos.anulada, false), gte(ventasProductos.fecha, desde), sql`not exists (select 1 from facturas_electronicas f where f.venta_id = ${ventasProductos.id} and f.estado <> 'anulada')`))
      .orderBy(desc(ventasProductos.fecha))
      .limit(12),
  ]);
  return { citas, ventas };
}

export async function getFacturaElectronica(id: number) {
  await connection();
  const [f] = await db.select().from(fe).where(eq(fe.id, id));
  if (!f) return null;
  const [items, eventos] = await Promise.all([
    db.select().from(feItems).where(eq(feItems.facturaId, id)).orderBy(asc(feItems.id)),
    db.select({ e: feEventos, usuario: schema.usuarios.nombre }).from(feEventos).leftJoin(schema.usuarios, eq(feEventos.usuarioId, schema.usuarios.id)).where(eq(feEventos.facturaId, id)).orderBy(desc(feEventos.id)),
  ]);
  return { f, items, eventos };
}

export async function facturasDePaciente(pacienteId: number) {
  await connection();
  return db.select().from(fe).where(and(eq(fe.pacienteId, pacienteId), inArray(fe.estado, ["aceptada", "enviada", "rechazada", "borrador"]))).orderBy(desc(fe.id)).limit(20);
}
