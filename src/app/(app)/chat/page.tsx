import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { contarChats, listConversaciones, type FiltroChat } from "@/lib/whatsapp";
import { mensajeSinConfigurar, modo, proveedorWhatsapp } from "@/lib/modos";
import { fmtFechaHora } from "@/lib/fechas";
import { estadoPuente } from "@/lib/puente";
import { numeroVisible } from "@/lib/telefono";
import { Aviso, Avatar, Empty, Fichas, PageHeader } from "@/components/ui";
import { Refrescar } from "@/components/refrescar";

export const metadata: Metadata = { title: "Chat de WhatsApp" };

const MODOS = { espera: { l: "Espera a una persona", cls: "bg-rose-50 text-danger" }, humano: { l: "Con asesora", cls: "bg-brand-50 text-brand" }, bot: { l: "Con el asistente", cls: "bg-well text-ink" } } as const;

/** Si el celular se desvinculó, el equipo tiene que saberlo antes que los pacientes. */
async function SinConexion({ admin }: { admin: boolean }) {
  if (modo("whatsapp") !== "real" || proveedorWhatsapp() !== "qr") return null;
  const { estado } = await estadoPuente({ espera: 4_000 });
  if (estado === "conectado") return null;
  return (
    <Aviso tono="error" className="mb-5">
      WhatsApp está desconectado: no entran ni salen mensajes. {admin ? <Link href="/chat/conexion" className="font-semibold underline">Volver a conectarlo</Link> : "Avísale al administrador."}
    </Aviso>
  );
}

export default async function ChatPage({ searchParams }: PageProps<"/chat">) {
  const u = await requerir("chat");
  const sp = await searchParams;
  const filtro = (["espera", "humano", "bot", "cerrada"].includes(String(sp.estado)) ? sp.estado : "todas") as FiltroChat;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const pagina = Math.max(1, Number(sp.pagina) || 1);
  const [lista, n] = await Promise.all([listConversaciones(filtro, q || undefined, pagina), contarChats()]);
  const m = modo("whatsapp");

  return (
    <div className="max-w-4xl">
      <Refrescar segundos={15} />
      <PageHeader
        title="Chat de WhatsApp"
        subtitle="El asistente responde a toda hora. Aquí atiendes a quien necesita una persona."
        action={
          <div className="flex flex-wrap gap-2">
            {m !== "real" && (
              <Link href="/chat/simulador" className="btn-primary">
                Probar el asistente
              </Link>
            )}
            {puede(u.rol, "configuracion") && (
              <Link href="/chat/conexion" className="btn-ghost">
                Conexión
              </Link>
            )}
            {puede(u.rol, "revisionChat") && (
              <Link href="/chat/faq" className="btn-ghost">
                Preguntas frecuentes
              </Link>
            )}
          </div>
        }
      />
      {m === "sin_configurar" && <Aviso tono="aviso" className="mb-5">{mensajeSinConfigurar("whatsapp")} Mientras tanto no se puede enviar ningún mensaje.</Aviso>}

      <Suspense fallback={null}>
        <SinConexion admin={puede(u.rol, "configuracion")} />
      </Suspense>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Fichas
          etiqueta="Conversaciones"
          actual={filtro}
          opciones={[
            { v: "todas", l: "Abiertas", href: "/chat" },
            { v: "espera", l: `Esperan (${n.espera})`, href: "/chat?estado=espera" },
            { v: "humano", l: `Con asesora (${n.humano})`, href: "/chat?estado=humano" },
            { v: "bot", l: `Con el asistente (${n.bot})`, href: "/chat?estado=bot" },
            { v: "cerrada", l: "Cerradas", href: "/chat?estado=cerrada" },
          ]}
        />
        <form role="search" className="flex gap-2">
          {filtro !== "todas" && <input type="hidden" name="estado" value={filtro} />}
          <input name="q" defaultValue={q} className="input h-10 w-52" placeholder="Nombre o celular" aria-label="Buscar conversación" />
          <button className="btn-accion">Buscar</button>
        </form>
      </div>

      <ul className="card divide-y divide-line px-2">
        {lista.length === 0 && (
          <li className="py-2">
            <Empty>{filtro === "espera" ? "Nadie está esperando. El asistente tiene todo al día." : "No hay conversaciones aquí."}</Empty>
          </li>
        )}
        {lista.map(({ c, asesora, paciente }) => {
          const e = MODOS[c.modo as keyof typeof MODOS] ?? MODOS.bot;
          const nombre = paciente ?? c.nombre ?? numeroVisible(c.telefono);
          return (
            <li key={c.id}>
              <Link href={`/chat/${c.id}`} className="flex items-center gap-3 rounded-lg px-3 py-3.5 transition-colors hover:bg-well">
                <Avatar name={nombre} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2">
                    <span className="truncate font-semibold">{nombre}</span>
                    {c.prioridad === "urgente" && <span className="pill bg-danger text-white">Urgente</span>}
                    {c.simulada && <span className="pill bg-oro-50 text-oro">Simulada</span>}
                  </span>
                  <span className="block truncate text-sm text-muted">{c.modo === "espera" && c.motivoEscalamiento ? c.motivoEscalamiento : c.ultimoTexto}</span>
                </span>
                <span className="hidden shrink-0 text-right sm:block">
                  {c.estado === "abierta" && <span className={`pill ${e.cls}`}>{c.modo === "humano" && asesora ? `Atiende ${asesora}` : e.l}</span>}
                  <span className="mt-1 block text-[13px] text-muted">{fmtFechaHora(c.ultimoMensajeEn)}</span>
                </span>
                {c.noLeidos > 0 && c.modo !== "bot" && <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand text-xs font-semibold text-white">{c.noLeidos}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      {(pagina > 1 || lista.length === 40) && (
        <nav className="mt-4 flex justify-between" aria-label="Páginas">
          {pagina > 1 ? <Link className="btn-accion" href={`/chat?estado=${filtro}&q=${encodeURIComponent(q)}&pagina=${pagina - 1}`}>Anteriores</Link> : <span />}
          {lista.length === 40 && <Link className="btn-accion" href={`/chat?estado=${filtro}&q=${encodeURIComponent(q)}&pagina=${pagina + 1}`}>Siguientes</Link>}
        </nav>
      )}
    </div>
  );
}
