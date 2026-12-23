import type { Metadata } from "next";
import Link from "next/link";
import { BotonImprimir } from "@/components/boton-imprimir";
import { CabeceraPaciente } from "@/components/ficha-paciente";
import { Empty, Field } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { cobrarDeuda } from "@/lib/actions";
import { requerir } from "@/lib/auth";
import { getCajaAbierta } from "@/lib/caja";
import { cobrarTurno } from "@/lib/convenios-actions";
import { getCuenta, METODO_PAGO } from "@/lib/cuenta";
import type { Deuda } from "@/lib/deudas";
import { fmtFecha, fmtMoneda } from "@/lib/fechas";
import { puede } from "@/lib/permisos";
import { listPresupuestos } from "@/lib/presupuestos";
import { anularTarjeta, canjearTarjeta, devolverSaldo, recibirAnticipo, venderTarjeta } from "@/lib/saldo-actions";
import { requerirSede } from "@/lib/sede";

export const metadata: Metadata = { title: "Resumen financiero" };

const ORIGEN: Record<Deuda["tipo"], string> = { pago: "Quedó pendiente", turno: "Atención sin cobrar", presupuesto: "Saldo del presupuesto" };
const ESTADO: Record<string, string> = { pagado: "Pagado", pendiente: "Pendiente", anulado: "Anulado" };

export default async function CuentaPage({ params }: PageProps<"/pacientes/[id]/cuenta">) {
  const u = await requerir("caja");
  const id = Number((await params).id);
  const sede = await requerirSede();
  const verPresupuestos = puede(u.rol, "presupuestos");
  const [c, abierta, presupuestos] = await Promise.all([getCuenta(id), getCajaAbierta(sede.id), verPresupuestos ? listPresupuestos({ pacienteId: id }) : []]);
  const aceptados = presupuestos.filter((x) => x.p.estado === "aceptado");

  const metodos = (conSaldo = 0) => (
    <select name="metodo" aria-label="Cómo paga" className="input" defaultValue={abierta ? "efectivo" : "tarjeta"}>
      <option value="efectivo" disabled={!abierta}>
        Efectivo{abierta ? "" : " (caja cerrada)"}
      </option>
      <option value="tarjeta">Tarjeta</option>
      <option value="transferencia">Transferencia</option>
      {conSaldo > 0 && <option value="saldo">Saldo a favor ({fmtMoneda(conSaldo)})</option>}
    </select>
  );
  const oculto = <input type="hidden" name="pacienteId" value={id} />;

  return (
    <div className="space-y-8">
      <CabeceraPaciente id={id} u={u} activa="cuenta" />

      <section className="card grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0" aria-label="Resumen">
        <Cifra k="Debe" v={c.debe} rojo={c.debe > 0} />
        <Cifra k="Saldo a favor" v={c.saldo} />
        <Cifra k="Ha pagado en total" v={c.pagado} />
      </section>
      {c.aseguradora > 0 && <p className="text-sm text-muted">Su aseguradora debe aparte {fmtMoneda(c.aseguradora)}.</p>}

      <section className="space-y-3">
        <h2 className="section-title">Lo que debe</h2>
        {c.deudas.length === 0 ? (
          <div className="card"><Empty>Está al día.</Empty></div>
        ) : (
          <ul className="card divide-y divide-line px-5">
            {c.deudas.map((x) => (
              <li key={`${x.tipo}-${x.id}`} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-medium">{x.concepto}</p>
                  <p className="text-sm text-muted">
                    {ORIGEN[x.tipo]}, {fmtFecha(x.desde)}. <span className="font-semibold tabular-nums text-ink">{fmtMoneda(x.monto)}</span>
                  </p>
                </div>
                <div className="print:hidden">
                  {x.tipo === "pago" ? (
                    <ActionForm key={x.monto} action={cobrarDeuda} className="flex flex-wrap items-center gap-2 [&_select]:w-52">
                      <input type="hidden" name="id" value={x.id} />
                      <input name="monto" type="number" min={1} max={x.monto} step="any" defaultValue={x.monto} aria-label="Cuánto paga" className="input w-32 tabular-nums" required />
                      {metodos(c.saldo)}
                      <SubmitButton>Recibir pago</SubmitButton>
                    </ActionForm>
                  ) : x.tipo === "turno" ? (
                    <form action={cobrarTurno} className="flex flex-wrap items-center gap-2 [&_select]:w-52">
                      <input type="hidden" name="turnoId" value={x.id} />
                      {metodos(c.saldo >= x.monto ? c.saldo : 0)}
                      <SubmitButton>Recibir pago</SubmitButton>
                    </form>
                  ) : verPresupuestos ? (
                    <Link href={`/presupuestos/${x.id}`} className="btn-ghost">
                      Recibir abono
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-2 print:hidden">
        <section className="card space-y-4 p-5">
          <h2 className="section-title">Saldo a favor</h2>
          <p className="text-sm text-muted">Dinero que el paciente deja por adelantado o recibe en una tarjeta de regalo. Se usa al cobrar, eligiendo «Saldo a favor».</p>
          <ActionForm action={recibirAnticipo} className="grid gap-3 sm:grid-cols-2">
            {oculto}
            <Field label="Anticipo que entrega">
              <input name="monto" type="number" min={1} step="any" required className="input" />
            </Field>
            <Field label="Cómo paga">{metodos()}</Field>
            <SubmitButton>Recibir anticipo</SubmitButton>
          </ActionForm>
          {c.saldo > 0 && (
            <details>
              <summary className="btn-accion list-none">Devolver dinero</summary>
              <ActionForm key={c.saldo} action={devolverSaldo} className="mt-3 grid gap-3 rounded-xl bg-well p-4 sm:grid-cols-2">
                {oculto}
                <Field label="Cuánto se devuelve">
                  <input name="monto" type="number" min={1} max={c.saldo} step="any" defaultValue={c.saldo} required className="input" />
                </Field>
                <Field label="Cómo se entrega">{metodos()}</Field>
                <SubmitButton>Registrar devolución</SubmitButton>
              </ActionForm>
            </details>
          )}
          {c.movimientos.length > 0 && (
            <ul className="divide-y divide-line border-t border-line text-sm">
              {c.movimientos.map((m) => (
                <li key={m.id} className="flex justify-between gap-3 py-2">
                  <span>
                    {m.concepto} <span className="text-muted">{fmtFecha(m.fecha)}</span>
                  </span>
                  <b className="shrink-0 tabular-nums">
                    {Number(m.monto) > 0 ? "+" : "−"}
                    {fmtMoneda(Math.abs(Number(m.monto)))}
                  </b>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card space-y-4 p-5">
          <h2 className="section-title">Tarjetas de regalo</h2>
          <ActionForm action={canjearTarjeta} className="flex flex-wrap items-end gap-3">
            {oculto}
            <Field label="Trae una tarjeta: escribe su código">
              <input name="codigo" required maxLength={12} autoComplete="off" className="input uppercase" />
            </Field>
            <SubmitButton>Cargar al saldo</SubmitButton>
          </ActionForm>
          <details>
            <summary className="btn-accion list-none">Vender una tarjeta</summary>
            <ActionForm key={c.tarjetas.length} action={venderTarjeta} className="mt-3 grid gap-3 rounded-xl bg-well p-4 sm:grid-cols-2">
              {oculto}
              <Field label="Valor">
                <input name="monto" type="number" min={1} step="any" required className="input" />
              </Field>
              <Field label="Cómo paga">{metodos()}</Field>
              <Field label="Para quién es">
                <input name="para" required maxLength={80} className="input" />
              </Field>
              <Field label="Mensaje (opcional)">
                <input name="mensaje" maxLength={200} className="input" />
              </Field>
              <SubmitButton>Cobrar y crear tarjeta</SubmitButton>
            </ActionForm>
          </details>
          {c.tarjetas.length > 0 && (
            <ul className="divide-y divide-line border-t border-line">
              {c.tarjetas.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <span>
                    <b>{t.codigo}</b> para {t.para}, {fmtMoneda(t.monto)}
                    <span className="block text-muted">{t.anulada ? "Anulada" : t.canjeadaEn ? `Usada el ${fmtFecha(t.canjeadaEn)}` : "Sin usar"}</span>
                  </span>
                  {!t.anulada && !t.canjeadaEn && (
                    <span className="flex gap-2">
                      <Link href={`/tarjetas/${t.id}`} className="btn-accion">
                        Ver tarjeta
                      </Link>
                      <ActionForm action={anularTarjeta}>
                        <input type="hidden" name="id" value={t.id} />
                        <button className="btn-accion">Anular</button>
                      </ActionForm>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {aceptados.length > 0 && (
        <section className="space-y-3">
          <h2 className="section-title">Presupuestos en curso</h2>
          <Tabla cab={["Tratamiento", "Total", "Pagado", "Debe"]}>
            {aceptados.map((x) => (
              <tr key={x.p.id}>
                <td className="py-3 pr-4">
                  <Link href={`/presupuestos/${x.p.id}`} className="font-medium hover:text-brand">
                    {x.p.titulo}
                  </Link>
                </td>
                <Num v={x.total} />
                <Num v={Number(x.abonado)} />
                <Num v={Math.max(0, x.total - Number(x.abonado))} />
              </tr>
            ))}
          </Tabla>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="section-title">Todos sus cobros</h2>
          {c.pagos.length > 0 && <BotonImprimir />}
        </div>
        {c.pagos.length === 0 ? (
          <div className="card"><Empty>Sin cobros todavía.</Empty></div>
        ) : (
          <Tabla cab={["Concepto", "Fecha", "Medio", "Estado", "Valor"]}>
            {c.pagos.map((x) => (
              <tr key={x.id} className={x.estado === "anulado" ? "text-faint line-through" : undefined}>
                <td className="min-w-52 py-3 pr-4">{x.concepto}</td>
                <td className="whitespace-nowrap py-3 pr-4 text-muted">{fmtFecha(x.fecha)}</td>
                <td className="py-3 pr-4 text-muted">{x.estado === "pendiente" && x.metodo !== "seguro" ? "" : METODO_PAGO[x.metodo]}</td>
                <td className={`py-3 pr-4 ${x.estado === "pendiente" ? "font-semibold text-danger" : ""}`}>{ESTADO[x.estado]}</td>
                <Num v={Number(x.monto)} />
              </tr>
            ))}
          </Tabla>
        )}
      </section>
    </div>
  );
}

function Cifra({ k, v, rojo }: { k: string; v: number; rojo?: boolean }) {
  return (
    <div className="p-5">
      <p className="text-sm text-muted">{k}</p>
      <p className={`mt-1 whitespace-nowrap text-2xl font-semibold tabular-nums xl:text-3xl ${rojo ? "text-danger" : ""}`}>{fmtMoneda(v)}</p>
    </div>
  );
}

function Tabla({ cab, children }: { cab: string[]; children: React.ReactNode }) {
  return (
    <div className="card overflow-x-auto px-5">
      <table className="w-full text-sm">
        <thead className="text-left text-muted">
          <tr>
            {cab.map((x, i) => (
              <th key={x} className={`py-3 font-medium ${i === cab.length - 1 || (cab.length === 4 && i) ? "text-right" : "pr-4"}`}>
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-t border-line">{children}</tbody>
      </table>
    </div>
  );
}

const Num = ({ v }: { v: number }) => <td className="whitespace-nowrap py-3 pl-4 text-right font-semibold tabular-nums">{fmtMoneda(v)}</td>;
