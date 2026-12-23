"use client";

import { useEffect, useState } from "react";
import { Plus, Search, Trash2, X } from "@/components/iconos";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field } from "@/components/ui";
import { crearPresupuesto } from "@/lib/presupuestos-actions";
import { buscarPacientes, type PacienteEncontrado } from "@/lib/buscar-actions";

type Linea = { descripcion: string; cantidad: number; precio: number; servicioId: string };
type Servicio = { id: number; codigo: string; nombre: string };
type Pro = { id: number; nombre: string };

const pesos = (n: number) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);

export function PresupuestoForm({ inicial, servicios, profesionales }: { inicial: PacienteEncontrado | null; servicios: Servicio[]; profesionales: Pro[] }) {
  const [cliente, setCliente] = useState<PacienteEncontrado | null>(inicial);
  const [texto, setTexto] = useState("");
  const [opciones, setOpciones] = useState<PacienteEncontrado[]>([]);
  const [lineas, setLineas] = useState<Linea[]>([{ descripcion: "", cantidad: 1, precio: 0, servicioId: "" }]);
  const [descuento, setDescuento] = useState(0);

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

  const subtotal = lineas.reduce((a, l) => a + l.cantidad * l.precio, 0);
  const total = Math.max(0, subtotal - descuento);
  const cambiar = (i: number, c: Partial<Linea>) => setLineas((ls) => ls.map((l, j) => (j === i ? { ...l, ...c } : l)));

  return (
    <ActionForm action={crearPresupuesto} className="space-y-6">
      <div className="card space-y-4 p-5">
        <h2 className="section-title">Paciente</h2>
        <input type="hidden" name="pacienteId" value={cliente?.id ?? ""} />
        {cliente ? (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-50 px-4 py-3">
            <span className="min-w-0">
              <span className="block truncate font-semibold">{cliente.nombre}</span>
              <span className="block text-xs text-muted">
                {cliente.tipoDocumento} {cliente.documento}
              </span>
            </span>
            <button type="button" aria-label="Cambiar de paciente" onClick={() => { setCliente(null); setTexto(""); setOpciones([]); }} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-white hover:text-brand">
              <X size={16} />
            </button>
          </div>
        ) : (
          <div className="relative">
            <label className="relative block">
              <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint" />
              <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nombre o cédula del paciente…" autoComplete="off" className="input pl-11" aria-label="Buscar paciente" />
            </label>
            {texto.trim().length >= 2 && (
              <ul className="flotante absolute inset-x-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto p-1.5" role="listbox">
                {opciones.map((p) => (
                  <li key={p.id}>
                    <button type="button" role="option" aria-selected={false} onClick={() => { setCliente(p); setOpciones([]); }} className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-brand-50">
                      <span className="truncate font-semibold">{p.nombre}</span>
                      <span className="shrink-0 text-xs text-muted">{p.tipoDocumento} {p.documento}</span>
                    </button>
                  </li>
                ))}
                {opciones.length === 0 && <li className="px-3 py-2 text-sm text-muted">Ningún paciente coincide.</li>}
              </ul>
            )}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Título del presupuesto">
            <input name="titulo" className="input" placeholder="Ej. Plan de rejuvenecimiento facial" required />
          </Field>
          <Field label="Profesional (opcional)">
            <select name="profesionalId" className="input" defaultValue="">
              <option value="">Sin asignar</option>
              {profesionales.map((p) => (
                <option key={p.id} value={p.id}>{p.nombre}</option>
              ))}
            </select>
          </Field>
          <Field label="Válido hasta (opcional)">
            <input name="venceEn" type="date" className="input" />
          </Field>
        </div>
      </div>

      <div className="card space-y-4 p-5">
        <h2 className="section-title">Tratamientos y productos</h2>
        <div className="space-y-3">
          {lineas.map((l, i) => (
            <div key={i} className="grid gap-2 rounded-xl bg-well/60 p-3 md:grid-cols-[2fr_1.2fr_90px_140px_auto]">
              <input name="item_desc" value={l.descripcion} onChange={(e) => cambiar(i, { descripcion: e.target.value })} placeholder="Descripción (Ej. Láser CO2 fraccionado, 3 sesiones)" className="input" aria-label={`Descripción ${i + 1}`} maxLength={200} />
              <select name="item_servicio" value={l.servicioId} onChange={(e) => cambiar(i, { servicioId: e.target.value, descripcion: l.descripcion || servicios.find((s) => String(s.id) === e.target.value)?.nombre || "" })} className="input" aria-label={`Servicio ${i + 1}`}>
                <option value="">Sin servicio del catálogo</option>
                {servicios.map((s) => (
                  <option key={s.id} value={s.id}>{s.codigo} · {s.nombre}</option>
                ))}
              </select>
              <input name="item_cant" type="number" min={1} max={999} value={l.cantidad} onChange={(e) => cambiar(i, { cantidad: Number(e.target.value) })} className="input" aria-label={`Cantidad ${i + 1}`} />
              <input name="item_precio" type="number" min={0} step={1000} value={l.precio || ""} onChange={(e) => cambiar(i, { precio: Number(e.target.value) })} placeholder="Precio unitario" className="input" aria-label={`Precio ${i + 1}`} />
              <button type="button" aria-label={`Quitar línea ${i + 1}`} disabled={lineas.length === 1} onClick={() => setLineas((ls) => ls.filter((_, j) => j !== i))} className="grid size-12 place-items-center rounded-xl text-muted hover:bg-white hover:text-danger disabled:opacity-30">
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setLineas((ls) => [...ls, { descripcion: "", cantidad: 1, precio: 0, servicioId: "" }])} className="btn-ghost">
          <Plus size={16} /> Agregar línea
        </button>

        <div className="ml-auto grid max-w-sm gap-2 text-sm">
          <p className="flex justify-between"><span className="text-muted">Subtotal</span><span className="tabular-nums">{pesos(subtotal)}</span></p>
          <label className="flex items-center justify-between gap-3">
            <span className="text-muted">Descuento</span>
            <input name="descuento" type="number" min={0} step={1000} value={descuento || ""} onChange={(e) => setDescuento(Number(e.target.value))} className="input h-10 w-40 text-right" aria-label="Descuento" />
          </label>
          <p className="flex justify-between border-t border-line pt-2 text-base font-bold"><span>Total</span><span className="tabular-nums">{pesos(total)}</span></p>
        </div>
      </div>

      <div className="card p-5">
        <Field label="Notas para el paciente (opcional)">
          <textarea name="notas" rows={3} maxLength={1000} className="input h-auto py-3" placeholder="Condiciones, sesiones incluidas, cuidados, forma de pago…" />
        </Field>
      </div>
      <SubmitButton>Guardar presupuesto</SubmitButton>
    </ActionForm>
  );
}
