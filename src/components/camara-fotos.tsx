"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Camera, CheckCircle2, ImagePlus, LoaderCircle, RefreshCw, Search, X } from "@/components/iconos";
import { ComparadorFotos } from "@/components/comparador-fotos";
import { buscarPacientes, type PacienteEncontrado } from "@/lib/buscar-actions";
import { datosFotos, type DatosFotos } from "@/lib/fotos-actions";
import { claveZona, ZONAS_FOTO, type FotoClinica } from "@/lib/zonas-foto";

type Tipo = "antes" | "despues" | "otra";
type Toma = {
  clave: string;
  paciente: PacienteEncontrado;
  tipo: Tipo;
  zona: string;
  nota: string;
  foto: Blob;
  miniatura: Blob;
  url: string;
  estado: "espera" | "subiendo" | "lista" | "error";
  error?: string;
  sinRed?: boolean;
  id?: number;
};

const TIPOS: { v: Tipo; l: string }[] = [
  { v: "antes", l: "Antes" },
  { v: "despues", l: "Después" },
  { v: "otra", l: "Otra" },
];
const nombreTipo = (t: Tipo) => TIPOS.find((x) => x.v === t)!.l;

/** Las fotos clínicas no se borran: este margen permite descartar una movida antes de que entre a la ficha. */
const MARGEN_DESHACER = 4_000;

/** Reduce la imagen (lado mayor 1600 px) y arma una miniatura de 360 px, ambas JPEG. Con `proporcion` recorta al centro, como se ve en pantalla. */
async function prepararImagen(origen: CanvasImageSource, ancho: number, alto: number, proporcion?: number) {
  let w = ancho;
  let h = alto;
  if (proporcion) {
    if (ancho / alto > proporcion) w = alto * proporcion;
    else h = ancho / proporcion;
  }
  const hacer = (maxLado: number, calidad: number) =>
    new Promise<Blob>((ok, fallo) => {
      const k = Math.min(1, maxLado / Math.max(w, h));
      const c = document.createElement("canvas");
      c.width = Math.round(w * k);
      c.height = Math.round(h * k);
      c.getContext("2d")!.drawImage(origen, (ancho - w) / 2, (alto - h) / 2, w, h, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? ok(b) : fallo(new Error("No se pudo procesar la imagen."))), "image/jpeg", calidad);
    });
  const [foto, miniatura] = await Promise.all([hacer(1600, 0.85), hacer(360, 0.7)]);
  return { foto, miniatura, url: URL.createObjectURL(foto) };
}

/** La última foto «antes» de esa zona: sirve de guía para repetir el encuadre. */
const fotoGuia = (fotos: FotoClinica[], zona: string) => fotos.find((f) => f.tipo === "antes" && claveZona(f.zona) === claveZona(zona)) ?? null;

export function CamaraFotos({ inicial, datosIniciales, deHoy, practica = false }: { inicial: PacienteEncontrado | null; datosIniciales: DatosFotos | null; deHoy: (PacienteEncontrado & { hora: string })[]; practica?: boolean }) {
  // La práctica usa la misma cámara; sólo cambia dónde se guarda.
  const api = practica ? "/api/fotos/practica" : "/api/fotos";
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const visor = useRef<HTMLDivElement>(null);
  const flujo = useRef<MediaStream | null>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const camaraNativa = useRef<HTMLInputElement>(null);
  const [camara, setCamara] = useState<"apagada" | "encendiendo" | "lista" | "error">("apagada");
  const [frontal, setFrontal] = useState(false);
  const [disparos, setDisparos] = useState(0);

  const [paciente, setPaciente] = useState<PacienteEncontrado | null>(inicial);
  const [datos, setDatos] = useState<DatosFotos | null>(datosIniciales);
  const [texto, setTexto] = useState("");
  const [opciones, setOpciones] = useState<PacienteEncontrado[]>([]);
  const [zona, setZona] = useState("");
  const [otraZona, setOtraZona] = useState(false);
  const [tipo, setTipo] = useState<Tipo>("antes");
  const [nota, setNota] = useState("");
  const [conGuia, setConGuia] = useState(true);
  const [aviso, setAviso] = useState<string | null>(null);

  const [tomas, setTomas] = useState<Toma[]>([]);
  const enEspera = useRef(new Map<string, { toma: Toma; reloj: ReturnType<typeof setTimeout> }>());
  const pacienteActual = useRef(inicial?.id ?? 0);
  const conocidas = useRef(new Set((datosIniciales?.fotos ?? []).map((f) => f.id)));
  const [celular, setCelular] = useState(false);
  const [llegada, setLlegada] = useState<FotoClinica | null>(null);

  /* ───────────── Subida ───────────── */

  const cambiar = useCallback((clave: string, c: Partial<Toma>) => setTomas((ts) => ts.map((t) => (t.clave === clave ? { ...t, ...c } : t))), []);

  const subir = useCallback(
    async (t: Toma) => {
      const espera = enEspera.current.get(t.clave);
      if (espera) clearTimeout(espera.reloj);
      enEspera.current.delete(t.clave);
      cambiar(t.clave, { estado: "subiendo", error: undefined, sinRed: false });
      const fd = new FormData();
      fd.set("pacienteId", String(t.paciente.id));
      fd.set("tipo", t.tipo);
      fd.set("zona", t.zona);
      fd.set("nota", t.nota);
      fd.set("foto", t.foto, "foto.jpg");
      fd.set("miniatura", t.miniatura, "mini.jpg");
      try {
        const r = await fetch(api, { method: "POST", body: fd });
        const j = (await r.json().catch(() => ({}))) as { ok?: boolean; id?: number; error?: string };
        if (r.ok && j.id) conocidas.current.add(j.id);
        cambiar(t.clave, r.ok && j.ok ? { estado: "lista", id: j.id } : { estado: "error", error: j.error ?? "No se pudo subir la foto." });
        if (practica && r.ok) router.refresh(); // actualiza el álbum
      } catch {
        cambiar(t.clave, { estado: "error", sinRed: true, error: "Sin internet. Sube sola cuando vuelva la conexión." });
      }
    },
    [cambiar, api, practica, router],
  );

  const agregar = (imagen: { foto: Blob; miniatura: Blob; url: string }) => {
    if (!paciente) return;
    const toma: Toma = { clave: crypto.randomUUID(), paciente, tipo, zona: zona.trim(), nota: nota.trim(), estado: "espera", ...imagen };
    enEspera.current.set(toma.clave, { toma, reloj: setTimeout(() => void subir(toma), MARGEN_DESHACER) });
    setTomas((ts) => [toma, ...ts]);
    setNota("");
    setAviso(null);
  };

  const deshacer = (t: Toma) => {
    const espera = enEspera.current.get(t.clave);
    if (!espera) return; // ya salió
    clearTimeout(espera.reloj);
    enEspera.current.delete(t.clave);
    URL.revokeObjectURL(t.url);
    setTomas((ts) => ts.filter((x) => x.clave !== t.clave));
  };

  // Al salir de la pantalla no se pierde nada: lo que esperaba sube de una vez.
  useEffect(() => {
    const pendientes = enEspera.current;
    return () => {
      for (const { toma } of [...pendientes.values()]) void subir(toma);
      flujo.current?.getTracks().forEach((p) => p.stop());
    };
  }, [subir]);

  // Cerrar la pestaña sí las perdería: se avisa. Y al volver internet se reintenta solo.
  useEffect(() => {
    const sinSubir = tomas.filter((t) => t.estado !== "lista");
    if (!sinSubir.length) return;
    const antesDeCerrar = (e: BeforeUnloadEvent) => e.preventDefault();
    const conRed = () => sinSubir.filter((t) => t.sinRed).forEach((t) => void subir(t));
    window.addEventListener("beforeunload", antesDeCerrar);
    window.addEventListener("online", conRed);
    return () => {
      window.removeEventListener("beforeunload", antesDeCerrar);
      window.removeEventListener("online", conRed);
    };
  }, [tomas, subir]);

  // Con «Usar mi celular» abierto, el computador pregunta cada tres segundos si llegó una foto nueva.
  const idPaciente = paciente?.id;
  useEffect(() => {
    if (!celular || !idPaciente) return;
    let vigente = true;
    const mirar = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch(practica ? api : `${api}?paciente=${idPaciente}`, { cache: "no-store" });
        if (!r.ok) return;
        const d = (await r.json()) as DatosFotos;
        if (!vigente) return;
        const nueva = d.fotos.find((f) => !conocidas.current.has(f.id));
        d.fotos.forEach((f) => conocidas.current.add(f.id));
        setDatos(d);
        if (nueva) {
          setLlegada(nueva);
          if (practica) router.refresh();
        }
      } catch {
        /* sin red: se intenta en la próxima vuelta */
      }
    };
    void mirar();
    const reloj = setInterval(() => void mirar(), 3_000);
    return () => {
      vigente = false;
      clearInterval(reloj);
    };
  }, [celular, idPaciente, api, practica, router]);

  /* ───────────── Cámara ───────────── */

  const encender = async (usarFrontal: boolean) => {
    flujo.current?.getTracks().forEach((t) => t.stop());
    if (!navigator.mediaDevices?.getUserMedia) return setCamara("error");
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
  };

  const tomar = async () => {
    const v = video.current;
    const caja = visor.current;
    if (!v?.videoWidth || !caja) return;
    setDisparos((n) => n + 1);
    navigator.vibrate?.(40);
    agregar(await prepararImagen(v, v.videoWidth, v.videoHeight, caja.clientWidth / caja.clientHeight));
  };

  const desdeArchivos = async (lista: FileList | null, entrada: HTMLInputElement) => {
    let malas = 0;
    for (const f of [...(lista ?? [])]) {
      try {
        const bmp = await createImageBitmap(f);
        agregar(await prepararImagen(bmp, bmp.width, bmp.height));
      } catch {
        malas++;
      }
    }
    entrada.value = "";
    if (malas) setAviso("No se pudo leer una imagen. Usa fotos JPG o PNG.");
  };

  /* ───────────── Paciente y zona ───────────── */

  const suyas = tomas.filter((t) => t.paciente.id === paciente?.id);
  // Las que ya tenía más las guardadas ahora: así también sirven de guía si el «después» es el mismo día.
  const fotos: FotoClinica[] = [...suyas.flatMap((t) => (t.id ? [{ id: t.id, tipo: t.tipo, zona: t.zona, fecha: "hoy" }] : [])), ...(datos?.fotos ?? [])];

  const elegirZona = (z: string) => {
    setZona(z);
    // Si ya hay un «antes» de esa zona, lo que sigue es el «después».
    setTipo(z && fotoGuia(fotos, z) ? "despues" : "antes");
    if (z && camara === "apagada") void encender(frontal);
    // En el celular la cámara queda debajo de las zonas: se lleva a la vista.
    if (z && window.innerWidth < 1024) requestAnimationFrame(() => visor.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }));
  };

  const elegirPaciente = async (p: PacienteEncontrado) => {
    pacienteActual.current = p.id;
    setPaciente(p);
    setDatos(null);
    setLlegada(null);
    setCelular(false);
    setOpciones([]);
    setTexto("");
    setZona("");
    setOtraZona(false);
    setAviso(null);
    try {
      const d = await datosFotos(p.id);
      if (pacienteActual.current !== p.id) return;
      conocidas.current = new Set(d.fotos.map((f) => f.id));
      setDatos(d);
    } catch {
      if (pacienteActual.current !== p.id) return;
      setPaciente(null);
      setAviso("No se pudo abrir la ficha. Revisa tu internet y vuelve a elegir al paciente.");
    }
  };

  const soltarPaciente = () => {
    pacienteActual.current = 0;
    flujo.current?.getTracks().forEach((t) => t.stop());
    setCamara("apagada");
    setPaciente(null);
    setDatos(null);
    setZona("");
  };

  useEffect(() => {
    const q = texto.trim();
    if (q.length < 2) return;
    let vigente = true;
    const t = setTimeout(async () => {
      const r = await buscarPacientes(q);
      if (vigente) setOpciones(r);
    }, 200);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [texto]);

  const deOtros = tomas.filter((t) => t.paciente.id !== paciente?.id && t.estado !== "lista");
  const zonasUsadas = [...new Map([...fotos, ...suyas].filter((f) => f.zona).map((f) => [claveZona(f.zona), f.zona!])).values()];
  const zonas = [...zonasUsadas, ...ZONAS_FOTO.filter((z) => !zonasUsadas.some((u) => claveZona(u) === claveZona(z)))];
  const guia = tipo === "despues" && zona ? fotoGuia(fotos, zona) : null;
  const listo = !!paciente && !!datos?.autorizado && !!zona.trim();
  const recien = suyas.find((t) => t.tipo === "despues" && fotoGuia(fotos, t.zona));
  const guiaReciente = recien && fotoGuia(fotos, recien.zona);
  const guiaLlegada = llegada?.tipo === "despues" ? fotoGuia(fotos, llegada.zona ?? "") : null;

  /* ───────────── Paso 1: el paciente ───────────── */

  if (!paciente) {
    return (
      <div className="max-w-3xl space-y-6">
        {aviso && (
          <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-danger">
            {aviso}
          </p>
        )}
        <Tira tomas={deOtros} conPaciente onDeshacer={deshacer} onReintentar={subir} />
        <section className="card space-y-4 p-5">
          <h2 className="section-title">¿A quién le vas a tomar la foto?</h2>
          <label className="relative block">
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint" />
            <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nombre o cédula" autoComplete="off" className="input h-13 pl-11 text-base" aria-label="Buscar paciente" />
          </label>
          {texto.trim().length >= 2 ? (
            <Personas lista={opciones} vacio="Ningún paciente coincide." onElegir={elegirPaciente} />
          ) : (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-muted">Con cita hoy</h3>
              <Personas lista={deHoy} vacio="Hoy no hay citas en esta sede. Busca al paciente por su nombre." onElegir={elegirPaciente} />
            </div>
          )}
        </section>
      </div>
    );
  }

  /* ───────────── Pasos 2 y 3: zona y fotos ───────────── */

  return (
    <div className="space-y-5">
      <div className="card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <p className="min-w-0">
          <span className="block truncate text-lg font-bold">{paciente.nombre}</span>
          <span className="block text-sm text-muted">
            {paciente.tipoDocumento} {paciente.documento}
          </span>
        </p>
        <div className="flex flex-wrap gap-2">
          {datos?.autorizado && (
            <button type="button" onClick={() => setCelular(!celular)} aria-expanded={celular} className="btn-ghost hidden lg:inline-flex">
              <Camera size={16} /> Usar mi celular
            </button>
          )}
          {!practica && !!(datos?.fotos.length || suyas.length) && (
            <Link href={`/pacientes/${paciente.id}/fotos`} className="btn-ghost">
              Ver sus fotos
            </Link>
          )}
          {!practica && (
            <button type="button" onClick={soltarPaciente} className="btn-ghost">
              <X size={16} /> Otro paciente
            </button>
          )}
        </div>
      </div>
      <Tira tomas={deOtros} conPaciente onDeshacer={deshacer} onReintentar={subir} />
      {celular && (
        <section className="card grid items-center gap-6 p-5 lg:grid-cols-[auto_minmax(0,1fr)]">
          <CodigoCelular ruta={practica ? "/fotos/practica" : `/fotos?paciente=${paciente.id}`} />
          <div className="space-y-3" role="status">
            {llegada ? (
              <>
                <h2 className="section-title">
                  Llegó desde el celular: {llegada.zona}, {nombreTipo(llegada.tipo as Tipo).toLowerCase()}
                </h2>
                {guiaLlegada ? (
                  <ComparadorFotos key={llegada.id} zona={llegada.zona ?? ""} antes={[{ src: `${api}/${guiaLlegada.id}`, etiqueta: guiaLlegada.fecha }]} despues={[{ src: `${api}/${llegada.id}`, etiqueta: "Ahora" }]} />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- foto protegida por sesión
                  <img src={`${api}/${llegada.id}`} alt={`${llegada.zona ?? "Foto"}, recién tomada`} className="max-h-[60dvh] rounded-xl object-contain" />
                )}
              </>
            ) : (
              <>
                <h2 className="section-title">Toma la foto con tu celular y mírala aquí</h2>
                <ol className="list-decimal space-y-1.5 pl-5">
                  <li>Abre la cámara del celular y apunta al código.</li>
                  <li>Entra con tu usuario, si te lo pide.</li>
                  <li>Toca la zona y toma la foto. Aparece sola en esta pantalla.</li>
                </ol>
                <p className="flex items-center gap-2 text-sm text-muted">
                  <LoaderCircle size={16} className="animate-spin" /> Esperando la foto…
                </p>
              </>
            )}
          </div>
        </section>
      )}

      {!datos ? (
        <p className="flex items-center gap-2 text-muted">
          <LoaderCircle size={18} className="animate-spin" /> Abriendo su ficha…
        </p>
      ) : !datos.autorizado ? (
        <section className="card max-w-2xl space-y-3 p-6">
          <h2 className="section-title">Falta que autorice las fotos</h2>
          <p>{paciente.nombre} no tiene firmado el consentimiento fotográfico. Se firma aquí mismo, con el dedo, y vuelves a la cámara.</p>
          <Link href={`/pacientes/${paciente.id}/consentimiento?tipo=imagenes`} className="btn-primary">
            Firmar el consentimiento fotográfico
          </Link>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
          <section className="space-y-5">
            <div className="card space-y-3 p-5">
              <h2 className="section-title">¿Qué zona?</h2>
              <div className="flex flex-wrap gap-2">
                {zonas.map((z) => (
                  <button key={z} type="button" aria-pressed={!otraZona && claveZona(zona) === claveZona(z)} onClick={() => { setOtraZona(false); elegirZona(z); }} className="ficha-foto">
                    {z}
                  </button>
                ))}
                <button type="button" aria-pressed={otraZona} onClick={() => { setOtraZona(true); elegirZona(""); }} className="ficha-foto">
                  Otra zona
                </button>
              </div>
              {otraZona && (
                <input autoFocus value={zona} onChange={(e) => setZona(e.target.value)} onBlur={() => zona.trim() && elegirZona(zona)} maxLength={120} placeholder="Ej. Cicatriz en el brazo derecho" className="input" aria-label="Escribe la zona" />
              )}
            </div>
            {zona && (
              <div className="card space-y-3 p-5">
                <h2 className="section-title">¿Antes o después?</h2>
                <div className="grid grid-cols-3 gap-2">
                  {TIPOS.map((t) => (
                    <button key={t.v} type="button" onClick={() => setTipo(t.v)} aria-pressed={tipo === t.v} className="ficha-foto h-12 justify-center">
                      {t.l}
                    </button>
                  ))}
                </div>
                {guia && (
                  <label className="flex cursor-pointer items-center gap-3 text-sm">
                    <input type="checkbox" checked={conGuia} onChange={(e) => setConGuia(e.target.checked)} className="size-5 accent-brand" />
                    <span>Mostrar encima la foto de antes ({guia.fecha}), para repetir el mismo encuadre</span>
                  </label>
                )}
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-brand">Agregar una nota a la próxima foto</summary>
                  <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} className="input mt-2" aria-label="Nota" />
                </details>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <div ref={visor} className="relative aspect-[3/4] max-h-[62dvh] w-full scroll-mt-20 lg:max-h-[70dvh] overflow-hidden rounded-2xl bg-ink sm:aspect-[4/3]">
              <video ref={video} playsInline muted className={`size-full object-cover ${frontal ? "-scale-x-100" : ""} ${camara === "lista" ? "" : "invisible"}`} />
              {guia && conGuia && camara === "lista" && (
                // eslint-disable-next-line @next/next/no-img-element -- foto protegida por sesión
                <img src={`${api}/${guia.id}`} alt="Guía: foto de antes" className={`pointer-events-none absolute inset-0 size-full object-cover opacity-35 ${frontal ? "-scale-x-100" : ""}`} />
              )}
              {disparos > 0 && <span key={disparos} aria-hidden className="destello pointer-events-none absolute inset-0 bg-white" />}
              {camara !== "lista" && (
                <div className="absolute inset-0 grid place-items-center p-6 text-center text-white/90">
                  {!zona ? (
                    <p className="max-w-xs text-lg font-semibold">Toca una zona y se abre la cámara</p>
                  ) : camara === "encendiendo" ? (
                    <LoaderCircle className="animate-spin" size={32} />
                  ) : (
                    <div className="max-w-xs space-y-4">
                      {camara === "error" && <p className="text-sm">No se pudo abrir la cámara aquí. Permite el acceso en el navegador o usa la cámara del celular.</p>}
                      <button type="button" onClick={() => void encender(frontal)} className="btn-primary">
                        <Camera size={20} /> Abrir la cámara
                      </button>
                      {camara === "error" && (
                        <button type="button" onClick={() => camaraNativa.current?.click()} className="btn-ghost">
                          Usar la cámara del celular
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
              {camara === "lista" && (
                <button type="button" onClick={() => { setFrontal(!frontal); void encender(!frontal); }} aria-label="Cambiar de cámara" className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-black/50 text-white">
                  <RefreshCw size={18} />
                </button>
              )}
              {camara === "lista" && zona && (
                <span className="absolute left-3 top-3 rounded-lg bg-black/55 px-3 py-1.5 text-sm font-semibold text-white">
                  {zona}, {nombreTipo(tipo).toLowerCase()}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={() => void tomar()} disabled={camara !== "lista" || !listo} className="btn-primary h-16 flex-1 text-lg disabled:opacity-50">
                <Camera size={24} /> Tomar foto
              </button>
              <button type="button" onClick={() => galeria.current?.click()} disabled={!listo} className="btn-ghost h-16 disabled:opacity-50">
                <ImagePlus size={18} /> Subir de la galería
              </button>
            </div>
            <input ref={galeria} data-galeria type="file" accept="image/*" multiple disabled={!listo} className="hidden" onChange={(e) => void desdeArchivos(e.target.files, e.target)} />
            <input ref={camaraNativa} type="file" accept="image/*" capture="environment" disabled={!listo} className="hidden" onChange={(e) => void desdeArchivos(e.target.files, e.target)} />
            {aviso && (
              <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-danger">
                {aviso}
              </p>
            )}
            <Tira tomas={suyas} onDeshacer={deshacer} onReintentar={subir} />
            {suyas.length === 0 && <p className="text-sm text-muted">Cada foto se guarda sola en la ficha. Si sale movida, tienes unos segundos para deshacerla.</p>}
          </section>

          {recien && guiaReciente && (
            <section className="card space-y-4 p-5 lg:col-span-2">
              <div>
                <h2 className="section-title">Así cambió: {recien.zona}</h2>
                <p className="text-sm text-muted">Arrastra la línea para mostrárselo al paciente.</p>
              </div>
              <ComparadorFotos key={recien.clave} zona={recien.zona} antes={[{ src: `${api}/${guiaReciente.id}`, etiqueta: guiaReciente.fecha }]} despues={[{ src: recien.url, etiqueta: "Ahora" }]} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}

/** Código QR con la dirección de esta misma pantalla. No lleva claves: el celular entra con su propio usuario. */
function CodigoCelular({ ruta }: { ruta: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let vigente = true;
    void import("qrcode").then(async (q) => {
      const u = await q.toDataURL(new URL(ruta, window.location.origin).href, { width: 440, margin: 1, color: { dark: "#0F172A" } });
      if (vigente) setSrc(u);
    });
    return () => {
      vigente = false;
    };
  }, [ruta]);
  return (
    <div className="size-55 rounded-xl border border-line bg-white p-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- generado en el navegador */}
      {src && <img src={src} alt="Código QR para abrir la cámara en el celular" className="size-full" />}
    </div>
  );
}

function Personas({ lista, vacio, onElegir }: { lista: (PacienteEncontrado & { hora?: string })[]; vacio: string; onElegir: (p: PacienteEncontrado) => void }) {
  if (!lista.length) return <p className="text-sm text-muted">{vacio}</p>;
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {lista.map((p) => (
        <li key={p.id}>
          <button type="button" onClick={() => onElegir(p)} className="flex min-h-16 w-full items-center gap-3 rounded-xl bg-well px-4 py-2 text-left transition hover:bg-brand-50">
            {p.hora && <span className="shrink-0 font-bold text-brand">{p.hora}</span>}
            <span className="min-w-0">
              <span className="block truncate font-semibold">{p.nombre}</span>
              <span className="block text-xs text-muted">
                {p.tipoDocumento} {p.documento}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Las fotos recién tomadas y si ya están en la ficha. */
function Tira({ tomas, conPaciente = false, onDeshacer, onReintentar }: { tomas: Toma[]; conPaciente?: boolean; onDeshacer: (t: Toma) => void; onReintentar: (t: Toma) => void }) {
  if (!tomas.length) return null;
  const guardadas = tomas.filter((t) => t.estado === "lista").length;
  return (
    <div className="space-y-2">
      <p role="status" className="text-sm font-semibold text-success">
        {guardadas > 0 && (guardadas === 1 ? "1 foto guardada en la ficha" : `${guardadas} fotos guardadas en la ficha`)}
      </p>
      <ul className="flex gap-3 overflow-x-auto overscroll-x-contain pb-2">
        {tomas.map((t) => (
          <li key={t.clave} className="card w-28 shrink-0 sm:w-36 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local */}
            <img src={t.url} alt={`${nombreTipo(t.tipo)}, ${t.zona}`} className="aspect-square w-full object-cover" />
            <div className="space-y-1 p-2 text-xs">
              <p className="truncate font-semibold">{conPaciente ? t.paciente.nombre : `${t.zona}, ${nombreTipo(t.tipo).toLowerCase()}`}</p>
              {t.estado === "espera" && (
                <button type="button" onClick={() => onDeshacer(t)} className="min-h-9 w-full rounded-lg bg-well font-semibold text-brand">
                  Deshacer
                </button>
              )}
              {t.estado === "subiendo" && (
                <p className="flex min-h-9 items-center gap-1.5 text-muted">
                  <LoaderCircle size={14} className="animate-spin" /> Guardando…
                </p>
              )}
              {t.estado === "lista" && (
                <p className="flex min-h-9 items-center gap-1.5 font-semibold text-success">
                  <CheckCircle2 size={14} /> En la ficha
                </p>
              )}
              {t.estado === "error" && (
                <>
                  <p className="flex gap-1 text-danger">
                    <AlertTriangle size={14} className="shrink-0" /> {t.error}
                  </p>
                  <button type="button" onClick={() => onReintentar(t)} className="min-h-9 w-full rounded-lg bg-well font-semibold text-brand">
                    Reintentar
                  </button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
