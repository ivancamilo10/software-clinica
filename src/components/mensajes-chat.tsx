import { Bot, FileText, UserRound } from "@/components/iconos";
import type { getConversacion } from "@/lib/whatsapp";
import { fmtFechaHora } from "@/lib/fechas";

type Mensajes = NonNullable<Awaited<ReturnType<typeof getConversacion>>>["mensajes"];
const ENTREGA: Record<string, string> = { simulado: "simulado: no enviado (WhatsApp sin conectar)", enviado: "enviado", entregado: "entregado", leido: "leído" };

function FormatoWhatsApp({ texto }: { texto: string }) {
  return (
    <>
      {texto.split(/(\*[^*\n]+\*)/g).map((parte, i) =>
        parte.startsWith("*") && parte.endsWith("*") ? <strong key={i}>{parte.slice(1, -1)}</strong> : parte,
      )}
    </>
  );
}

/** Burbujas de la conversación. `comoPaciente`: vista del simulador, donde lo propio es lo del paciente. */
export function MensajesChat({ mensajes, nombre, comoPaciente = false }: { mensajes: Mensajes; nombre: string; comoPaciente?: boolean }) {
  return (
    <div className="space-y-3" aria-label="Mensajes" aria-live="polite">
      {mensajes.map(({ m, autor, documento }) => {
        const propio = comoPaciente ? m.direccion === "entrante" : m.direccion === "saliente";
        const deBot = m.origen === "bot" || m.origen === "sistema";
        return (
          <div key={m.id} className={`flex ${propio ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-xl px-4 py-2.5 text-[15px] ${propio ? (deBot ? "bg-brand-50" : "bg-brand text-white") : "bg-well"}`}>
              {!comoPaciente && (
                <p className={`mb-0.5 flex items-center gap-1 text-xs font-medium ${propio && !deBot ? "text-white/80" : "text-muted"}`}>
                  {deBot ? <Bot size={12} /> : <UserRound size={12} />}
                  {m.origen === "paciente" ? nombre : m.origen === "bot" ? "Respuesta automática" : m.origen === "sistema" ? "Aviso del sistema" : (autor ?? "Desde el celular")}
                </p>
              )}
              <p className="whitespace-pre-line break-words">{m.direccion === "saliente" ? <FormatoWhatsApp texto={m.texto} /> : m.texto}{m.transcripcion && `: «${m.transcripcion}»`}</p>
              {m.documentoId && (
                <a href={`/documentos/${m.documentoId}`} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-2 rounded-lg bg-card px-3 py-2 text-sm font-medium text-ink">
                  <FileText size={16} className="text-brand" /> {documento}
                </a>
              )}
              <p className={`mt-1 text-right text-xs ${propio && !deBot ? "text-white/75" : "text-faint"}`}>
                {fmtFechaHora(m.fecha)}
                {m.direccion === "saliente" && !comoPaciente && ENTREGA[m.estado] && `, ${ENTREGA[m.estado]}`}
              </p>
              {m.direccion === "entrante" && m.error && <p className="mt-1 text-xs text-muted">{m.error} Pídele al paciente que lo envíe otra vez.</p>}
              {m.estado === "fallido" && <p className="mt-1 rounded-md bg-rose-50 px-2 py-1 text-xs text-danger">No salió: {m.error ?? "WhatsApp no lo aceptó"}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
