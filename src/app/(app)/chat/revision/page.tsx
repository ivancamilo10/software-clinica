import Link from "next/link";
import type { Metadata } from "next";
import { Power } from "lucide-react";
import { desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { requerir } from "@/lib/auth";
import { resumenAsesoras, sinResponder } from "@/lib/whatsapp";
import { alternarRegla, guardarRegla } from "@/lib/chat-actions";
import { fmtFechaHora } from "@/lib/fechas";
import { Empty, Field, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";

export const metadata: Metadata = { title: "Revisión de asesoras" };

const minutos = (n: number | null) => (n == null ? "—" : n < 1 ? "menos de 1 min" : n < 60 ? `${Math.round(n)} min` : `${(n / 60).toFixed(1)} h`);

function FormRegla({ r }: { r?: typeof schema.waReglas.$inferSelect }) {
  return (
    <ActionForm action={guardarRegla} className="space-y-3">
      {r && <input type="hidden" name="id" value={r.id} />}
      <Field label="Nombre">
        <input name="nombre" className="input" defaultValue={r?.nombre} required minLength={3} maxLength={80} />
      </Field>
      <Field label="Palabras clave" hint="Separadas por coma. Responde si el paciente escribe cualquiera de ellas (sin importar tildes ni mayúsculas).">
        <input name="palabras" className="input" defaultValue={r?.palabras} required />
      </Field>
      <Field label="Respuesta automática" hint="Sólo se envía mientras ninguna asesora haya tomado la conversación.">
        <textarea name="respuesta" className="input min-h-24" defaultValue={r?.respuesta} required minLength={5} />
      </Field>
      <SubmitButton>{r ? "Guardar" : "Crear respuesta"}</SubmitButton>
    </ActionForm>
  );
}

export default async function RevisionPage({ searchParams }: PageProps<"/chat/revision">) {
  await requerir("revisionChat");
  const { ok } = await searchParams;
  const [resumen, atrasadas, reglas] = await Promise.all([
    resumenAsesoras(30),
    sinResponder(30),
    db.select().from(schema.waReglas).orderBy(desc(schema.waReglas.activa), schema.waReglas.id),
  ]);

  return (
    <div className="max-w-4xl space-y-8">
      <PageHeader title="Revisión de asesoras" subtitle="Qué responden y qué tan rápido, en los últimos 30 días. Cada conversación se puede abrir y leer completa." />
      {ok && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">Cambios guardados.</p>}

      <section className="space-y-3">
        <h2 className="section-title">Desempeño</h2>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="p-3 font-semibold">Asesora</th>
                <th className="p-3 font-semibold">Mensajes</th>
                <th className="p-3 font-semibold">Conversaciones</th>
                <th className="p-3 font-semibold">Primera respuesta (promedio)</th>
              </tr>
            </thead>
            <tbody>
              {resumen.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-4">
                    <Empty>Aún no hay respuestas de asesoras.</Empty>
                  </td>
                </tr>
              )}
              {resumen.map((a) => (
                <tr key={a.id} className="border-t border-line/60">
                  <td className="p-3 font-semibold">{a.nombre}</td>
                  <td className="p-3">{a.mensajes}</td>
                  <td className="p-3">{a.conversaciones}</td>
                  <td className="p-3">{minutos(a.esperaMediaMin)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">Sin responder hace más de 30 minutos</h2>
        <div className="card space-y-1 p-2">
          {atrasadas.length === 0 && <Empty>Todo al día.</Empty>}
          {atrasadas.map((c) => (
            <Link key={c.id} href={`/chat/${c.id}`} className="flex items-center justify-between rounded-xl bg-well/60 p-3 text-sm transition hover:bg-well">
              <span className="font-semibold">{c.nombre ?? `+${c.telefono}`}</span>
              <span className="text-xs text-muted">Esperando desde {fmtFechaHora(c.desde)}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">Respuestas automáticas</h2>
        {reglas.map((r) => (
          <details key={r.id} className={`card ${r.activa ? "" : "opacity-60"}`}>
            <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{r.nombre}</span>
                <span className="block truncate text-xs text-muted">{r.palabras}</span>
              </span>
              <span className="text-xs font-semibold text-brand">Editar</span>
            </summary>
            <div className="space-y-3 border-t border-line/60 p-4">
              <FormRegla r={r} />
              <form action={alternarRegla}>
                <input type="hidden" name="id" value={r.id} />
                <button className="btn-ghost text-xs">
                  <Power size={13} /> {r.activa ? "Desactivar" : "Activar"}
                </button>
              </form>
            </div>
          </details>
        ))}
        <div className="card space-y-3 p-5">
          <h3 className="font-semibold">Nueva respuesta automática</h3>
          <FormRegla />
        </div>
      </section>
    </div>
  );
}
