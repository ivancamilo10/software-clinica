import Link from "next/link";
import { after } from "next/server";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, Bot, UserRound } from "lucide-react";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requerir } from "@/lib/auth";
import { getConversacion } from "@/lib/whatsapp";
import { cambiarEstadoChat } from "@/lib/chat-actions";
import { fmtFechaHora } from "@/lib/fechas";
import { ChatResponder } from "@/components/chat-responder";

export const metadata: Metadata = { title: "Conversación de WhatsApp" };

export default async function ConversacionPage({ params }: PageProps<"/chat/[id]">) {
  await requerir("chat");
  const { id } = await params;
  const conv = await getConversacion(Number(id));
  if (!conv) notFound();
  const { c, mensajes } = conv;

  // Abrirla la marca como leída (ya se autorizó arriba; se hace después de responder la página).
  if (c.noLeidos > 0) after(() => db.update(schema.waConversaciones).set({ noLeidos: 0 }).where(eq(schema.waConversaciones.id, c.id)));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/chat" className="btn-ghost">
          <ArrowLeft size={15} /> Conversaciones
        </Link>
        <form action={cambiarEstadoChat}>
          <input type="hidden" name="id" value={c.id} />
          <input type="hidden" name="estado" value={c.estado === "abierta" ? "cerrada" : "abierta"} />
          <button className="btn-ghost">{c.estado === "abierta" ? "Cerrar conversación" : "Reabrir"}</button>
        </form>
      </div>

      <header className="card flex flex-wrap items-center gap-x-6 gap-y-1 p-4">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold">{conv.paciente ?? c.nombre ?? `+${c.telefono}`}</h1>
          <p className="text-xs text-muted">
            +{c.telefono}
            {conv.paciente && c.pacienteId && (
              <>
                {" · "}
                <Link href={`/pacientes/${c.pacienteId}`} className="font-semibold text-brand">
                  Ver ficha del paciente
                </Link>
              </>
            )}
          </p>
        </div>
        <p className="text-xs font-medium text-muted">{conv.asesora ? `Atiende ${conv.asesora}` : "Sin asignar"}</p>
      </header>

      <div className="card max-h-[60vh] space-y-3 overflow-y-auto p-4" aria-label="Mensajes">
        {mensajes.map(({ m, autor }) => {
          const mio = m.direccion === "saliente";
          return (
            <div key={m.id} className={`flex ${mio ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-[14px] ${mio ? (m.origen === "bot" ? "bg-well" : "bg-brand text-white") : "bg-white shadow-[var(--shadow-soft)]"}`}>
                <p className={`mb-0.5 flex items-center gap-1 text-[10.5px] font-semibold ${mio && m.origen !== "bot" ? "text-white/80" : "text-muted"}`}>
                  {m.origen === "bot" ? <Bot size={11} /> : <UserRound size={11} />}
                  {m.origen === "paciente" ? (c.nombre ?? "Paciente") : m.origen === "bot" ? "Respuesta automática" : (autor ?? "Asesora")}
                </p>
                <p className="whitespace-pre-line">{m.texto}</p>
                <p className={`mt-1 text-right text-[10px] ${mio && m.origen !== "bot" ? "text-white/70" : "text-faint"}`}>
                  {fmtFechaHora(m.fecha)}
                  {m.estado === "simulado" && " · no enviado (WhatsApp sin conectar)"}
                  {m.estado === "fallido" && " · falló"}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {c.estado === "abierta" ? <ChatResponder conversacionId={c.id} /> : <p className="text-sm text-muted">Conversación cerrada. Reábrela para responder.</p>}
    </div>
  );
}
