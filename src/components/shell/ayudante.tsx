"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { Banknote, BellRinging, CalendarDays, CalendarPlus, ChatsCircle, Clock, Eye, Gauge, History, ListChecks, Package, Send, Wallet, X } from "@/components/iconos";
import { Dictar } from "@/components/dictar";
import { Escuchar } from "@/components/escuchar";
import { hacerConAyudante, pedirAyudante, sugerenciasAyudante, type PedidoAyudante } from "@/lib/ayudante-actions";
import { paraOir } from "@/lib/manana-texto";
import { NOMBRE_AGENTE, type Accion, type Espera, type Herramienta, type Orden, type Respuesta } from "@/lib/ayudante-nlu";

type Turno = { id: number; mio: string } | { id: number; r: Respuesta };
const FALLO: Respuesta = { texto: "No hubo conexión. Revisa el internet y vuelve a intentarlo.", error: true };

const ICONOS: Partial<Record<Herramienta, typeof X>> = { resumen: Gauge, agenda: CalendarDays, agendar: CalendarPlus, sin_confirmar: BellRinging, ingresos: Banknote, deudas: Wallet, recuperar: History, inventario: Package, siguiente: Eye, liberadas: Clock, seguimiento: ChatsCircle, catalogo: ListChecks };

/** Escala del dermatoscopio: 36 marcas, larga cada 30°. Un solo trazo para que pese poco. */
const MARCAS = Array.from({ length: 36 }, (_, i) => {
  const a = (i * Math.PI) / 18;
  const p = (r: number) => `${(50 + r * Math.sin(a)).toFixed(1)} ${(50 - r * Math.cos(a)).toFixed(1)}`;
  return `M${p(46)}L${p(i % 3 ? 42.5 : 39)}`;
}).join("");

/** El sello del agente: el monograma de la doctora visto por la lente del dermatoscopio. El aro sólo gira mientras busca. */
function Sello({ className, piensa = false }: { className: string; piensa?: boolean }) {
  return (
    <span aria-hidden className={`relative grid shrink-0 place-items-center rounded-full bg-white ${className}`}>
      <svg viewBox="0 0 100 100" className={`absolute inset-0 size-full ${piensa ? "animate-[spin_1.6s_linear_infinite]" : ""}`}>
        <circle cx="50" cy="50" r="48.5" fill="none" stroke="var(--color-brand)" strokeWidth="3" />
        <path d={MARCAS} stroke="var(--color-brand)" strokeWidth="1.8" />
        <path d="M50 1.5A48.5 48.5 0 0 1 92 25.75" fill="none" stroke="var(--color-acento)" strokeWidth="3" />
      </svg>
      <Image src="/monograma.png" alt="" width={160} height={137} className="relative h-auto w-[54%]" />
    </span>
  );
}

/** Donde no cabe el nombre, dos letras dicen que no es sólo el logo. */
const Etiqueta = ({ className = "" }: { className?: string }) => (
  <span aria-hidden className={`absolute -bottom-1 -right-1 rounded-full border-2 border-white bg-brand px-1.5 text-xs font-bold leading-[1.15rem] text-white ${className}`}>
    IA
  </span>
);

/**
 * Chat del equipo con el software. Vive en el marco de la aplicación: la conversación sigue abierta al cambiar de pantalla
 * y se borra al recargar (no se guarda en ninguna parte, porque nombra pacientes).
 */
export function Ayudante({ conVoz }: { conVoz: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [inicio, setInicio] = useState<{ saludo: string | null; lista: { label: string; orden: Orden }[] } | null>(null);
  const [frase, setFrase] = useState("");
  const [pendiente, empezar] = useTransition();
  const pregunta = useRef<HTMLLIElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const origen = useRef<Element | null>(null); // a dónde vuelve el foco al cerrar
  const cuenta = useRef(0);

  // Estas pantallas tienen su propia barra fija abajo (firmar, importar): el botón sube para no taparla.
  const alto = /\/(consulta|importar|aparatologia)$/.test(usePathname());

  const ultimo = turnos.at(-1);
  const espera: Espera | undefined = ultimo && "r" in ultimo ? ultimo.r.espera : undefined;

  const ultimaMia = turnos.findLast((t) => "mio" in t)?.id;

  // Lo último de lo que se habló, aunque en medio haya habido una confirmación.
  const memoria = turnos.findLast((t): t is { id: number; r: Respuesta } => "r" in t && !!t.r.memoria)?.r.memoria;

  const cerrar = () => {
    setAbierto(false);
    if (origen.current instanceof HTMLElement) origen.current.focus();
  };
  const abrir = () => {
    origen.current = document.activeElement;
    setAbierto(true);
    if (!inicio) sugerenciasAyudante().then(setInicio, () => setInicio({ saludo: null, lista: [] }));
  };
  useEffect(() => {
    if (!abierto) return;
    campo.current?.focus({ preventScroll: true });
  }, [abierto]);
  useEffect(() => {
    // Lo último que se pidió queda arriba: una respuesta larga se lee desde el comienzo.
    pregunta.current?.scrollIntoView({ block: "start" });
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
      <button type="button" onClick={() => (abierto ? cerrar() : abrir())} aria-expanded={abierto} className="hidden h-11 cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-full relative bg-brand p-1 text-[15px] font-semibold text-white transition-colors hover:bg-brand-600 aria-expanded:bg-brand-700 sm:inline-flex xl:pr-5">
        <Sello className="size-9" />
        <span className="hidden xl:inline">{NOMBRE_AGENTE}</span>
        <span className="sr-only xl:hidden">{NOMBRE_AGENTE}</span>
        <Etiqueta className="xl:hidden" />
      </button>
      {/* En el celular no cabe arriba: va al alcance del pulgar, sobre el menú. */}
      <button type="button" onClick={abrir} aria-label={NOMBRE_AGENTE} aria-expanded={abierto} className={`${alto ? "bottom-44" : "bottom-[calc(5.75rem+env(safe-area-inset-bottom))]"} fixed right-4 z-20 cursor-pointer rounded-full shadow-[var(--shadow-float)] transition-transform active:scale-95 sm:hidden`}>
        <Sello className="size-16" />
        <Etiqueta />
      </button>
      {abierto && createPortal(
        <section
          aria-label={NOMBRE_AGENTE}
          onKeyDown={(e) => e.key === "Escape" && cerrar()}
          className="fixed inset-0 z-50 flex h-dvh flex-col bg-canvas text-ink motion-safe:animate-[entrar-lado_0.28s_var(--ease-suave)] sm:left-auto sm:w-[29rem] sm:border-l sm:border-line sm:shadow-[var(--shadow-float)]"
        >
          <header className="flex items-center gap-3 border-b border-line bg-card px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            {turnos.length > 0 && <Sello className="size-11" piensa={pendiente} />}
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-lg font-semibold leading-tight">{NOMBRE_AGENTE}</h2>
              <p className="truncate text-sm text-muted">Dra. Angélica Gnecco</p>
            </div>
            {turnos.length > 0 && (
              <button type="button" onClick={() => setTurnos([])} disabled={pendiente} className="h-11 shrink-0 cursor-pointer rounded-lg px-2 text-sm font-semibold text-brand hover:bg-well">
                Nuevo chat
              </button>
            )}
            <button type="button" onClick={cerrar} aria-label="Cerrar el agente" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg text-muted hover:bg-well">
              <X size={18} />
            </button>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5" role="log" aria-live="polite" aria-busy={pendiente}>
            {turnos.length === 0 && (
              <div>
                <Sello className="size-28" />
                <p className="con-remate mt-5 text-[1.75rem] font-semibold leading-tight">¿Qué necesitas?</p>
                {inicio?.saludo && <p className="mt-2 text-lg leading-snug">{inicio.saludo}</p>}
                <p className="mt-2 text-[15px] leading-relaxed text-muted">Pídeme varias cosas a la vez, como se lo dirías a una persona: «agenda a Laura Gómez el viernes a las 3 y bloquea el sábado».</p>
                {inicio === null ? <span className="esqueleto mt-6 block h-40 w-full" /> : <Opciones lista={inicio.lista} elegir={elegir} pendiente={pendiente} columna />}
              </div>
            )}
            <ol className="space-y-5">
              {turnos.map((t, i) => (
                <li key={t.id} ref={t.id === ultimaMia ? pregunta : undefined} className="scroll-mt-5">
                  {"mio" in t ? (
                    <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand px-4 text-white py-2.5 text-[15px] [overflow-wrap:anywhere]">{t.mio}</p>
                  ) : (
                    <Contestacion conVoz={conVoz} r={t.r} activa={i === turnos.length - 1 && !pendiente} elegir={elegir} aceptar={aceptar} navegar={navegar} descartar={() => agregar({ r: { texto: "No guardé nada." } })} />
                  )}
                </li>
              ))}
            </ol>
            {pendiente && (
              <p className="mt-5 flex items-center gap-3 text-[15px] text-muted">
                <Sello className="size-9" piensa /> Buscando…
              </p>
            )}
          </div>

          <form
            className="border-t border-line bg-card px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              escribir(frase);
            }}
          >
            <div className="flex items-center gap-1 rounded-full border border-[#94a3b8] bg-card p-1 transition-shadow focus-within:border-brand focus-within:shadow-[var(--shadow-focus)]">
              <input ref={campo} value={frase} onChange={(e) => setFrase(e.target.value)} maxLength={500} autoComplete="off" enterKeyHint="send" aria-label="Tu pedido" placeholder={espera ? "Escribe tu respuesta" : "Escribe tu pedido"} className="h-11 min-w-0 flex-1 bg-transparent px-4 text-base !outline-none placeholder:text-faint" />
              <Dictar alHablar={setFrase} alTerminar={escribir} ocupado={pendiente} />
              <button className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-brand text-white transition-colors hover:bg-brand-600 disabled:cursor-default disabled:bg-well disabled:text-faint" disabled={pendiente || !frase.trim()} aria-label="Enviar pedido">
                <Send size={18} />
              </button>
            </div>
            <p className="mt-2 px-1 text-[13px] text-muted">No da consejos médicos. Nada cambia sin que lo confirmes. <span className="hidden pointer-coarse:inline">Para hablarle, usa el micrófono del teclado.</span></p>
          </form>
        </section>,
        document.body, // fuera de la barra superior, para quedar por encima del menú del celular
      )}
    </>
  );
}

function Opciones({ lista, elegir, pendiente, columna = false }: { lista: { label: string; orden: Orden }[]; elegir: (l: string, o: Orden) => void; pendiente: boolean; columna?: boolean }) {
  return (
    <div className={columna ? "mt-6 grid grid-cols-2 gap-x-5 border-t border-line" : "mt-3 flex flex-wrap gap-2"}>
      {lista.map((x, i) => {
        const Icono = columna ? ICONOS[x.orden.herramienta] : undefined;
        return (
        <button
          key={i}
          type="button"
          disabled={pendiente}
          onClick={() => elegir(x.label, x.orden)}
          className={
            columna
              ? "flex min-h-14 cursor-pointer items-center gap-2.5 border-b border-line py-2 text-left text-[15px] font-semibold leading-snug transition-colors hover:text-brand"
              : "min-h-11 cursor-pointer rounded-lg border border-line bg-card px-3.5 py-2 text-left text-[15px] font-medium transition-colors hover:border-brand hover:text-brand disabled:cursor-default disabled:opacity-60"
          }
        >
          {Icono && <Icono size={20} className="shrink-0 text-brand" />}
          {x.label}
        </button>
        );
      })}
    </div>
  );
}

function Contestacion({ r, activa, elegir, aceptar, navegar, descartar, parte = false, conVoz = false }: { parte?: boolean; conVoz?: boolean; r: Respuesta; activa: boolean; elegir: (l: string, o: Orden) => void; aceptar: (l: string, a: Accion) => void; navegar: () => void; descartar: () => void }) {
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
        <ul className="mt-3 divide-y divide-line rounded-xl bg-card px-4 shadow-[var(--shadow-soft)]">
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
      {r.partes && r.partes.length > 0 && (
        <div className="mt-3 space-y-4 border-l-2 border-line pl-4">
          {r.partes.map((p, i) => (
            <Contestacion key={i} r={p} activa={activa} elegir={elegir} aceptar={aceptar} navegar={navegar} descartar={descartar} parte />
          ))}
        </div>
      )}
      {r.confirmar && (
        <div className="mt-3 rounded-xl border-2 border-brand bg-card p-4">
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
      {r.grupos?.map((g) => (
        <section key={g.titulo} className="mt-5">
          <h3 className="font-semibold">{g.titulo}</h3>
          {activa ? <Opciones lista={g.opciones} elegir={elegir} pendiente={false} /> : <p className="mt-1 text-sm text-muted">{g.opciones.map((x) => x.label).join(", ")}</p>}
        </section>
      ))}
      {r.enlace && (
        <Link href={r.enlace.href} onClick={navegar} className="mt-3 inline-flex min-h-11 items-center font-semibold text-brand hover:underline">
          {r.enlace.label}
        </Link>
      )}
      {conVoz && activa && !parte && !r.confirmar && (
        <div className="mt-3">
          <Escuchar texto={paraOir([r.texto, ...(r.partes ?? []).map((p) => p.texto)].join(" "))} audio={r.audio} />
        </div>
      )}
    </div>
  );
}

/** Mensaje listo para corregir. Lo envía la persona desde su WhatsApp, nunca el agente. */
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
