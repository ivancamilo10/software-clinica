import Link from "next/link";
import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { getCatalogoPacks, packsEnCurso, serviciosParaPacks } from "@/lib/packs";
import { alternarPack, crearPack } from "@/lib/packs-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Empty, Field, PageHeader } from "@/components/ui";
import { Desplegable } from "@/components/ui/desplegable";
import { PackProgreso } from "@/components/pack-progreso";
import { Editar, Eliminar } from "@/components/ui/crud";
import { editarPack, eliminarPack } from "@/lib/crud-actions";
import { fmtDiaISO, fmtMoneda, hoyISO, sumarDias } from "@/lib/fechas";

export const metadata: Metadata = { title: "Paquetes de sesiones" };

export default async function PacksPage() {
  const u = await requerir("packs");
  const editar = puede(u.rol, "convenios");
  const [catalogo, enCurso, servicios] = await Promise.all([getCatalogoPacks(), packsEnCurso(), editar ? serviciosParaPacks() : []]);
  const hoy = hoyISO();

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-8">
        <PageHeader
          title="Paquetes de sesiones"
          subtitle="Tratamientos de varias sesiones que se pagan por adelantado (láser, bioestimulación…). Se venden desde la ficha del paciente y cada sesión se descuenta al atenderla."
        />

        <section className="space-y-4">
          <h2 className="section-title">En curso ({enCurso.length})</h2>
          <div className="card p-2">
            {enCurso.length === 0 && <Empty>No hay paquetes en curso.</Empty>}
            {enCurso.map((x) => {
              const vencido = x.v.venceEn < hoy;
              const porVencer = !vencido && x.v.venceEn <= sumarDias(hoy, 14) && x.v.sesiones - x.consumidas - x.agendadas > 0;
              return (
                <Link key={x.v.id} href={`/packs/${x.v.id}`} className="fila md:grid-cols-[1.2fr_1fr_1.4fr_auto]">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{x.paciente}</span>
                    <span className="block truncate text-xs text-muted">{x.pack}</span>
                  </span>
                  <span className="truncate text-xs text-muted">{x.terapeuta ?? "Sin terapeuta asignado"}</span>
                  <PackProgreso sesiones={x.v.sesiones} consumidas={x.consumidas} agendadas={x.agendadas} />
                  <span className={`text-xs ${vencido ? "font-semibold text-danger" : porVencer ? "font-semibold text-amber-700" : "text-muted"}`}>
                    {vencido ? "Vencido" : "Vence"} {fmtDiaISO(x.v.venceEn)}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>

      <aside className="space-y-6 xl:pt-10">
        <section className="space-y-4">
          <h2 className="section-title">Catálogo</h2>
          <div className="card space-y-2 p-3">
            {catalogo.length === 0 && <Empty>Aún no hay paquetes.</Empty>}
            {catalogo.map(({ p, servicio, codigo }) => (
              <div key={p.id} className={`rounded-xl bg-well/60 p-3 text-[13px] ${p.activo ? "" : "opacity-50"}`}>
                <p className="flex items-start justify-between gap-2">
                  <span className="font-semibold">{p.nombre}</span>
                  <span className="font-bold tabular-nums">{fmtMoneda(p.precio)}</span>
                </p>
                <p className="text-xs text-muted">
                  {p.sesiones} sesiones · {fmtMoneda(Number(p.precio) / p.sesiones)} c/u · {p.vigenciaDias} días · {codigo} {servicio}
                </p>
                {editar && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Editar titulo="Editar paquete" ancho="w-72">
                      <ActionForm action={editarPack} className="space-y-3">
                        <input type="hidden" name="id" value={p.id} />
                        <Field label="Nombre">
                          <input name="nombre" className="input" defaultValue={p.nombre} required />
                        </Field>
                        <div className="grid grid-cols-3 gap-2">
                          <Field label="Sesiones">
                            <input name="sesiones" type="number" min={2} max={60} defaultValue={p.sesiones} className="input" required />
                          </Field>
                          <Field label="Precio">
                            <input name="precio" type="number" min={1000} step={50} defaultValue={Number(p.precio)} className="input" required />
                          </Field>
                          <Field label="Días">
                            <input name="vigenciaDias" type="number" min={7} max={365} defaultValue={p.vigenciaDias} className="input" required />
                          </Field>
                        </div>
                        <p className="text-[11px] text-muted">Los paquetes ya vendidos conservan su precio y sesiones.</p>
                        <SubmitButton>Guardar cambios</SubmitButton>
                      </ActionForm>
                    </Editar>
                    <Eliminar action={eliminarPack} id={p.id} nombre={p.nombre} />
                    <form action={alternarPack}>
                      <input type="hidden" name="id" value={p.id} />
                      <button className="btn-accion">{p.activo ? "Retirar" : "Vender"}</button>
                    </form>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {editar && (
          <Desplegable titulo="Nuevo paquete">
            <ActionForm action={crearPack} className="card space-y-3 p-4">
              <Field label="Nombre">
                <input name="nombre" className="input" placeholder="Ej. 6 sesiones de láser" required />
              </Field>
              <Field label="Servicio de cada sesión">
                <select name="servicioId" className="input" required defaultValue="">
                  <option value="" disabled>
                    Elige…
                  </option>
                  {servicios.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.codigo} · {s.nombre}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-3 gap-2">
                <Field label="Sesiones">
                  <input name="sesiones" type="number" min={2} max={60} defaultValue={10} className="input" required />
                </Field>
                <Field label="Precio">
                  <input name="precio" type="number" min={1000} step={50} className="input" required />
                </Field>
                <Field label="Días">
                  <input name="vigenciaDias" type="number" min={7} max={365} defaultValue={90} className="input" required />
                </Field>
              </div>
              <SubmitButton>Crear paquete</SubmitButton>
            </ActionForm>
          </Desplegable>
        )}
      </aside>
    </div>
  );
}
