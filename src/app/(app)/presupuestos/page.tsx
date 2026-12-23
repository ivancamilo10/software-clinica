import Link from "next/link";
import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { ESTADOS_PRESUPUESTO, listPresupuestos } from "@/lib/presupuestos";
import { Empty, LinkButton, PageHeader } from "@/components/ui";
import { fmtFecha, fmtMoneda, hoyISO } from "@/lib/fechas";

export const metadata: Metadata = { title: "Presupuestos" };

export default async function PresupuestosPage({ searchParams }: PageProps<"/presupuestos">) {
  const u = await requerir("presupuestos");
  const verIngresos = puede(u.rol, "verIngresos");
  const sp = await searchParams;
  const estado = typeof sp.estado === "string" && sp.estado in ESTADOS_PRESUPUESTO ? sp.estado : undefined;
  const lista = await listPresupuestos({ estado });
  const pendientes = lista.filter((x) => x.p.estado === "aceptado" && x.total - Number(x.abonado) > 0);
  const porCobrar = pendientes.reduce((a, x) => a + (x.total - Number(x.abonado)), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Presupuestos"
        subtitle="Propuestas de tratamiento con aceptación del paciente y cobro por abonos."
        action={<LinkButton href="/presupuestos/nuevo">Nuevo presupuesto</LinkButton>}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Link href="/presupuestos" className={`pill px-3.5 py-2 text-xs ${!estado ? "bg-brand text-white" : "bg-card text-ink shadow-[var(--shadow-soft)]"}`}>
          Todos
        </Link>
        {Object.entries(ESTADOS_PRESUPUESTO).map(([k, v]) => (
          <Link key={k} href={`/presupuestos?estado=${k}`} className={`pill px-3.5 py-2 text-xs ${estado === k ? "bg-brand text-white" : "bg-card text-ink shadow-[var(--shadow-soft)]"}`}>
            {v.label}
          </Link>
        ))}
        {pendientes.length > 0 && (
          <span className="ml-auto text-xs text-muted">
            {pendientes.length} aceptados con saldo{verIngresos && <>, por cobrar <b className="text-ink">{fmtMoneda(porCobrar)}</b></>}
          </span>
        )}
      </div>

      {verIngresos && <p className="text-xs text-muted">
        <a href={`/exportar/presupuestos?mes=${hoyISO().slice(0, 7)}`} className="font-semibold text-brand hover:underline">Descargar presupuestos del mes (Excel)</a>
      </p>}

      <div className="card p-2">
        {lista.length === 0 && <Empty>No hay presupuestos.</Empty>}
        {lista.map((x) => {
          const e = ESTADOS_PRESUPUESTO[x.p.estado as keyof typeof ESTADOS_PRESUPUESTO];
          return (
            <Link key={x.p.id} href={`/presupuestos/${x.p.id}`} className="fila md:grid-cols-[1.4fr_1.4fr_auto_auto_auto]">
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{x.paciente}</span>
                <span className="block truncate text-xs text-muted">#{x.p.id} · {x.p.titulo}</span>
              </span>
              <span className="text-xs text-muted">
                {fmtFecha(x.p.creadoEn)}
                {x.vencido && <b className="ml-1.5 text-danger">Vencido</b>}
              </span>
              <span className={`pill ${e.cls}`}>{e.label}</span>
              <span className="text-sm font-bold tabular-nums">{fmtMoneda(x.total)}</span>
              <span className="text-xs text-muted tabular-nums">{x.p.estado === "aceptado" ? `Saldo ${fmtMoneda(x.total - Number(x.abonado))}` : ""}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
