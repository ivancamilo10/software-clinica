"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { DatosPantalla, Llamado } from "@/lib/pantalla";
import { MarcoComparador } from "./marco-comparador";

const CADA = 6_000; // cuánto tarda en enterarse de un llamado
const LAMINA = 12_000;
const EN_PANTALLA = 14_000;

type Lamina = { tipo: "caso"; caso: DatosPantalla["casos"][number] } | { tipo: "mensaje"; texto: string } | { tipo: "llegada"; qr: string };

/** Dos notas suaves para que la sala mire la pantalla. */
function campana(ctx: AudioContext) {
  for (const [i, hz] of [659, 880].entries()) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const t = ctx.currentTime + i * 0.35;
    o.frequency.value = hz;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.25, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 1.2);
  }
}

/** Televisor de la sala: resultados, mensajes y, cuando alguien pasa a consulta, su nombre a pantalla completa. */
export function PantallaSala({ datos }: { datos: DatosPantalla }) {
  const laminas: Lamina[] = [
    ...(datos.qr ? [{ tipo: "llegada" as const, qr: datos.qr }] : []),
    ...datos.mensajes.map((texto) => ({ tipo: "mensaje" as const, texto })),
    ...datos.casos.map((caso) => ({ tipo: "caso" as const, caso })),
  ];
  const [i, setI] = useState(0);
  const [hora, setHora] = useState<Date | null>(null);
  const [cola, setCola] = useState<Llamado[]>([]);
  const [ultimo, setUltimo] = useState<Llamado | null>(null);
  const [empezada, setEmpezada] = useState(false);
  const [sinConexion, setSinConexion] = useState(false);
  const sonido = useRef<AudioContext | null>(null);
  const actual = cola[0] ?? null;

  useEffect(() => {
    const tic = () => setHora(new Date());
    const primero = setTimeout(tic, 0);
    const t = setInterval(tic, 1_000);
    return () => {
      clearTimeout(primero);
      clearInterval(t);
    };
  }, []);

  useEffect(() => {
    if (laminas.length < 2) return;
    const t = setInterval(() => setI((n) => n + 1), LAMINA);
    return () => clearInterval(t);
  }, [laminas.length]);

  // Quien ya estaba en consulta al abrir la pantalla no se vuelve a llamar.
  useEffect(() => {
    let vistos: Set<number> | null = null;
    let vivo = true;
    const mirar = async () => {
      try {
        const r = await fetch("/sala-de-espera/estado", { cache: "no-store" });
        if (!r.ok || !r.headers.get("content-type")?.includes("json")) throw new Error();
        const { llamados } = (await r.json()) as { llamados: Llamado[] };
        if (!vivo) return;
        setSinConexion(false);
        const nuevos = vistos ? llamados.filter((l) => !vistos!.has(l.id)) : [];
        vistos = new Set(llamados.map((l) => l.id));
        if (nuevos.length) setCola((c) => [...c, ...nuevos]);
      } catch {
        if (vivo) setSinConexion(true);
      }
    };
    void mirar();
    const t = setInterval(mirar, CADA);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, []);

  useEffect(() => {
    if (!actual) return;
    if (sonido.current) campana(sonido.current);
    const habla = setTimeout(() => {
      if (!datos.voz || !sonido.current || !("speechSynthesis" in window)) return;
      const v = new SpeechSynthesisUtterance(`${actual.nombre.split(" ")[0]}, puedes pasar. ${actual.lugar}.`);
      v.lang = "es-CO";
      v.rate = 0.9;
      speechSynthesis.speak(v);
    }, 1_500);
    const fin = setTimeout(() => {
      setUltimo(actual);
      setCola((c) => c.slice(1));
    }, EN_PANTALLA);
    return () => {
      clearTimeout(habla);
      clearTimeout(fin);
    };
  }, [actual, datos.voz]);

  // La pantalla no se apaga sola mientras está abierta.
  useEffect(() => {
    if (!empezada || !("wakeLock" in navigator)) return;
    let candado: WakeLockSentinel | null = null;
    const pedir = () => {
      if (document.visibilityState === "visible") void navigator.wakeLock.request("screen").then((c) => (candado = c)).catch(() => {});
    };
    pedir();
    document.addEventListener("visibilitychange", pedir);
    return () => {
      document.removeEventListener("visibilitychange", pedir);
      void candado?.release();
    };
  }, [empezada]);

  // El navegador sólo deja sonar después de un toque.
  const empezar = () => {
    sonido.current = new AudioContext();
    campana(sonido.current);
    void document.documentElement.requestFullscreen?.().catch(() => {});
    setEmpezada(true);
  };

  const l = laminas.length ? laminas[i % laminas.length] : null;
  return (
    <main className="relative flex h-dvh flex-col overflow-hidden bg-canvas text-ink landscape:flex-row">
      <section className="flex min-h-0 flex-1 flex-col items-center justify-center p-[4vmin]" aria-live="off">
        {l?.tipo === "caso" && (
          <div key={`c${l.caso.id}-${i}`} className="w-full">
            <MarcoComparador antes={`/api/fotos/${l.caso.antesId}`} despues={`/api/fotos/${l.caso.despuesId}`} zona={l.caso.titulo} animar alto="70dvh" />
            <p className="con-remate mt-[3vmin] text-center text-[4.5vmin] font-semibold leading-tight">{l.caso.titulo}</p>
            <p className="mt-1 text-center text-[2.4vmin] text-muted">{l.caso.tiempo} entre una foto y la otra. Los resultados varían en cada persona.</p>
          </div>
        )}
        {l?.tipo === "mensaje" && <p className="con-remate max-w-[22ch] text-balance text-center text-[8vmin] font-semibold leading-[1.15]">{l.texto}</p>}
        {l?.tipo === "llegada" && (
          <div className="flex flex-col items-center gap-[4vmin] text-center">
            <p className="con-remate text-[7vmin] font-semibold leading-tight">¿Ya llegaste? Avísanos</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- código generado en el servidor */}
            <img src={l.qr} alt="Código para escribir «Ya llegué» por WhatsApp" className="size-[44vmin] rounded-2xl border border-line bg-white p-[1.5vmin]" />
            <p className="max-w-[34ch] text-[3.2vmin] text-muted">Apunta la cámara del celular al código y envía el mensaje. Nosotros te llamamos por aquí.</p>
          </div>
        )}
        {!l && <p className="con-remate max-w-[18ch] text-center text-[8vmin] font-semibold leading-[1.15]">Bienvenidos. En un momento te atendemos.</p>}
      </section>

      <aside className="flex shrink-0 items-center justify-between gap-[3vmin] border-line bg-card p-[4vmin] portrait:border-t landscape:w-[30vw] landscape:flex-col landscape:border-l">
        <Image src="/logo.png" alt="Dra. Angélica Gnecco" width={600} height={459} priority className="h-auto w-[26vmin] landscape:w-[20vw]" />
        <p className="text-center">
          <span className="con-remate block text-[9vmin] font-semibold tabular-nums leading-none">{hora ? new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", hour: "numeric", minute: "2-digit", hour12: true }).format(hora) : "\u00a0"}</span>
          <span className="mt-2 block text-[2.6vmin] text-muted first-letter:uppercase">{hora ? new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", weekday: "long", day: "numeric", month: "long" }).format(hora) : "\u00a0"}</span>
        </p>
        <div className="min-h-[14vmin] text-center portrait:hidden">
          {ultimo && (
            <>
              <p className="text-[2.4vmin] text-muted">Pasó a consulta</p>
              <p className="text-[4vmin] font-semibold">{ultimo.nombre}</p>
              <p className="text-[2.4vmin] text-muted">{ultimo.lugar}</p>
            </>
          )}
        </div>
      </aside>

      <div role="status" className={actual ? "absolute inset-0 z-10 flex flex-col items-center justify-center bg-brand p-[5vmin] text-center text-white" : "sr-only"}>
        {actual && (
          <>
            <p className="con-remate text-[17vmin] font-semibold leading-none">{actual.nombre}</p>
            <p className="mt-[4vmin] text-[6vmin]">Puedes pasar</p>
            <p className="mt-[1vmin] text-[5vmin] font-semibold">{actual.lugar}</p>
          </>
        )}
      </div>

      <div className="absolute left-6 top-6 flex flex-col items-start gap-3">
        {!empezada && !actual && (
          <button type="button" onClick={empezar} className="btn-primary">
            Pantalla completa con sonido
          </button>
        )}
        {sinConexion && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-danger">Sin conexión: no se mostrarán los llamados. Revisa el internet o vuelve a ingresar.</p>}
      </div>
    </main>
  );
}
