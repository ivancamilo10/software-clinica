import Link from "next/link";
import { after } from "next/server";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "@/components/iconos";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { requerir } from "@/lib/auth";
import { getConversacion } from "@/lib/whatsapp";
import { cambiarEstadoChat, devolverAlBot, tomarChat } from "@/lib/chat-actions";
import { fmtFechaHora } from "@/lib/fechas";
import { numeroVisible } from "@/lib/telefono";
import { ChatResponder } from "@/components/chat-responder";
import { MensajesChat } from "@/components/mensajes-chat";
import { Refrescar } from "@/components/refrescar";
import { EstadoBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Conversación de WhatsApp" };

export default async function ConversacionPage({ params }: PageProps<"/chat/[id]">) {
  const u = await requerir("chat");
  const conv = await getConversacion(Number((await params).id) || 0);
  if (!conv) notFound();
  const { c, mensajes } = conv;
  const { turnos, servicios, waReglas } = schema;
  const [citas, faqs] = await Promise.all([
    c.pacienteId
      ? db
          .select({ id: turnos.id, inicio: turnos.inicio, estado: turnos.estado, servicio: servicios.nombre })
          .from(turnos)
          .leftJoin(servicios, eq(turnos.servicioId, servicios.id))
          .where(and(eq(turnos.pacienteId, c.pacienteId), gte(turnos.inicio, new Date()), inArray(turnos.estado, ["pendiente", "confirmado"])))
          .orderBy(asc(turnos.inicio))
          .limit(4)
      : [],
    db.select({ id: waReglas.id, nombre: waReglas.nombre, respuesta: waReglas.respuesta }).from(waReglas).where(eq(waReglas.activa, true)).orderBy(asc(waReglas.nombre)),
  ]);

  // Abrirla la marca como leída (ya se autorizó arriba; se hace después de responder la página).
  if (c.noLeidos > 0) after(() => db.update(schema.waConversaciones).set({ noLeidos: 0 }).where(eq(schema.waConversaciones.id, c.id)));
  const nombre = conv.paciente ?? c.nombre ?? numeroVisible(c.telefono);
  const abierta = c.estado === "abierta";
  const mia = c.modo === "humano" && c.asesoraId === u.id;

  return (
    <div>
      <Refrescar segundos={8} />
      <Link href="/chat" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
        <ArrowLeft size={15} /> Conversaciones
      </Link>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold leading-tight">{nombre}</h1>
          <p className="text-sm text-muted">
            {numeroVisible(c.telefono)}, {!abierta ? "conversación cerrada" : c.modo === "bot" ? "la lleva el asistente" : c.modo === "espera" ? "espera a una persona" : `la atiende ${conv.asesora ?? "una asesora"}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {abierta && !mia && (
            <form action={tomarChat}>
              <input type="hidden" name="id" value={c.id} />
              <button className={c.modo === "espera" ? "btn-primary" : "btn-ghost"}>{c.modo === "humano" ? "Tomar yo la conversación" : "Tomar la conversación"}</button>
            </form>
          )}
          {abierta && c.modo !== "bot" && (
            <form action={devolverAlBot}>
              <input type="hidden" name="id" value={c.id} />
              <button className="btn-ghost">Devolver al asistente</button>
            </form>
          )}
          <form action={cambiarEstadoChat}>
            <input type="hidden" name="id" value={c.id} />
            <input type="hidden" name="estado" value={abierta ? "cerrada" : "abierta"} />
            <button className="btn-ghost">{abierta ? "Cerrar conversación" : "Reabrir"}</button>
          </form>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <div className="card flex max-h-[62vh] flex-col-reverse overflow-y-auto p-4">
            {/* column-reverse: abre siempre en el mensaje más reciente */}
            <MensajesChat mensajes={mensajes} nombre={c.nombre ?? "Paciente"} />
          </div>
          {abierta ? <ChatResponder conversacionId={c.id} rapidas={faqs} aviso={c.modo === "bot" ? "Al responder tomas la conversación y el asistente deja de contestar." : undefined} /> : <p className="text-sm text-muted">Conversación cerrada. Reábrela para responder.</p>}
        </div>

        <aside className="space-y-5">
          {c.resumenEscalamiento && c.modo !== "bot" && (
            <section className={`rounded-[10px] p-4 text-sm ${c.prioridad === "normal" ? "bg-oro-50" : "bg-rose-50"}`} aria-label="Resumen del caso">
              <h2 className="section-title mb-1">Lo que necesitas saber</h2>
              <p className="mb-2 text-[13px] text-muted">
                {c.prioridad === "urgente" ? "Urgente. " : c.prioridad === "alta" ? "Prioridad alta. " : ""}
                {c.escaladaEn && `Pasó a una persona el ${fmtFechaHora(c.escaladaEn)}.`}
              </p>
              <p className="whitespace-pre-line leading-relaxed">{c.resumenEscalamiento}</p>
            </section>
          )}
          <section className="card p-4 text-sm">
            <h2 className="section-title mb-2">Paciente</h2>
            {c.pacienteId ? (
              <>
                <Link href={`/pacientes/${c.pacienteId}`} className="font-semibold text-brand hover:underline">
                  Ver ficha del paciente
                </Link>
                <h3 className="mb-1 mt-4 font-semibold">Próximas citas</h3>
                {citas.length === 0 && <p className="text-muted">No tiene citas próximas.</p>}
                <ul className="space-y-2">
                  {citas.map((t) => (
                    <li key={t.id}>
                      <p>{fmtFechaHora(t.inicio)}</p>
                      <p className="text-muted">{t.servicio}</p>
                      <p className="mt-1 flex items-center gap-3">
                        <EstadoBadge estado={t.estado} />
                        <Link href={`/agenda/nuevo?reprogramar=${t.id}`} className="text-[13px] font-semibold text-brand hover:underline">
                          Reprogramar
                        </Link>
                      </p>
                    </li>
                  ))}
                </ul>
                <Link href={`/agenda/nuevo?paciente=${c.pacienteId}`} className="btn-ghost mt-4 w-full">
                  Dar una cita
                </Link>
              </>
            ) : (
              <>
                <p className="text-muted">Este número no está en ninguna ficha.</p>
                <Link href="/pacientes/nuevo" className="btn-ghost mt-3 w-full">
                  Registrar paciente
                </Link>
              </>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
