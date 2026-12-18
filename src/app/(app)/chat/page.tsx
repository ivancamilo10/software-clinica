import Link from "next/link";
import type { Metadata } from "next";
import { MessageCircle } from "lucide-react";
import { requerir } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { listConversaciones, waReal } from "@/lib/whatsapp";
import { fmtFechaHora } from "@/lib/fechas";
import { Empty, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Chat de WhatsApp" };

export default async function ChatPage({ searchParams }: PageProps<"/chat">) {
  const u = await requerir("chat");
  const { estado } = await searchParams;
  const cerradas = estado === "cerrada";
  const lista = await listConversaciones(cerradas ? "cerrada" : "abierta");

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Chat de WhatsApp" subtitle="Conversaciones con los pacientes. Cada respuesta queda registrada con el nombre de quien la escribió." />
      {!waReal() && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
          WhatsApp aún no está conectado: los mensajes que escriba se guardan pero no llegan al paciente. Falta configurar las credenciales de la API oficial.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/chat" className={cerradas ? "btn-ghost" : "btn-primary"}>
          Abiertas
        </Link>
        <Link href="/chat?estado=cerrada" className={cerradas ? "btn-primary" : "btn-ghost"}>
          Cerradas
        </Link>
        {puede(u.rol, "revisionChat") && (
          <Link href="/chat/revision" className="btn-ghost ml-auto">
            Revisión de asesoras
          </Link>
        )}
      </div>

      <div className="card space-y-1 p-2">
        {lista.length === 0 && <Empty>No hay conversaciones.</Empty>}
        {lista.map(({ c, asesora, paciente }) => (
          <Link key={c.id} href={`/chat/${c.id}`} className="flex items-center gap-3 rounded-xl bg-well/60 p-3 transition hover:bg-well">
            <span className="icon-tile" data-tone="brand">
              <MessageCircle size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-semibold">
                {paciente ?? c.nombre ?? `+${c.telefono}`}
                {paciente && <span className="ml-2 text-[11px] font-medium text-muted">paciente</span>}
              </span>
              <span className="block truncate text-xs text-muted">{c.ultimoTexto}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block text-[11px] text-muted">{fmtFechaHora(c.ultimoMensajeEn)}</span>
              <span className="block text-[11px] font-medium text-faint">{asesora ? `Atiende ${asesora}` : "Sin asignar"}</span>
            </span>
            {c.noLeidos > 0 && <span className="pill bg-brand text-[11px] text-white">{c.noLeidos}</span>}
          </Link>
        ))}
      </div>
    </div>
  );
}
