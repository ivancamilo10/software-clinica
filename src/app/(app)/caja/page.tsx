import { connection } from "next/server";
import Link from "next/link";
import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { ArrowLeft, ArrowRight, Banknote, CreditCard, History, Landmark, Lock, LockOpen, ShieldCheck, TrendingDown, Wallet } from "@/components/iconos";
import { getCajaAbierta, getEgresosMes, resumenCaja } from "@/lib/caja";
import { abrirCaja, anularEgreso, registrarEgreso } from "@/lib/caja-actions";
import { CATEGORIAS_EGRESO } from "@/lib/arqueo";
import { puede } from "@/lib/permisos";
import { getCaja, getPorCobrar } from "@/lib/queries";
import { BuscadorPaciente } from "@/components/buscador-paciente";
import { crearPago, marcarPagado } from "@/lib/actions";
import { cobrarTurno } from "@/lib/convenios-actions";
import { liquidar, servicioPorDefecto } from "@/lib/tarifas";
import { Empty, Field, Cifra, PageHeader } from "@/components/ui";
import { Desplegable } from "@/components/ui/desplegable";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { fmtFecha, fmtMoneda, horaHHMM, hoyISO } from "@/lib/fechas";

export const metadata: Metadata = { title: "Caja" };

const METODOS = {
  efectivo: { label: "Efectivo", icon: Banknote },
  tarjeta: { label: "Tarjeta", icon: CreditCard },
  transferencia: { label: "Transferencia", icon: Landmark },
  seguro: { label: "Aseguradora", icon: ShieldCheck },
  saldo: { label: "Saldo a favor", icon: Wallet },
} as const;

function mover(mes: string, delta: number) {
  const [y, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

export default async function CajaPage({ searchParams }: PageProps<"/caja">) {
  await connection(); // la fecha de "hoy" se calcula por request
  const u = await requerir("caja");
  const sede = await requerirSede();
  const sp = await searchParams;
  const verIngresos = puede(u.rol, "verIngresos");
  // Sin permiso de ingresos sólo se trabaja el día: ni meses anteriores ni sumas.
  const mes = verIngresos && typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : hoyISO().slice(0, 7);
  const [{ movimientos, cobrado, pendiente, productos, anterior }, turnosSinCobro, abierta, gastos] = await Promise.all([
    getCaja(mes, sede.id),
    getPorCobrar(sede.id),
    getCajaAbierta(sede.id),
    getEgresosMes(mes, sede.id),
  ]);
  const esHoy = (d: Date) => hoyISO(d) === hoyISO();
  const visibles = verIngresos ? movimientos : movimientos.filter((m) => m.estado === "pendiente" || esHoy(m.fecha));
  const egresosVisibles = verIngresos ? gastos.lista : gastos.lista.filter(({ e }) => esHoy(e.fecha));
  const resumen = abierta ? await resumenCaja(abierta.c.id) : null;
  const ok = typeof sp.ok === "string" ? { abierta: "Caja abierta.", egreso: "Egreso registrado." }[sp.ok] : undefined;
  // Liquidación de cada turno con el tarifario vigente el día del turno.
  const porCobrar = await Promise.all(
    turnosSinCobro.map(async (t) => {
      const servicioId = t.servicioId ?? (await servicioPorDefecto(t.especialidadId));
      return { t, liq: servicioId ? await liquidar(servicioId, t.pacienteId, hoyISO(t.inicio)) : { error: "Sin servicio para cobrar." } };
    }),
  );
  const nombreMes = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${mes}-15T00:00:00Z`));

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-8">
        <PageHeader
          title="Caja"
          subtitle={`Cobros de consultas, pagos de aseguradoras y saldos pendientes · ${sede.nombre}`}
          action={
            verIngresos && <div className="flex items-center gap-1 rounded-full bg-card p-1 shadow-[var(--shadow-soft)]">
              <Link href={`/caja?mes=${mover(mes, -1)}`} className="grid size-8 place-items-center rounded-full hover:bg-well" aria-label="Mes anterior">
                <ArrowLeft size={15} />
              </Link>
              <span className="min-w-36 text-center text-sm font-medium first-letter:uppercase">{nombreMes}</span>
              <Link href={`/caja?mes=${mover(mes, 1)}`} className="grid size-8 place-items-center rounded-full hover:bg-well" aria-label="Mes siguiente">
                <ArrowRight size={15} />
              </Link>
            </div>
          }
        />

        {ok && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">{ok}</p>}

        {/* Estado de la caja del día */}
        {abierta && resumen ? (
          <section className="card flex flex-wrap items-center gap-5 p-5">
            <span className="icon-tile" data-tone="brand">
              <LockOpen size={18} />
            </span>
            <div className="min-w-48 flex-1">
              <h2 className="font-semibold">Caja abierta</h2>
              <p className="text-xs text-muted">
                Desde {fmtFecha(abierta.c.abiertaEn)} {horaHHMM(abierta.c.abiertaEn)} · {abierta.abrio} · base {fmtMoneda(resumen.base)} {verIngresos && resumen.totalProductos > 0 && ` · incluye ${fmtMoneda(resumen.totalProductos)} en productos`}
              </p>
            </div>
            {verIngresos && <dl className="flex flex-wrap gap-5 text-xs">
              {(["efectivo", "tarjeta", "transferencia"] as const).map((m) => (
                <div key={m}>
                  <dt className="text-muted">{METODOS[m].label}</dt>
                  <dd className="text-sm font-bold tabular-nums">{fmtMoneda(resumen.porMetodo.find((p) => p.metodo === m)?.total ?? 0)}</dd>
                </div>
              ))}
              <div>
                <dt className="text-muted">Egresos en efectivo</dt>
                <dd className="text-sm font-bold tabular-nums text-danger">−{fmtMoneda(resumen.egresosEfectivo)}</dd>
              </div>
              <div>
                <dt className="text-muted">Efectivo esperado</dt>
                <dd className="text-sm font-bold tabular-nums text-brand">{fmtMoneda(resumen.efectivoEsperado)}</dd>
              </div>
            </dl>}
            <Link href="/caja/cierre" className="btn-primary">
              <Lock size={15} /> Arqueo y cierre
            </Link>
          </section>
        ) : (
          <section className="card flex flex-wrap items-center gap-5 p-5">
            <span className="icon-tile">
              <Lock size={18} />
            </span>
            <div className="min-w-48 flex-1">
              <h2 className="font-semibold">Caja cerrada</h2>
              <p className="text-xs text-muted">Ábrela con la base en efectivo para dar cambio. Sin caja abierta no se recibe ni se paga en efectivo.</p>
            </div>
            <ActionForm action={abrirCaja} className="flex items-end gap-2">
              <Field label="Base (COP)">
                <input name="montoInicial" type="number" min={0} step={1000} defaultValue={200000} className="input w-36" required />
              </Field>
              <SubmitButton>Abrir caja</SubmitButton>
            </ActionForm>
          </section>
        )}
        {verIngresos && <Link href="/caja/cierres" className="-mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand">
          <History size={13} /> Cierres anteriores
        </Link>}

        {verIngresos && <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
          <Cifra k={productos > 0 ? "Cobrado (con productos)" : "Cobrado en el mes"} v={fmtMoneda(cobrado)} sub={anterior ? `${fmtMoneda(anterior)} del software anterior` : undefined} />
          <Cifra k="Pendiente de cobro" v={fmtMoneda(pendiente)} tono={pendiente > 0 ? "alerta" : undefined} />
          <Cifra k="Egresos del mes" v={fmtMoneda(gastos.total)} />
          <Cifra k="Resultado (cobrado − egresos)" v={fmtMoneda(cobrado - gastos.total)} tono={cobrado - gastos.total < 0 ? "alerta" : undefined} />
        </div>}

        {verIngresos && (
          <p className="-mt-4 flex flex-wrap gap-4 text-sm">
            <a href={`/exportar/pagos?mes=${mes}`} className="font-semibold text-brand hover:underline">
              Descargar cobros del mes (Excel)
            </a>
            <a href={`/exportar/egresos?mes=${mes}`} className="font-semibold text-brand hover:underline">
              Descargar egresos del mes (Excel)
            </a>
          </p>
        )}

        <p>
          <Link href="/deudas" className="font-semibold text-brand hover:underline">
            Ver los pacientes que deben
          </Link>
        </p>

        {porCobrar.length > 0 && (
          <section className="space-y-4">
            <h2 className="section-title">Por cobrar</h2>
            <p className="-mt-2 text-sm text-muted">Turnos de los últimos 14 días sin cobro. El precio sale del tarifario del plan del paciente.</p>
            <div className="card p-2">
              {porCobrar.map(({ t, liq }) => (
                <div key={t.id} className="fila grid-cols-1 gap-3 md:grid-cols-[1.3fr_1.6fr_auto]">
                  <span className="min-w-0">
                    <Link href={`/pacientes/${t.pacienteId}`} className="block truncate text-sm font-semibold hover:text-brand">
                      {t.paciente}
                    </Link>
                    <span className="block truncate text-xs text-muted">
                      {fmtFecha(t.inicio)} {horaHHMM(t.inicio)} · {t.profesional}
                    </span>
                  </span>
                  {"error" in liq ? (
                    <span className="text-xs font-medium text-danger md:col-span-2">{liq.error}</span>
                  ) : (
                    <>
                      <span className="min-w-0 text-xs">
                        <span className="block truncate font-medium">
                          {liq.servicio.codigo} · {liq.servicio.nombre}
                        </span>
                        <span className="block truncate text-muted">
                          {liq.cobertura} · precio {fmtMoneda(liq.precio)}
                          {liq.aseguradora > 0 && <> · EPS paga {fmtMoneda(liq.aseguradora)}</>}
                        </span>
                      </span>
                      <form action={cobrarTurno} className="flex items-center gap-2">
                        <input type="hidden" name="turnoId" value={t.id} />
                        {liq.paciente > 0 && (
                          <select name="metodo" aria-label="Método de pago" className="h-8 rounded-lg bg-well px-2 text-xs" defaultValue={abierta ? "efectivo" : "tarjeta"}>
                            <option value="efectivo" disabled={!abierta}>
                              Efectivo{abierta ? "" : " (caja cerrada)"}
                            </option>
                            <option value="tarjeta">Tarjeta</option>
                            <option value="transferencia">Transferencia</option>
                          </select>
                        )}
                        <button className="h-8 whitespace-nowrap rounded-lg bg-brand px-3 text-xs font-semibold text-white ">
                          {liq.paciente > 0 ? `Cobrar ${fmtMoneda(liq.paciente)}` : "Registrar (sin copago)"}
                        </button>
                      </form>
                    </>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-4">
          <h2 className="section-title">{verIngresos ? "Movimientos" : "Cobros de hoy y pendientes"}</h2>
          <div className="card p-2">
            {visibles.length === 0 && <Empty>{verIngresos ? "Sin movimientos este mes." : "Sin movimientos hoy."}</Empty>}
            {visibles.map((m) => {
              const Icon = METODOS[m.metodo].icon;
              return (
                <div key={m.id} className="fila grid-cols-[auto_1fr_auto] md:grid-cols-[auto_1.5fr_1fr_auto_auto]">
                  <span className="icon-tile size-9">
                    <Icon size={16} />
                  </span>
                  <span className="min-w-0">
                    <Link href={`/pacientes/${m.pacienteId}`} className="block truncate text-sm font-semibold hover:text-brand">
                      {m.paciente}
                    </Link>
                    <span className="block truncate text-xs text-muted">
                      {m.concepto} · {fmtFecha(m.fecha)}
                    </span>
                  </span>
                  <span className="hidden text-xs text-muted md:block">{METODOS[m.metodo].label}</span>
                  <span className={`text-sm font-bold tabular-nums ${m.estado === "pendiente" ? "text-danger" : ""}`}>{fmtMoneda(m.monto)}</span>
                  {m.estado === "pendiente" && m.metodo === "efectivo" && !abierta ? (
                    <span className="text-[11px] text-muted" title="Abre la caja para recibir efectivo">
                      Caja cerrada
                    </span>
                  ) : m.estado === "pendiente" && m.metodo === "seguro" ? (
                    <span className="text-[11px] text-muted" title="Se cobra con la factura a la aseguradora">
                      Por facturar
                    </span>
                  ) : m.estado === "pendiente" ? (
                    <form action={marcarPagado}>
                      <input type="hidden" name="id" value={m.id} />
                      <button className="h-8 rounded-lg bg-white px-3 text-xs font-semibold shadow-[var(--shadow-soft)] hover:text-brand">Cobrar</button>
                    </form>
                  ) : (
                    <span className="pill hidden bg-emerald-50 text-emerald-700 md:inline-flex">Pagado</span>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="section-title">{verIngresos ? "Egresos" : "Egresos de hoy"}</h2>
          <div className="card p-2">
            {egresosVisibles.length === 0 && <Empty>{verIngresos ? "Sin egresos este mes." : "Sin egresos hoy."}</Empty>}
            {egresosVisibles.map(({ e, cajaCerrada }) => (
              <div key={e.id} className={`fila grid-cols-[auto_1fr_auto] md:grid-cols-[auto_1.5fr_1fr_auto_auto] ${e.anulado ? "opacity-50" : ""}`}>
                <span className="icon-tile size-9">
                  <TrendingDown size={16} />
                </span>
                <span className="min-w-0">
                  <span className={`block truncate text-sm font-semibold ${e.anulado ? "line-through" : ""}`}>{e.concepto}</span>
                  <span className="block truncate text-xs text-muted">
                    {CATEGORIAS_EGRESO[e.categoria]}
                    {e.proveedor && ` · ${e.proveedor}`} · {fmtFecha(e.fecha)}
                  </span>
                </span>
                <span className="hidden text-xs text-muted md:block">{METODOS[e.metodo].label}</span>
                <span className="text-sm font-bold tabular-nums text-danger">−{fmtMoneda(Number(e.monto))}</span>
                {e.anulado ? (
                  <span className="pill hidden bg-well text-muted md:inline-flex">Anulado</span>
                ) : cajaCerrada ? (
                  <span className="hidden text-[11px] text-muted md:block" title="La caja ya se cerró: el arqueo no se modifica">
                    En cierre
                  </span>
                ) : (
                  <form action={anularEgreso}>
                    <input type="hidden" name="id" value={e.id} />
                    <button className="h-8 rounded-lg bg-white px-3 text-xs font-semibold shadow-[var(--shadow-soft)] hover:text-danger">Anular</button>
                  </form>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      <aside className="space-y-6">
        <div>
        <h2 className="section-title mb-4">Registrar cobro</h2>
        <ActionForm action={crearPago} className="card space-y-4 p-5">
          <Field label="Paciente *">
            <BuscadorPaciente required />
          </Field>
          <Field label="Concepto *">
            <input name="concepto" className="input" defaultValue="Consulta particular" required />
          </Field>
          <Field label="Monto (COP) *">
            <input name="monto" type="number" min={50} step={50} className="input" placeholder="80000" required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Método">
              <select name="metodo" className="input" defaultValue={abierta ? "efectivo" : "tarjeta"}>
                {Object.entries(METODOS).map(([k, v]) => (
                  <option key={k} value={k} disabled={k === "efectivo" && !abierta}>
                    {v.label}
                    {k === "efectivo" && !abierta ? " (caja cerrada)" : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Estado">
              <select name="estado" className="input" defaultValue="pagado">
                <option value="pagado">Pagado</option>
                <option value="pendiente">Pendiente</option>
              </select>
            </Field>
          </div>
          <SubmitButton>Registrar</SubmitButton>
        </ActionForm>
        </div>

        {puede(u.rol, "egresos") && (
          <Desplegable titulo="Registrar egreso">
            <ActionForm action={registrarEgreso} className="card space-y-4 p-5">
              <Field label="Concepto *">
                <input name="concepto" className="input" placeholder="Guantes y tapabocas" required />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Categoría">
                  <select name="categoria" className="input" defaultValue="insumos">
                    {Object.entries(CATEGORIAS_EGRESO).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Monto (COP) *">
                  <input name="monto" type="number" min={50} step={50} className="input" required />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Proveedor">
                  <input name="proveedor" className="input" />
                </Field>
                <Field label="Pagado con">
                  <select name="metodo" className="input" defaultValue={abierta ? "efectivo" : "transferencia"}>
                    <option value="efectivo" disabled={!abierta}>
                      Efectivo de caja{abierta ? "" : " (cerrada)"}
                    </option>
                    <option value="transferencia">Transferencia</option>
                    <option value="tarjeta">Tarjeta</option>
                  </select>
                </Field>
              </div>
              <SubmitButton>Registrar egreso</SubmitButton>
            </ActionForm>
          </Desplegable>
        )}
      </aside>
    </div>
  );
}
