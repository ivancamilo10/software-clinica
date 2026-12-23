import type { Metadata } from "next";
import { CabeceraPaciente } from "@/components/ficha-paciente";
import { Empty, Field } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { requerir } from "@/lib/auth";
import { getNotas } from "@/lib/cuenta";
import { fmtDiaISO, fmtFecha, hoyISO } from "@/lib/fechas";
import { cerrarNota, crearNota } from "@/lib/notas-actions";

export const metadata: Metadata = { title: "Tareas y alertas" };

export default async function PendientesPage({ params }: PageProps<"/pacientes/[id]/pendientes">) {
  const u = await requerir("tareas");
  const id = Number((await params).id);
  const { alertas, tareas, cerradas } = await getNotas(id);
  const hoy = hoyISO();
  const lista = (l: typeof tareas, boton: string) => (
    <ul className="divide-y divide-line border-t border-line">
      {l.map(({ n, autor }) => (
        <li key={n.id} className="flex items-start justify-between gap-4 py-3">
          <div className="min-w-0">
            <p className="font-medium">{n.texto}</p>
            <p className={`text-sm ${n.para && n.para < hoy ? "font-semibold text-danger" : "text-muted"}`}>
              {n.para ? `${n.para < hoy ? "Venció el" : "Para el"} ${fmtDiaISO(n.para)}. ` : ""}
              {autor}
            </p>
          </div>
          <form action={cerrarNota}>
            <input type="hidden" name="id" value={n.id} />
            <button className="btn-accion whitespace-nowrap">{boton}</button>
          </form>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="space-y-8">
      <CabeceraPaciente id={id} u={u} activa="pendientes" />
      <p className="text-sm text-muted">Las ve todo el equipo, también recepción. Lo clínico va en la historia.</p>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="card space-y-4 p-5">
          <h2 className="section-title">Tareas</h2>
          <ActionForm key={`t${tareas.length + cerradas.length}`} action={crearNota} className="space-y-3">
            <input type="hidden" name="pacienteId" value={id} />
            <input type="hidden" name="tipo" value="tarea" />
            <Field label="Qué hay que hacer">
              <input name="texto" required maxLength={300} className="input" />
            </Field>
            <Field label="Para cuándo (opcional)">
              <input type="date" name="para" min={hoy} className="input" />
            </Field>
            <SubmitButton>Agregar tarea</SubmitButton>
          </ActionForm>
          {tareas.length ? lista(tareas, "Hecha") : <Empty>Sin tareas abiertas.</Empty>}
        </section>
        <section className="card space-y-4 p-5">
          <h2 className="section-title">Alertas</h2>
          <ActionForm key={`a${alertas.length + cerradas.length}`} action={crearNota} className="space-y-3">
            <input type="hidden" name="pacienteId" value={id} />
            <input type="hidden" name="tipo" value="alerta" />
            <Field label="Qué debe saber el equipo al abrir la ficha">
              <input name="texto" required maxLength={300} className="input" />
            </Field>
            <SubmitButton>Agregar alerta</SubmitButton>
          </ActionForm>
          {alertas.length ? lista(alertas, "Quitar") : <Empty>Sin alertas.</Empty>}
        </section>
      </div>
      {cerradas.length > 0 && (
        <details>
          <summary className="btn-accion list-none">Ver lo ya cerrado ({cerradas.length})</summary>
          <ul className="card mt-3 divide-y divide-line px-5 text-sm">
            {cerradas.map(({ n }) => (
              <li key={n.id} className="flex justify-between gap-3 py-3">
                <span>{n.texto}</span>
                <span className="shrink-0 text-muted">{fmtFecha(n.cerradaEn!)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
