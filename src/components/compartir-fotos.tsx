"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Download, Send, Sparkles } from "@/components/iconos";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { cargarImagen, dibujarImagen, dibujarVideo, DURACION, FORMATOS, tipoVideo, type Formato, type Piezas } from "@/lib/antes-despues-lienzo";
import { agregarAVitrina, autorizarCompartir } from "@/lib/vitrina-actions";
import { tiempoEntre } from "@/lib/zonas-foto";

export type DatosCompartir = { pacienteId: number; autorizado: boolean; enVitrina: string[] };
type Foto = { id: number; fecha: string };
type Listo = { archivo: File; url: string; compartible: boolean };

/** Arma un video o una imagen con el logo, sin nombre ni documento, y lo deja listo para mandar. */
export function CompartirFotos({ antes, despues, zona, datos }: { antes: Foto; despues: Foto; zona: string; datos: DatosCompartir }) {
  const [abierto, setAbierto] = useState(false);
  if (!abierto)
    return (
      <button type="button" className="btn-primary" onClick={() => setAbierto(true)}>
        <Send size={16} /> Compartir
      </button>
    );
  // La clave reinicia el panel si se eligen otras fotos: lo ya creado no se confunde con las nuevas.
  return <Panel key={`${antes.id}-${despues.id}`} antes={antes} despues={despues} zona={zona} datos={datos} cerrar={() => setAbierto(false)} />;
}

function Panel({ antes, despues, zona, datos, cerrar }: { antes: Foto; despues: Foto; zona: string; datos: DatosCompartir; cerrar: () => void }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const reloj = useRef(0); // inicio de la animación; al grabar vuelve a cero
  const [fotos, setFotos] = useState<Pick<Piezas, "antes" | "despues" | "logo">>();
  const [titulo, setTitulo] = useState(zona);
  const [formato, setFormato] = useState<Formato>("historia");
  const [uso, setUso] = useState<"paciente" | "publicar">("paciente");
  const [grabando, setGrabando] = useState(false);
  const [listo, setListo] = useState<Listo>();
  const [error, setError] = useState<string>();
  const enVitrina = datos.enVitrina.includes(`${antes.id}-${despues.id}`);

  useEffect(() => {
    let vivo = true;
    Promise.all([cargarImagen(`/api/fotos/${antes.id}`), cargarImagen(`/api/fotos/${despues.id}`), cargarImagen("/logo.png")])
      .then(([a, d, logo]) => vivo && setFotos({ antes: a, despues: d, logo }))
      .catch((e: Error) => vivo && setError(e.message));
    return () => {
      vivo = false;
    };
  }, [antes.id, despues.id]);

  const piezas = fotos && { ...fotos, titulo: titulo.trim(), tiempo: tiempoEntre(antes.fecha, despues.fecha), aviso: uso === "publicar" };
  const { w, h } = FORMATOS[formato];

  useEffect(() => {
    const x = lienzo.current?.getContext("2d");
    if (!x || !piezas) return;
    const p = { ...piezas, letra: getComputedStyle(document.body).fontFamily };
    let cuadro = 0;
    reloj.current = performance.now();
    const pintar = () => {
      dibujarVideo(x, p, formato, (performance.now() - reloj.current) % (DURACION + 800));
      cuadro = requestAnimationFrame(pintar);
    };
    pintar();
    return () => cancelAnimationFrame(cuadro);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `piezas` se arma con estos mismos valores
  }, [fotos, titulo, uso, formato]);

  useEffect(() => () => void (listo && URL.revokeObjectURL(listo.url)), [listo]);

  const cambiar = <T,>(f: (v: T) => void) => (v: T) => {
    f(v);
    setListo(undefined);
    setError(undefined);
  };

  const crear = async (que: "video" | "imagen") => {
    if (!piezas || !lienzo.current) return;
    setError(undefined);
    setListo(undefined);
    setGrabando(true);
    try {
      const r = await autorizarCompartir({ pacienteId: datos.pacienteId, antesId: antes.id, despuesId: despues.id, titulo, uso, formato: que });
      if (r.error) throw new Error(r.error);
      const blob = que === "video" ? await grabar(lienzo.current, () => (reloj.current = performance.now())) : await fotoFija({ ...piezas, letra: getComputedStyle(document.body).fontFamily }, formato);
      const tipo = blob.type.split(";")[0];
      const ext = tipo === "video/mp4" ? "mp4" : tipo === "video/webm" ? "webm" : "jpg";
      const archivo = new File([blob], `antes-y-despues.${ext}`, { type: tipo });
      setListo({ archivo, url: URL.createObjectURL(archivo), compartible: !!navigator.canShare?.({ files: [archivo] }) });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo crear.");
    }
    setGrabando(false);
  };

  const opcion = "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-well px-4 py-2 text-sm font-semibold has-[:checked]:bg-brand-50 has-[:checked]:text-brand has-[:disabled]:cursor-default has-[:disabled]:opacity-60";
  return (
    <div className="grid gap-6 rounded-xl border border-line p-4 sm:p-5 md:grid-cols-[240px_minmax(0,1fr)]">
      <div className="mx-auto w-full max-w-60">
        <canvas ref={lienzo} width={w} height={h} role="img" aria-label="Vista previa del antes y después" className="w-full rounded-xl bg-well" />
      </div>
      <div className="space-y-5">
        <fieldset className="space-y-2" disabled={grabando}>
          <legend className="label mb-1">¿Para qué es?</legend>
          <div className="flex flex-wrap gap-2">
            <label className={opcion}>
              <input type="radio" name="uso" checked={uso === "paciente"} onChange={() => cambiar(setUso)("paciente")} /> Para el paciente
            </label>
            <label className={opcion}>
              <input type="radio" name="uso" disabled={!datos.autorizado} checked={uso === "publicar"} onChange={() => cambiar(setUso)("publicar")} /> Para publicar
            </label>
          </div>
          {!datos.autorizado && (
            <p className="text-sm text-muted">
              Para publicarlo o mostrarlo a otros, falta su autorización.{" "}
              <Link href={`/pacientes/${datos.pacienteId}/consentimiento?tipo=difusion`} className="font-semibold text-brand hover:underline">
                Firmarla ahora
              </Link>
            </p>
          )}
        </fieldset>
        <fieldset className="space-y-2" disabled={grabando}>
          <legend className="label mb-1">Forma</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(FORMATOS) as Formato[]).map((k) => (
              <label key={k} className={opcion}>
                <input type="radio" name="formato" checked={formato === k} onChange={() => cambiar(setFormato)(k)} /> {FORMATOS[k].l}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-1.5">
          <span className="label">Título (sin el nombre del paciente)</span>
          <input className="input" value={titulo} maxLength={80} disabled={grabando} onChange={(e) => cambiar(setTitulo)(e.target.value)} />
        </label>
        {error && (
          <p role="alert" className="rounded-lg bg-rose-50 px-4 py-3 text-sm font-medium text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={listo ? "btn-ghost" : "btn-primary"} disabled={!fotos || grabando || !tipoVideo()} onClick={() => void crear("video")}>
            {grabando ? "Creando, unos segundos…" : "Crear video"}
          </button>
          <button type="button" className="btn-ghost" disabled={!fotos || grabando} onClick={() => void crear("imagen")}>
            Crear imagen
          </button>
          <button type="button" className="btn-ghost" onClick={cerrar} disabled={grabando}>
            Cerrar
          </button>
        </div>
        {listo && (
          <div role="status" className="space-y-3 rounded-lg bg-emerald-50 p-4">
            <p className="font-semibold text-emerald-900">{listo.archivo.type.startsWith("video") ? "Video listo" : "Imagen lista"}</p>
            <div className="flex flex-wrap gap-2">
              {listo.compartible && (
                <button type="button" className="btn-primary" onClick={() => void navigator.share({ files: [listo.archivo] }).catch(() => {})}>
                  <Send size={16} /> Enviar
                </button>
              )}
              <a href={listo.url} download={listo.archivo.name} className={listo.compartible ? "btn-ghost" : "btn-primary"}>
                <Download size={16} /> Descargar
              </a>
            </div>
            <p className="text-sm text-emerald-900">
              {listo.archivo.type === "video/webm"
                ? "Este navegador crea un formato que WhatsApp puede rechazar. Ábrelo en Safari o Chrome actualizado, o usa la imagen."
                : listo.compartible
                  ? "Al tocar «Enviar» eliges WhatsApp, Instagram o la aplicación que quieras."
                  : "Descárgalo y adjúntalo en el chat del paciente."}
            </p>
          </div>
        )}
        {datos.autorizado &&
          (enVitrina ? (
            <p className="text-sm text-muted">
              Ya está en la{" "}
              <Link href="/vitrina" className="font-semibold text-brand hover:underline">
                vitrina de resultados
              </Link>
              .
            </p>
          ) : (
            <ActionForm action={agregarAVitrina} exito="Agregado a la vitrina.">
              <input type="hidden" name="pacienteId" value={datos.pacienteId} />
              <input type="hidden" name="antesId" value={antes.id} />
              <input type="hidden" name="despuesId" value={despues.id} />
              <input type="hidden" name="titulo" value={titulo} />
              <SubmitButton>
                <Sparkles size={16} /> Agregar a la vitrina
              </SubmitButton>
            </ActionForm>
          ))}
      </div>
    </div>
  );
}

/** Graba el lienzo en tiempo real, desde el primer cuadro. */
async function grabar(c: HTMLCanvasElement, alIniciar: () => void): Promise<Blob> {
  const tipo = tipoVideo();
  if (!tipo) throw new Error("Este navegador no crea videos. Usa la imagen.");
  const flujo = c.captureStream(30);
  const g = new MediaRecorder(flujo, { mimeType: tipo, videoBitsPerSecond: 6_000_000 });
  const trozos: Blob[] = [];
  g.ondataavailable = (e) => e.data.size && trozos.push(e.data);
  const fin = new Promise<Blob>((ok, mal) => {
    g.onstop = () => (document.hidden || !trozos.length ? mal(new Error("Se interrumpió. Deja esta pantalla abierta mientras se crea.")) : ok(new Blob(trozos, { type: tipo })));
    g.onerror = () => mal(new Error("No se pudo crear el video. Usa la imagen."));
  });
  alIniciar();
  g.start();
  const salir = () => document.hidden && g.state !== "inactive" && g.stop();
  document.addEventListener("visibilitychange", salir);
  const t = setTimeout(() => g.state !== "inactive" && g.stop(), DURACION);
  try {
    return await fin;
  } finally {
    clearTimeout(t);
    document.removeEventListener("visibilitychange", salir);
    flujo.getTracks().forEach((x) => x.stop());
  }
}

function fotoFija(p: Piezas, f: Formato) {
  const c = document.createElement("canvas");
  c.width = FORMATOS[f].w;
  c.height = FORMATOS[f].h;
  dibujarImagen(c.getContext("2d")!, p, f);
  return new Promise<Blob>((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo crear la imagen."))), "image/jpeg", 0.92));
}
