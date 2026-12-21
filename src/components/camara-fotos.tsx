"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, ImagePlus, LoaderCircle, RefreshCw, RotateCcw, Search, Send, X } from "lucide-react";
import { buscarPacientes, type PacienteEncontrado } from "@/lib/buscar-actions";

type Tipo = "antes" | "despues" | "otra";
type Captura = { foto: Blob; miniatura: Blob; url: string };

const TIPOS: { v: Tipo; l: string }[] = [
  { v: "antes", l: "Antes" },
  { v: "despues", l: "Después" },
  { v: "otra", l: "Otra" },
];

/** Reduce la imagen (lado mayor 1600 px) y arma una miniatura de 360 px, ambas JPEG. */
async function prepararImagen(origen: CanvasImageSource, ancho: number, alto: number): Promise<Captura> {
  const hacer = (maxLado: number, calidad: number) =>
    new Promise<Blob>((ok, fallo) => {
      const k = Math.min(1, maxLado / Math.max(ancho, alto));
      const c = document.createElement("canvas");
      c.width = Math.round(ancho * k);
      c.height = Math.round(alto * k);
      c.getContext("2d")!.drawImage(origen, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? ok(b) : fallo(new Error("No se pudo procesar la imagen."))), "image/jpeg", calidad);
    });
  const [foto, miniatura] = await Promise.all([hacer(1600, 0.85), hacer(360, 0.7)]);
  return { foto, miniatura, url: URL.createObjectURL(foto) };
}

export function CamaraFotos({ inicial }: { inicial: PacienteEncontrado | null }) {
  const video = useRef<HTMLVideoElement>(null);
  const flujo = useRef<MediaStream | null>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const [camara, setCamara] = useState<"apagada" | "encendiendo" | "lista" | "error">("apagada");
  const [frontal, setFrontal] = useState(false);
  const [captura, setCaptura] = useState<Captura | null>(null);

  const [cliente, setCliente] = useState<PacienteEncontrado | null>(inicial);
  const [texto, setTexto] = useState("");
  const [opciones, setOpciones] = useState<PacienteEncontrado[]>([]);
  const [tipo, setTipo] = useState<Tipo>("antes");
  const [zona, setZona] = useState("");
  const [nota, setNota] = useState("");

  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<{ texto: string; sinConsentimiento?: boolean } | null>(null);
  const [enviadas, setEnviadas] = useState<{ n: number; cliente: string } | null>(null);

  const apagar = useCallback(() => {
    flujo.current?.getTracks().forEach((t) => t.stop());
    flujo.current = null;
    setCamara("apagada");
  }, []);

  const encender = useCallback(
    async (usarFrontal: boolean) => {
      flujo.current?.getTracks().forEach((t) => t.stop());
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamara("error");
        return;
      }
      setCamara("encendiendo");
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: usarFrontal ? "user" : { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
        flujo.current = s;
        if (video.current) {
          video.current.srcObject = s;
          await video.current.play().catch(() => {});
        }
        setCamara("lista");
      } catch {
        setCamara("error");
      }
    },
    [],
  );

  useEffect(() => () => flujo.current?.getTracks().forEach((t) => t.stop()), []);

  // Búsqueda de cliente mientras se escribe
  useEffect(() => {
    const q = texto.trim();
    if (cliente || q.length < 2) return;
    let vigente = true;
    const t = setTimeout(async () => {
      const r = await buscarPacientes(q);
      if (vigente) setOpciones(r);
    }, 200);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [texto, cliente]);

  const tomar = async () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    setError(null);
    setCaptura(await prepararImagen(v, v.videoWidth, v.videoHeight));
    apagar();
  };

  const desdeArchivo = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    try {
      const bmp = await createImageBitmap(f);
      setCaptura(await prepararImagen(bmp, bmp.width, bmp.height));
      apagar();
    } catch {
      setError({ texto: "No se pudo leer esa imagen. Usa una foto JPG o PNG." });
    }
  };

  const repetir = () => {
    if (captura) URL.revokeObjectURL(captura.url);
    setCaptura(null);
    setError(null);
    void encender(frontal);
  };

  const enviar = async () => {
    if (!captura || !cliente) return;
    setEnviando(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("pacienteId", String(cliente.id));
      fd.set("tipo", tipo);
      fd.set("zona", zona);
      fd.set("nota", nota);
      fd.set("foto", captura.foto, "foto.jpg");
      fd.set("miniatura", captura.miniatura, "mini.jpg");
      const r = await fetch("/api/fotos", { method: "POST", body: fd });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; sinConsentimiento?: boolean };
      if (!r.ok || !j.ok) {
        setError({ texto: j.error ?? "No se pudo subir la foto.", sinConsentimiento: j.sinConsentimiento });
        return;
      }
      URL.revokeObjectURL(captura.url);
      setCaptura(null);
      setEnviadas((e) => ({ n: (e?.cliente === cliente.nombre ? e.n : 0) + 1, cliente: cliente.nombre }));
      setNota("");
      // Después de una foto "antes" lo habitual es seguir con otra del mismo cliente; se deja todo listo.
      void encender(frontal);
    } catch {
      setError({ texto: "Sin conexión. Revisa tu internet e intenta de nuevo." });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      {/* Cámara */}
      <section className="space-y-3">
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-ink shadow-[var(--shadow-float)]">
          {captura ? (
            // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob)
            <img src={captura.url} alt="Foto tomada" className="size-full object-contain" />
          ) : (
            <video ref={video} playsInline muted className={`size-full object-cover ${frontal ? "-scale-x-100" : ""} ${camara === "lista" ? "" : "invisible"}`} />
          )}
          {!captura && camara !== "lista" && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center text-white/90">
              {camara === "encendiendo" ? (
                <LoaderCircle className="animate-spin" size={32} />
              ) : camara === "error" ? (
                <p className="max-w-xs text-sm">No se pudo abrir la cámara. Permite el acceso en el navegador, o elige una foto de tu galería.</p>
              ) : (
                <button type="button" onClick={() => void encender(frontal)} className="btn-primary h-14 px-8">
                  <Camera size={22} /> Abrir cámara
                </button>
              )}
            </div>
          )}
          {camara === "lista" && !captura && (
            <button
              type="button"
              onClick={() => {
                setFrontal((f) => !f);
                void encender(!frontal);
              }}
              aria-label="Cambiar de cámara"
              className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-black/50 text-white backdrop-blur"
            >
              <RefreshCw size={18} />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {captura ? (
            <button type="button" onClick={repetir} className="btn-ghost">
              <RotateCcw size={18} /> Repetir foto
            </button>
          ) : (
            <button type="button" onClick={tomar} disabled={camara !== "lista"} className="btn-primary h-14 flex-1 justify-center text-base disabled:opacity-50">
              <Camera size={22} /> Tomar foto
            </button>
          )}
          <button type="button" onClick={() => archivo.current?.click()} className="btn-ghost">
            <ImagePlus size={18} /> Elegir de la galería
          </button>
          <input ref={archivo} type="file" accept="image/*" className="hidden" onChange={(e) => void desdeArchivo(e.target.files?.[0])} />
        </div>
      </section>

      {/* Datos y envío */}
      <section className="space-y-5">
        <div className="card space-y-3 p-5">
          <h2 className="section-title">1. ¿De qué cliente es?</h2>
          {cliente ? (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-50 px-4 py-3">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{cliente.nombre}</span>
                <span className="block text-xs text-muted">
                  {cliente.tipoDocumento} {cliente.documento}
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setCliente(null);
                  setTexto("");
                  setOpciones([]);
                }}
                aria-label="Cambiar de cliente"
                className="grid size-9 place-items-center rounded-lg text-muted hover:bg-white hover:text-brand"
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <div className="relative">
              <label className="relative block">
                <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint" />
                <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nombre o cédula del cliente…" autoComplete="off" className="input pl-11" aria-label="Buscar cliente" />
              </label>
              {texto.trim().length >= 2 && (
                <ul className="flotante absolute inset-x-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto p-1.5" role="listbox">
                  {opciones.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={false}
                        onClick={() => {
                          setCliente(p);
                          setOpciones([]);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-brand-50"
                      >
                        <span className="truncate font-semibold">{p.nombre}</span>
                        <span className="shrink-0 text-xs text-muted">
                          {p.tipoDocumento} {p.documento}
                        </span>
                      </button>
                    </li>
                  ))}
                  {opciones.length === 0 && <li className="px-3 py-2 text-sm text-muted">Ningún cliente coincide.</li>}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="card space-y-3 p-5">
          <h2 className="section-title">2. ¿Antes o después?</h2>
          <div className="grid grid-cols-3 gap-2">
            {TIPOS.map((t) => (
              <button
                key={t.v}
                type="button"
                onClick={() => setTipo(t.v)}
                aria-pressed={tipo === t.v}
                className={`h-12 rounded-xl text-[15px] font-semibold transition ${tipo === t.v ? "bg-brand text-white shadow-[var(--shadow-brand)]" : "bg-well text-ink/70 hover:bg-brand-50 hover:text-brand"}`}
              >
                {t.l}
              </button>
            ))}
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="label">Zona o tratamiento</span>
            <input value={zona} onChange={(e) => setZona(e.target.value)} maxLength={120} placeholder="Ej. Rostro · bioestimulación" className="input" />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="label">Nota (opcional)</span>
            <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} className="input" />
          </label>
        </div>

        {error && (
          <div role="alert" className="space-y-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-danger">
            <p>{error.texto}</p>
            {error.sinConsentimiento && cliente && (
              <Link href={`/pacientes/${cliente.id}/consentimiento`} className="inline-block font-semibold underline">
                Firmar el consentimiento fotográfico
              </Link>
            )}
          </div>
        )}
        {enviadas && !error && (
          <p role="status" className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
            <CheckCircle2 size={18} /> {enviadas.n === 1 ? "1 foto subida" : `${enviadas.n} fotos subidas`} a la ficha de {enviadas.cliente}.
          </p>
        )}

        <button type="button" onClick={enviar} disabled={!captura || !cliente || enviando} className="btn-primary h-14 w-full justify-center text-base">
          {enviando ? <LoaderCircle size={20} className="animate-spin" /> : <Send size={20} />}
          {!captura ? "Primero toma la foto" : !cliente ? "Elige el cliente" : "Enviar a la ficha del cliente"}
        </button>
      </section>
    </div>
  );
}
