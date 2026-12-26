"use client";

import { useState } from "react";
import { Plus, Trash2 } from "@/components/iconos";
import { Field } from "@/components/ui";
import { fmtMoneda } from "@/lib/fechas";
import { calcularFactura, digitoVerificacion, type LineaFactura } from "@/lib/fe-calculo";

export type DatosCliente = { tipoDoc: string; documento: string; nombre: string; email?: string | null; telefono?: string | null; direccion?: string | null; municipio?: string | null };

/** Datos fiscales del cliente. Con NIT calcula el dígito de verificación. */
export function ClienteFactura({ c, metodoPago, venceEn, observacion }: { c?: DatosCliente; metodoPago?: string; venceEn?: string | null; observacion?: string | null }) {
  const [tipo, setTipo] = useState(c?.tipoDoc ?? "CC");
  const [doc, setDoc] = useState(c?.documento ?? "");
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="grid grid-cols-[120px_1fr] gap-3">
        <Field label="Tipo">
          <select name="clienteTipoDoc" className="input" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {["CC", "NIT", "CE", "PT", "PE", "TI", "PA", "RC"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Documento" hint={tipo === "NIT" && doc ? `Dígito de verificación: ${digitoVerificacion(doc) ?? "revisa el NIT"}` : undefined}>
          <input name="clienteDocumento" className="input" required value={doc} onChange={(e) => setDoc(e.target.value.replace(/[.\s-]/g, ""))} />
        </Field>
      </div>
      <Field label="Nombre o razón social">
        <input name="clienteNombre" className="input" required defaultValue={c?.nombre} />
      </Field>
      <Field label="Correo">
        <input name="clienteEmail" type="email" className="input" defaultValue={c?.email ?? ""} />
      </Field>
      <Field label="Celular" hint="Para enviarle la factura por WhatsApp.">
        <input name="clienteTelefono" type="tel" className="input" defaultValue={c?.telefono ?? ""} />
      </Field>
      <Field label="Dirección">
        <input name="clienteDireccion" className="input" defaultValue={c?.direccion ?? ""} />
      </Field>
      <Field label="Municipio (código DANE)" hint="Barranquilla: 08001">
        <input name="clienteMunicipio" className="input" pattern="\d{5}" title="5 dígitos" defaultValue={c?.municipio ?? "08001"} />
      </Field>
      <Field label="Cómo pagó">
        <select name="metodoPago" className="input" defaultValue={metodoPago && metodoPago !== "seguro" ? metodoPago : "efectivo"}>
          <option value="efectivo">Efectivo</option>
          <option value="tarjeta">Tarjeta</option>
          <option value="transferencia">Transferencia</option>
        </select>
      </Field>
      <Field label="Fecha de vencimiento" hint="Sólo si es a crédito.">
        <input name="venceEn" type="date" className="input" defaultValue={venceEn ?? ""} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Observación (opcional)">
          <input name="observacion" maxLength={250} className="input" defaultValue={observacion ?? ""} />
        </Field>
      </div>
    </div>
  );
}

type Fila = { k: number; codigo: string; descripcion: string; cantidad: string; precioUnitario: string; descuentoPct: string; iva: string };
const vacia = (k: number): Fila => ({ k, codigo: "SERV", descripcion: "", cantidad: "1", precioUnitario: "", descuentoPct: "", iva: "excluido" });

export function LineasFactura({ iniciales }: { iniciales?: LineaFactura[] }) {
  const [filas, setFilas] = useState<Fila[]>(() =>
    iniciales?.length
      ? iniciales.map((l, k) => ({ k, codigo: l.codigo, descripcion: l.descripcion, cantidad: String(l.cantidad), precioUnitario: String(l.precioUnitario || ""), descuentoPct: l.descuentoPct ? String(l.descuentoPct) : "", iva: l.excluido ? "excluido" : String(l.ivaPct) }))
      : [vacia(0)],
  );
  const cambiar = (k: number, campo: keyof Fila, v: string) => setFilas((f) => f.map((x) => (x.k === k ? { ...x, [campo]: v } : x)));
  const c = calcularFactura(filas.map((f) => ({ codigo: f.codigo, descripcion: f.descripcion, cantidad: Number(f.cantidad) || 0, precioUnitario: Number(f.precioUnitario) || 0, descuentoPct: Number(f.descuentoPct) || 0, ivaPct: Number(f.iva) || 0, excluido: f.iva === "excluido" })));
  return (
    <div className="@container">
      <div className="space-y-4">
        {filas.map((f, i) => (
          <fieldset key={f.k} className="grid gap-3 border-b border-line pb-4 @3xl:grid-cols-[90px_1fr_70px_130px_80px_120px_auto] @3xl:items-end">
            <legend className="sr-only">Línea {i + 1}</legend>
            <Field label="Código">
              <input name="codigo" className="input" value={f.codigo} onChange={(e) => cambiar(f.k, "codigo", e.target.value)} required />
            </Field>
            <Field label="Descripción">
              <input name="descripcion" className="input" value={f.descripcion} onChange={(e) => cambiar(f.k, "descripcion", e.target.value)} required />
            </Field>
            <Field label="Cant.">
              <input name="cantidad" type="number" min={1} className="input" value={f.cantidad} onChange={(e) => cambiar(f.k, "cantidad", e.target.value)} required />
            </Field>
            <Field label="Precio">
              <input name="precioUnitario" type="number" min={1} step="any" className="input" value={f.precioUnitario} onChange={(e) => cambiar(f.k, "precioUnitario", e.target.value)} required />
            </Field>
            <Field label="Desc. %">
              <input name="descuentoPct" type="number" min={0} max={100} step="any" className="input" value={f.descuentoPct} onChange={(e) => cambiar(f.k, "descuentoPct", e.target.value)} />
            </Field>
            <Field label="IVA">
              <select name="iva" className="input" value={f.iva} onChange={(e) => cambiar(f.k, "iva", e.target.value)}>
                <option value="excluido">Excluido</option>
                <option value="0">0 %</option>
                <option value="5">5 %</option>
                <option value="19">19 %</option>
              </select>
            </Field>
            <button type="button" className="btn-accion mb-0.5" onClick={() => setFilas((x) => x.filter((y) => y.k !== f.k))} disabled={filas.length === 1} aria-label={`Quitar línea ${i + 1}`}>
              <Trash2 size={15} />
            </button>
          </fieldset>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <button type="button" className="btn-accion" onClick={() => setFilas((x) => [...x, vacia(Math.max(...x.map((y) => y.k)) + 1)])}>
          <Plus size={15} /> Agregar línea
        </button>
        <dl className="grid min-w-60 grid-cols-2 gap-x-6 gap-y-1 text-sm tabular-nums">
          <dt className="text-muted">Subtotal</dt>
          <dd className="text-right">{fmtMoneda(c.subtotal)}</dd>
          {c.descuento > 0 && (
            <>
              <dt className="text-muted">Descuento aplicado</dt>
              <dd className="text-right">{fmtMoneda(c.descuento)}</dd>
            </>
          )}
          <dt className="text-muted">IVA</dt>
          <dd className="text-right">{fmtMoneda(c.iva)}</dd>
          <dt className="text-lg font-semibold">Total</dt>
          <dd className="text-right text-lg font-semibold">{fmtMoneda(c.total)}</dd>
        </dl>
      </div>
    </div>
  );
}
