import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "@/components/iconos";
import { Empty, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { cobrarDeuda } from "@/lib/actions";
import { requerir } from "@/lib/auth";
import { getCajaAbierta } from "@/lib/caja";
import { cobrarTurno } from "@/lib/convenios-actions";
import { getDeudores, type Deuda } from "@/lib/deudas";
import { fmtFecha, fmtMoneda } from "@/lib/fechas";
import { puede } from "@/lib/permisos";
import { requerirSede } from "@/lib/sede";
import { normalizarCelular } from "@/lib/telefono";

export const metadata: Metadata = { title: "Pacientes que deben" };

const ORIGEN: Record<Deuda["tipo"], string> = { pago: "Quedó pendiente", turno: "Atención sin cobrar", presupuesto: "Saldo del presupuesto" };
const plano = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export default async function DeudasPage({ searchParams }: PageProps<"/deudas">) {
  const u = await requerir("caja");
  const sede = await requerirSede();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const [todos, abierta] = await Promise.all([getDeudores(sede.id), getCajaAbierta(sede.id)]);
  const lista = q ? todos.filter((d) => plano(d.paciente).includes(plano(q))) : todos;
  const verTotal = puede(u.rol, "verIngresos");
  const verPresupuestos = puede(u.rol, "presupuestos");
  const dias = (d: Date) => Math.max(0, Math.floor((new Date().getTime() - d.getTime()) / 86_400_000));

  const metodos = (
    <select name="metodo" aria-label="Cómo paga" className="input w-40" defaultValue={abierta ? "efectivo" : "tarjeta"}>
      <option value="efectivo" disabled={!abierta}>
        Efectivo{abierta ? "" : " (caja cerrada)"}
      </option>
      <option value="tarjeta">Tarjeta</option>
      <option value="transferencia">Transferencia</option>
    </select>
  );

  return (
    <div className="max-w-5xl">
      <PageHeader title="Pacientes que deben" subtitle={`Primero lo más antiguo. ${sede.nombre}.`} />
      {verTotal && todos.length > 0 && (
        <p className="mb-6 text-lg">
          <b className="text-3xl font-semibold tabular-nums">{fmtMoneda(todos.reduce((a, d) => a + d.total, 0))}</b> por cobrar a {todos.length} {todos.length === 1 ? "paciente" : "pacientes"}
        </p>
      )}
      <form className="relative mb-6 max-w-md" role="search">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <input type="search" name="q" defaultValue={q} aria-label="Buscar a quien debe" placeholder="Buscar por nombre" className="input pl-11" />
      </form>

      {lista.length === 0 && <Empty>{q ? `Nadie llamado «${q}» debe dinero.` : "Nadie debe dinero. Los cobros pendientes aparecerán aquí."}</Empty>}
      <ul className="space-y-4">
        {lista.map((d) => {
          const tel = normalizarCelular(d.telefono);
          const texto = `Hola ${d.paciente.split(" ")[0]}, te escribimos de ${sede.nombre}. Tienes un saldo pendiente de ${fmtMoneda(d.total)}. ¿Te ayudamos con el pago?`;
          const n = dias(d.desde);
          return (
            <li key={d.pacienteId} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                <div className="min-w-0">
                  <Link href={`/pacientes/${d.pacienteId}`} className="text-lg font-semibold hover:text-brand">
                    {d.paciente}
                  </Link>
                  <p className={`text-sm ${n > 30 ? "font-semibold text-danger" : "text-muted"}`}>
                    {n === 0 ? "Debe desde hoy" : `Debe desde hace ${n} ${n === 1 ? "día" : "días"}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="text-2xl font-semibold tabular-nums">{fmtMoneda(d.total)}</span>
                  {tel && (
                    <a href={`https://wa.me/${tel}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer" className="btn-ghost whitespace-nowrap">
                      Recordar por WhatsApp
                    </a>
                  )}
                </div>
              </div>
              <ul className="mt-4 divide-y divide-line border-t border-line">
                {d.deudas.map((x) => (
                  <li key={`${x.tipo}-${x.id}`} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="font-medium">{x.concepto}</p>
                      <p className="text-sm text-muted">
                        {ORIGEN[x.tipo]}, {fmtFecha(x.desde)}. <span className="font-semibold tabular-nums text-ink">{fmtMoneda(x.monto)}</span>
                      </p>
                    </div>
                    {x.tipo === "pago" ? (
                      <ActionForm key={x.monto} action={cobrarDeuda} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="id" value={x.id} />
                        <input name="monto" type="number" min={1} max={x.monto} step="any" defaultValue={x.monto} aria-label="Cuánto paga" className="input w-32 tabular-nums" required />
                        {metodos}
                        <SubmitButton>Recibir pago</SubmitButton>
                      </ActionForm>
                    ) : x.tipo === "turno" ? (
                      <form action={cobrarTurno} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="turnoId" value={x.id} />
                        {metodos}
                        <SubmitButton>Recibir pago</SubmitButton>
                      </form>
                    ) : verPresupuestos ? (
                      <Link href={`/presupuestos/${x.id}`} className="btn-ghost">
                        Recibir abono
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
