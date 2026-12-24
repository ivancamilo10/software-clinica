"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LoaderCircle, Plus, Trash2 } from "@/components/iconos";
import { MAX_LETRAS, MAX_SERVICIOS } from "@/lib/lista-servicios";
import { guardarServicios, leerServicios } from "@/lib/servicios-actions";
import { Aviso } from "./ui";

type Fila = { id: number; nombre: string; precio: string; minutos: string; existe: boolean };
const EJEMPLO = "Consulta dermatológica 250 mil 30 min\nLáser para manchas 650.000\nToxina botulínica tercio superior 1.200.000\nLimpieza facial profunda - $180.000 (1 hora)";
const miles = (s: string) => s.replace(/\D/g, "").slice(0, 9).replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+$)/g, ".");
const pesos = (s: string) => Number(s.replace(/\./g, ""));

/** Lista de precios → servicios. La IA propone; nada se guarda hasta que una persona revisa. */
export function CargarServicios({ ia }: { ia: boolean }) {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leyendo, leer] = useTransition();
  const [guardando, guardar] = useTransition();
  const [sig, setSig] = useState(0);

  const pedir = () =>
    leer(async () => {
      setError(null);
      const r = await leerServicios(texto);
      if (r.error) return setError(r.error);
      setAviso(r.aviso ?? null);
      setFilas(r.filas.map((f, i) => ({ id: i, nombre: f.nombre, precio: f.precio ? miles(String(f.precio)) : "", minutos: f.minutos ? String(f.minutos) : "", existe: f.existe })));
      setSig(r.filas.length);
    });
  const cambiar = (id: number, d: Partial<Fila>) => setFilas((l) => l!.map((f) => (f.id === id ? { ...f, ...d } : f)));

  const nuevas = filas?.filter((f) => !f.existe) ?? [];
  const faltan = nuevas.filter((f) => pesos(f.precio) < 1000 || f.nombre.trim().length < 3).length;
  const enviar = () =>
    guardar(async () => {
      setError(null);
      const r = await guardarServicios(nuevas.map((f) => ({ nombre: f.nombre, precio: pesos(f.precio), minutos: f.minutos ? Number(f.minutos) : null })));
      if (r.error) return setError(r.error);
      router.push("/convenios?ok=servicios");
    });

  if (!filas)
    return (
      <section className="card space-y-4 p-5">
        <label className="block">
          <span className="label">Tu lista de precios</span>
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={12} maxLength={MAX_LETRAS} className="input mt-1 h-auto py-3 text-base leading-relaxed" placeholder={EJEMPLO} />
        </label>
        <p className="text-sm text-muted">Sirve lo que copies de Excel, Word o WhatsApp, un servicio por renglón. {ia ? "La IA corrige los nombres y sugiere cuánto dura cada cita; los precios salen sólo de lo que escribas." : "La IA no está conectada: se leen el nombre, el precio y los minutos que escribas."}</p>
        {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
        <button type="button" onClick={pedir} disabled={leyendo || texto.trim().length < 3} className="btn-primary">
          {leyendo && <LoaderCircle size={18} className="animate-spin" />}
          {leyendo ? "Leyendo la lista" : "Armar los servicios"}
        </button>
      </section>
    );

  return (
    <section className="space-y-4">
      {aviso && <Aviso tono="aviso">{aviso}</Aviso>}
      <div className="card divide-y divide-line">
        <div className="hidden grid-cols-[minmax(0,1fr)_10rem_7rem_2.75rem] gap-3 px-5 py-3 text-sm font-semibold text-muted lg:grid">
          <span>Servicio</span>
          <span>Precio</span>
          <span>Minutos</span>
        </div>
        {filas.map((f) => (
          <div key={f.id} className="grid grid-cols-[minmax(0,1fr)_6rem_2.75rem] items-start gap-3 px-5 py-3 lg:grid-cols-[minmax(0,1fr)_10rem_7rem_2.75rem]">
            <div className="col-span-3 lg:col-span-1">
              <input aria-label="Nombre del servicio" value={f.nombre} maxLength={160} onChange={(e) => cambiar(f.id, { nombre: e.target.value, existe: false })} disabled={f.existe} className="input" />
              {f.existe && <p className="mt-1 text-sm text-muted">Ya lo tienes: no se vuelve a crear.</p>}
            </div>
            <div>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">$</span>
                <input aria-label={`Precio de ${f.nombre}`} value={f.precio} inputMode="numeric" onChange={(e) => cambiar(f.id, { precio: miles(e.target.value) })} disabled={f.existe} aria-invalid={!f.existe && pesos(f.precio) < 1000} className="input !pl-7 tabular-nums aria-invalid:border-danger" />
              </div>
              {!f.existe && pesos(f.precio) < 1000 && <p className="mt-1 text-sm text-danger">Escribe el precio</p>}
            </div>
            <input aria-label={`Minutos de ${f.nombre}`} value={f.minutos} inputMode="numeric" placeholder="Min." onChange={(e) => cambiar(f.id, { minutos: e.target.value.replace(/\D/g, "").slice(0, 3) })} disabled={f.existe} className="input tabular-nums" />
            <button type="button" onClick={() => setFilas(filas.filter((x) => x.id !== f.id))} aria-label={`Quitar ${f.nombre}`} className="grid size-11 cursor-pointer place-items-center rounded-lg text-muted hover:bg-well hover:text-danger">
              <Trash2 size={18} />
            </button>
          </div>
        ))}
        {filas.length < MAX_SERVICIOS && (
          <button type="button" onClick={() => { setFilas([...filas, { id: sig, nombre: "", precio: "", minutos: "", existe: false }]); setSig(sig + 1); }} className="flex w-full cursor-pointer items-center gap-2 px-5 py-3 text-sm font-semibold text-brand hover:bg-well">
            <Plus size={16} /> Agregar otro
          </button>
        )}
      </div>
      <p className="text-sm text-muted">Revisa los precios y los minutos: si no escribiste la duración, es una sugerencia o queda la del horario de la doctora.</p>
      {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={enviar} disabled={guardando || !nuevas.length || faltan > 0} className="btn-primary">
          {guardando && <LoaderCircle size={18} className="animate-spin" />}
          {nuevas.length === 1 ? "Guardar 1 servicio" : `Guardar ${nuevas.length} servicios`}
        </button>
        <button type="button" onClick={() => { setFilas(null); setError(null); }} disabled={guardando} className="btn-ghost">
          Volver a la lista
        </button>
        {faltan > 0 && <p className="text-sm text-muted">{faltan === 1 ? "Falta completar 1 servicio." : `Falta completar ${faltan} servicios.`}</p>}
      </div>
    </section>
  );
}
