"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { ArrowLeft, ChatsCircle, Send, Sparkles, X } from "@/components/iconos";
import { hacerConAyudante, pedirAyudante, sugerenciasAyudante, type PedidoAyudante } from "@/lib/ayudante-actions";
import type { Accion, Espera, Orden, Respuesta } from "@/lib/ayudante-nlu";

type Turno = { id: number; mio: string } | { id: number; r: Respuesta };
const FALLO: Respuesta = { texto: "No hubo conexión. Revisa el internet y vuelve a intentarlo.", error: true };

/**
 * Chat del equipo con el software. Vive en el marco de la aplicación: la conversación sigue abierta al cambiar de pantalla
 * y se borra al recargar (no se guarda en ninguna parte, porque nombra pacientes).
 */
export function Ayudante() {
  const [abierto, setAbierto] = useState(false);
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [inicio, setInicio] = useState<{ label: string; orden: Orden }[] | null>(null);
  const [frase, setFrase] = useState("");
  const [pendiente, empezar] = useTransition();
  const fin = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const origen = useRef<Element | null>(null); // a dónde vuelve el foco al cerrar
  const cuenta = useRef(0);

  // Estas pantallas tienen su propia barra fija abajo (firmar, importar): el botón sube para no taparla.
  const alto = /\/(consulta|importar)$/.test(usePathname());

  const ultimo = turnos.at(-1);
  const espera: Espera | undefined = ultimo && "r" in ultimo ? ultimo.r.espera : undefined;

  // Lo último de lo que se habló, aunque en medio haya habido una confirmación.
  const memoria = turnos.findLast((t): t is { id: number; r: Respuesta } => "r" in t && !!t.r.memoria)?.r.memoria;

  const cerrar = () => {
    setAbierto(false);
    if (origen.current instanceof HTMLElement) origen.current.focus();
  };
  const abrir = () => {
    origen.current = document.activeElement;
    setAbierto(true);
    if (!inicio) sugerenciasAyudante().then(setInicio, () => setInicio([]));
  };
  useEffect(() => {
    if (!abierto) return;
    campo.current?.focus({ preventScroll: true });
  }, [abierto]);
  useEffect(() => {
    fin.current?.scrollIntoView({ block: "end" });
  }, [turnos, pendiente]);

  const agregar = (t: { mio: string } | { r: Respuesta }) => setTurnos((v) => [...v.slice(-60), { ...t, id: ++cuenta.current }]);
  const pedir = (mio: string, hacer: () => Promise<Respuesta>) => {
    if (pendiente) return;
    agregar({ mio });
    empezar(async () => {
      const r = await hacer().catch(() => FALLO);
      agregar({ r });
    });
  };
  const escribir = (texto: string) => {
    const t = texto.trim();
    if (!t || pendiente) return;
    setFrase("");
    const pedido: PedidoAyudante = { frase: t, espera, memoria };
    pedir(t, () => pedirAyudante(pedido));
  };
  const elegir = (label: string, orden: Orden) => pedir(label, () => pedirAyudante({ orden, memoria }));
  const aceptar = (label: string, accion: Accion) => pedir(label, () => hacerConAyudante(accion));
  /** En el celular el panel tapa la pantalla: al ir a otra, se cierra. */
  const navegar = () => {
    if (window.matchMedia("(max-width: 1023px)").matches) setAbierto(false);
  };

  return (
    <>
      <button type="button" onClick={() => (abierto ? cerrar() : abrir())} aria-expanded={abierto} className="hidden h-10 cursor-pointer items-center gap-2 rounded-lg bg-brand px-3 text-sm font-semibold text-white transition-colors hover:bg-brand-600 sm:inline-flex">
        <Sparkles size={17} />
        <span className="hidden lg:inline">Ayudante</span>
        <span className="sr-only lg:hidden">Ayudante</span>
      </button>
      {/* En el celular no cabe arriba: va al alcance del pulgar, sobre el menú. */}
      <button type="button" onClick={abrir} aria-label="Ayudante" aria-expanded={abierto} className={`${alto ? "bottom-44" : "bottom-[calc(5.75rem+env(safe-area-inset-bottom))]"} fixed right-4 z-20 grid size-14 cursor-pointer place-items-center rounded-full bg-brand text-white shadow-[var(--shadow-float)] sm:hidden`}>
        <Sparkles size={24} />
      </button>
      {abierto && createPortal(
        <section
          aria-label="Ayudante"
          onKeyDown={(e) => e.key === "Escape" && cerrar()}
          className="fixed inset-0 z-50 flex h-dvh flex-col bg-card text-ink lg:left-auto lg:w-[27rem] lg:border-l lg:border-line lg:shadow-[var(--shadow-float)]"
        >
          <header className="flex items-center gap-2 border-b border-line px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <h2 className="flex-1 text-lg font-semibold">Ayudante</h2>
            {turnos.length > 0 && (
              <button type="button" onClick={() => setTurnos([])} disabled={pendiente} className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-brand hover:bg-well">
                <ArrowLeft size={16} /> Empezar de nuevo
              </button>
            )}
            <button type="button" onClick={cerrar} aria-label="Cerrar ayudante" className="grid size-10 cursor-pointer place-items-center rounded-lg text-muted hover:bg-well">
              <X size={18} />
            </button>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5" role="log" aria-live="polite" aria-busy={pendiente}>
            {turnos.length === 0 && (
              <div>
                <p className="text-2xl font-semibold leading-tight">¿Qué necesitas?</p>
                <p className="mt-2 text-[15px] text-muted">Escríbelo como se lo dirías a una persona: «agenda a Laura Gómez para el viernes a las 3».</p>
                {inicio === null ? <span className="esqueleto mt-6 block h-40 w-full" /> : <Opciones lista={inicio} elegir={elegir} pendiente={pendiente} columna />}
              </div>
            )}
            <ol className="space-y-5">
              {turnos.map((t, i) => (
                <li key={t.id}>
                  {"mio" in t ? (
                    <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand-50 px-4 py-2.5 text-[15px] [overflow-wrap:anywhere]">{t.mio}</p>
                  ) : (
                    <Contestacion r={t.r} activa={i === turnos.length - 1 && !pendiente} elegir={elegir} aceptar={aceptar} navegar={navegar} descartar={() => agregar({ r: { texto: "No guardé nada." } })} />
                  )}
                </li>
              ))}
            </ol>
            {pendiente && <p className="mt-5 text-[15px] text-muted">Buscando…</p>}
            <div ref={fin} />
          </div>

          <form
            className="border-t border-line px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              escribir(frase);
            }}
          >
            <div className="flex gap-2">
              <input ref={campo} value={frase} onChange={(e) => setFrase(e.target.value)} maxLength={500} autoComplete="off" enterKeyHint="send" aria-label="Tu pedido" placeholder={espera ? "Escribe tu respuesta" : "Escribe tu pedido"} className="input h-12 min-w-0 flex-1 text-base" />
              <button className="btn-primary !px-4" disabled={pendiente || !frase.trim()} aria-label="Enviar pedido">
                <Send size={18} />
              </button>
            </div>
            <p className="mt-2 text-[13px] text-muted">No da consejos médicos. Antes de cambiar algo, te lo muestra para que lo confirmes.</p>
          </form>
        </section>,
        document.body, // fuera de la barra superior, para quedar por encima del menú del celular
      )}
    </>
  );
}

function Opciones({ lista, elegir, pendiente, columna = false }: { lista: { label: string; orden: Orden }[]; elegir: (l: string, o: Orden) => void; pendiente: boolean; columna?: boolean }) {
  return (
    <div className={columna ? "mt-6 divide-y divide-line border-y border-line" : "mt-3 flex flex-wrap gap-2"}>
      {lista.map((x, i) => (
        <button
          key={i}
          type="button"
          disabled={pendiente}
          onClick={() => elegir(x.label, x.orden)}
          className={
            columna
              ? "block min-h-12 w-full cursor-pointer px-1 py-3 text-left text-[15px] font-semibold text-brand transition-colors hover:bg-well"
              : "min-h-11 cursor-pointer rounded-lg border border-line bg-card px-3.5 py-2 text-left text-[15px] font-medium transition-colors hover:border-brand hover:text-brand disabled:cursor-default disabled:opacity-60"
          }
        >
          {x.label}
        </button>
      ))}
    </div>
  );
}

function Contestacion({ r, activa, elegir, aceptar, navegar, descartar }: { r: Respuesta; activa: boolean; elegir: (l: string, o: Orden) => void; aceptar: (l: string, a: Accion) => void; navegar: () => void; descartar: () => void }) {
  return (
    <div className="max-w-full">
      <p className={`max-w-prose text-[15px] leading-relaxed [overflow-wrap:anywhere] ${r.error ? "text-danger" : ""}`} role={r.error ? "alert" : undefined}>
        {r.texto}
      </p>
      {r.pasos && (
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[15px]">
          {r.pasos.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ol>
      )}
      {r.filas && r.filas.length > 0 && (
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {r.filas.map((f, i) => (
            <li key={i} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                {f.href ? (
                  <Link href={f.href} onClick={navegar} className="font-semibold hover:text-brand hover:underline [overflow-wrap:anywhere]">
                    {f.titulo}
                  </Link>
                ) : (
                  <span className="font-semibold [overflow-wrap:anywhere]">{f.titulo}</span>
                )}
                {f.detalle && <p className="text-sm text-muted">{f.detalle}</p>}
              </div>
              {f.valor && <span className="shrink-0 text-right text-[15px] font-semibold tabular-nums">{f.valor}</span>}
              {f.whatsapp && (
                <a href={f.whatsapp} target="_blank" rel="noreferrer" aria-label={`Escribir a ${f.titulo} por WhatsApp`} className="grid size-11 shrink-0 place-items-center rounded-lg bg-acento-50 text-acento-700 hover:bg-well">
                  <ChatsCircle size={19} />
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
      {r.confirmar && (
        <div className="mt-3 rounded-xl border border-brand p-4">
          <p className="text-lg font-semibold">{r.confirmar.titulo}</p>
          {r.confirmar.lineas.map((l) => (
            <p key={l} className="text-[15px] [overflow-wrap:anywhere]">
              {l}
            </p>
          ))}
          {activa && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className="btn-primary" onClick={() => aceptar(r.confirmar!.boton, r.confirmar!.accion)}>
                {r.confirmar.boton}
              </button>
              <button type="button" className="btn-ghost" onClick={descartar}>
                No, dejarlo así
              </button>
            </div>
          )}
        </div>
      )}
      {r.mensaje && <Mensaje inicial={r.mensaje.texto} celular={r.mensaje.celular} />}
      {r.opciones && r.opciones.length > 0 && activa && <Opciones lista={r.opciones} elegir={elegir} pendiente={false} />}
      {r.enlace && (
        <Link href={r.enlace.href} onClick={navegar} className="mt-3 inline-flex min-h-11 items-center font-semibold text-brand hover:underline">
          {r.enlace.label}
        </Link>
      )}
    </div>
  );
}

/** Mensaje listo para corregir. Lo envía la persona desde su WhatsApp, nunca el ayudante. */
function Mensaje({ inicial, celular }: { inicial: string; celular: string | null }) {
  const [texto, setTexto] = useState(inicial);
  return (
    <div className="mt-3 space-y-2">
      <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} aria-label="Mensaje" className="input w-full text-base" />
      <a href={`https://wa.me/${celular ?? ""}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer" className="btn-primary">
        <ChatsCircle size={18} /> Abrir en WhatsApp
      </a>
    </div>
  );
}
