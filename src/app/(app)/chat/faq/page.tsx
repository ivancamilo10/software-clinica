import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft } from "@/components/iconos";
import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requerir } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { alternarRegla, guardarRegla } from "@/lib/chat-actions";
import { getConfig } from "@/lib/configuracion";
import { fmtFecha } from "@/lib/fechas";
import { Empty, Field, PageHeader } from "@/components/ui";
import { Desplegable } from "@/components/ui/desplegable";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Casilla, ConfigForm } from "@/components/config-form";

export const metadata: Metadata = { title: "Preguntas frecuentes" };

const CATEGORIAS = { general: "General", horarios: "Horarios", ubicacion: "Ubicación", preparacion: "Preparación", precios: "Precios autorizados", politicas: "Políticas" } as const;

function Formulario({ r }: { r?: typeof schema.waReglas.$inferSelect }) {
  return (
    <ActionForm action={guardarRegla} limpiar={!r} exito="Guardada y validada a tu nombre." className="space-y-3">
      {r && <input type="hidden" name="id" value={r.id} />}
      <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
        <Field label="Pregunta o tema">
          <input name="nombre" className="input" defaultValue={r?.nombre} placeholder="Ej. ¿Dónde están ubicados?" required minLength={3} maxLength={80} />
        </Field>
        <Field label="Categoría">
          <select name="categoria" className="input" defaultValue={r?.categoria ?? "general"}>
            {Object.entries(CATEGORIAS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Palabras que usa el paciente" hint="Separadas por coma. No importan las tildes ni las mayúsculas.">
        <input name="palabras" className="input" defaultValue={r?.palabras} placeholder="direccion, donde quedan, ubicacion, como llego" required />
      </Field>
      <Field label="Respuesta exacta">
        <textarea name="respuesta" className="input min-h-24" defaultValue={r?.respuesta} required minLength={5} maxLength={1500} />
      </Field>
      <SubmitButton>{r ? "Guardar y validar" : "Agregar pregunta"}</SubmitButton>
    </ActionForm>
  );
}

export default async function FaqPage() {
  const u = await requerir("revisionChat");
  const { waReglas, usuarios } = schema;
  const [reglas, a] = await Promise.all([
    db.select({ r: waReglas, quien: usuarios.nombre }).from(waReglas).leftJoin(usuarios, eq(waReglas.validadaPor, usuarios.id)).orderBy(desc(waReglas.activa), asc(waReglas.categoria), asc(waReglas.id)),
    getConfig("asistente"),
  ]);
  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <Link href="/chat" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
          <ArrowLeft size={15} /> Chat
        </Link>
        <PageHeader title="Preguntas frecuentes" subtitle="Lo único que el asistente puede contestar. Si algo no está aquí, pasa a una asesora: no inventa precios ni da consejos médicos." />
        <div className="mb-5">
          <Desplegable titulo="Agregar una pregunta">
            <div className="card p-5">
              <Formulario />
            </div>
          </Desplegable>
        </div>
        <div className="space-y-2">
          {reglas.length === 0 && <Empty>Empieza por horarios, ubicación y formas de pago: es lo que más preguntan.</Empty>}
          {reglas.map(({ r, quien }) => (
            <details key={r.id} className={`card ${r.activa ? "" : "opacity-60"}`}>
              <summary className="flex cursor-pointer list-none items-start gap-4 px-5 py-4">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{r.nombre}</span>
                  <span className="block truncate text-sm text-muted">{r.respuesta}</span>
                  <span className="block text-[13px] text-faint">
                    {CATEGORIAS[r.categoria as keyof typeof CATEGORIAS]}
                    {r.validadaEn && `, validada ${quien ? `por ${quien} ` : ""}el ${fmtFecha(r.validadaEn)}`}
                    {!r.activa && ", desactivada"}
                  </span>
                </span>
                <span className="text-sm font-semibold text-brand">Editar</span>
              </summary>
              <div className="space-y-3 border-t border-line p-5">
                <Formulario r={r} />
                <form action={alternarRegla}>
                  <input type="hidden" name="id" value={r.id} />
                  <button className="btn-accion">{r.activa ? "Desactivar" : "Activar"}</button>
                </form>
              </div>
            </details>
          ))}
        </div>
      </div>
      {puede(u.rol, "configuracion") && (
        <aside>
          <section className="card p-5">
            <h2 className="section-title mb-4">El asistente</h2>
            <ConfigForm clave="asistente">
              <Casilla name="activo" marcada={a.activo}>
                Responder automáticamente a toda hora
              </Casilla>
              <Field label="Cómo se llama">
                <input name="nombre" className="input" defaultValue={a.nombre} required minLength={2} maxLength={40} />
              </Field>
              <Field label="Saludo" hint="{nombre} se cambia por el nombre del asistente.">
                <textarea name="bienvenida" className="input" defaultValue={a.bienvenida} required minLength={10} maxLength={600} />
              </Field>
            </ConfigForm>
          </section>
        </aside>
      )}
    </div>
  );
}
