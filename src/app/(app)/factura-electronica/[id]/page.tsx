import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import QRCode from "qrcode";
import { ArrowLeft, Download } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { ripsDeFacturaElectronica } from "@/lib/facturacion";
import { ESTADOS_FE, facturaDeEjemplo, getFacturaElectronica } from "@/lib/fe";
import { actualizarArchivos, editarFactura, emitir, reenviar } from "@/lib/fe-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { ClienteFactura, LineasFactura } from "@/components/factura-form";
import { EliminarFactura } from "@/components/eliminar-factura";
import { Aviso } from "@/components/ui";
import { fmtFechaHora, fmtMoneda } from "@/lib/fechas";

export const metadata: Metadata = { title: "Factura electrónica" };

export default async function FacturaPage({ params }: PageProps<"/factura-electronica/[id]">) {
  const u = await requerir("facturaElectronica");
  const { id } = await params;
  const ejemplo = id === "ejemplo";
  const data: Awaited<ReturnType<typeof getFacturaElectronica>> = ejemplo ? facturaDeEjemplo() : await getFacturaElectronica(Number(id) || 0);
  if (!data) notFound();
  const { f, items, eventos } = data;
  const e = ESTADOS_FE[f.estado as keyof typeof ESTADOS_FE];
  const edita = !ejemplo && puede(u.rol, "emitirFactura");
  const abierta = f.estado === "borrador" || f.estado === "rechazada";
  const rips = f.salud && f.estado === "aceptada" && puede(u.rol, "facturacion") ? await ripsDeFacturaElectronica(f) : null;
  const qr = f.qr ? await QRCode.toDataURL(f.qr, { margin: 1, width: 220 }) : null;

  return (
    <div className="max-w-5xl">
      <Link href="/factura-electronica" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
        <ArrowLeft size={15} /> Facturas
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold leading-tight sm:text-[32px]">{f.numero ?? `Borrador #${f.id}`}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2">
            {!ejemplo && <span className={`pill ${e.cls}`}>{e.l}</span>}
            {f.salud && <span className="pill bg-brand-50 text-brand">Sector salud</span>}
            {f.simulada && <span className="pill bg-oro-50 text-oro">{ejemplo ? "Ejemplo" : "De prueba"}, sin validez fiscal</span>}
            <span className="text-2xl font-semibold tabular-nums">{fmtMoneda(f.total)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(ejemplo || f.pdfId) && (
            <a href={ejemplo ? "/factura-electronica/ejemplo/pdf" : `/documentos/${f.pdfId}`} target="_blank" rel="noreferrer" className="btn-ghost">
              <Download size={16} /> PDF
            </a>
          )}
          {f.xmlId && (
            <a href={`/documentos/${f.xmlId}`} className="btn-ghost">
              <Download size={16} /> XML
            </a>
          )}
          {edita && f.estado === "aceptada" && (
            <ActionForm action={reenviar} exito="Enviada por WhatsApp.">
              <input type="hidden" name="id" value={f.id} />
              <SubmitButton>{f.enviadaPacienteEn ? "Reenviar por WhatsApp" : "Enviar por WhatsApp"}</SubmitButton>
            </ActionForm>
          )}
          {edita && (abierta || f.estado === "enviada") && (
            <ActionForm action={emitir}>
              <input type="hidden" name="id" value={f.id} />
              <SubmitButton>{f.estado === "enviada" ? "Consultar y reintentar" : "Emitir ante la DIAN"}</SubmitButton>
            </ActionForm>
          )}
        </div>
      </div>

      {ejemplo && (
        <Aviso tono="aviso" className="mb-6">
          Así queda una factura cuando la DIAN la acepta. Los datos y los precios son inventados: no suma en tus cuentas ni se envió a la DIAN.
        </Aviso>
      )}

      {f.errores && (
        <Aviso tono="error" className="mb-6">
          <p className="font-semibold">{f.estado === "rechazada" ? "La DIAN no la aceptó por esto:" : "No se pudo emitir:"}</p>
          <ul className="mt-1 list-disc pl-5">
            {f.errores.split("\n").map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          {f.estado === "rechazada" && <p className="mt-2">Corrige los datos aquí abajo y vuelve a emitir.</p>}
        </Aviso>
      )}

      <div className={`grid gap-6 ${edita && abierta ? "" : "lg:grid-cols-[minmax(0,1fr)_300px]"}`}>
        <div className="min-w-0 space-y-6">
          <section className="card p-6">
            {edita && abierta ? (
              <>
                <h2 className="section-title mb-4">Datos del cliente</h2>
                <ActionForm action={editarFactura} exito="Cambios guardados. Ya puedes emitir." className="space-y-4">
                  <input type="hidden" name="id" value={f.id} />
                  <ClienteFactura c={{ tipoDoc: f.clienteTipoDoc, documento: f.clienteDocumento, nombre: f.clienteNombre, email: f.clienteEmail, telefono: f.clienteTelefono, direccion: f.clienteDireccion, municipio: f.clienteMunicipio }} metodoPago={f.metodoPago} venceEn={f.venceEn} observacion={f.observacion} />
                  <h2 className="section-title pt-4">Qué se cobra</h2>
                  <LineasFactura iniciales={items.map((i) => ({ codigo: i.codigo, descripcion: i.descripcion, cantidad: i.cantidad, precioUnitario: Number(i.precioUnitario), descuentoPct: Number(i.descuentoPct), ivaPct: i.ivaPct, excluido: i.excluido }))} />
                  <SubmitButton>Guardar cambios</SubmitButton>
                </ActionForm>
              </>
            ) : (
              <>
                <h2 className="section-title">{f.clienteNombre}</h2>
                <p className="text-muted">
                  {f.clienteTipoDoc} {f.clienteDocumento}
                  {f.clienteDv && `-${f.clienteDv}`}
                </p>
                <p className="text-sm text-muted">{[f.clienteDireccion, f.clienteEmail, f.clienteTelefono].filter(Boolean).join(", ")}</p>
                {f.pacienteId && (
                  <Link href={`/pacientes/${f.pacienteId}`} className="mt-2 inline-block text-sm font-semibold text-brand hover:underline">
                    Ver ficha del paciente
                  </Link>
                )}
              </>
            )}
          </section>
          {!(edita && abierta) && <section className="card overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  <th className="px-5 py-3 font-medium">Detalle</th>
                  <th className="px-3 py-3 text-right font-medium">Cant.</th>
                  <th className="px-3 py-3 text-right font-medium">Precio</th>
                  <th className="px-3 py-3 text-right font-medium">IVA</th>
                  <th className="px-5 py-3 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {items.map((i) => (
                  <tr key={i.id} className="border-b border-line">
                    <td className="px-5 py-3">
                      <span className="font-medium">{i.descripcion}</span>
                      <span className="block text-[13px] text-muted">
                        {i.codigo}
                        {Number(i.descuentoPct) > 0 && `, descuento ${Number(i.descuentoPct)} %`}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right">{i.cantidad}</td>
                    <td className="px-3 py-3 text-right">{fmtMoneda(i.precioUnitario)}</td>
                    <td className="px-3 py-3 text-right">{i.excluido ? "Excluido" : `${i.ivaPct} %`}</td>
                    <td className="px-5 py-3 text-right font-semibold">{fmtMoneda(i.total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="tabular-nums">
                {[
                  ["Subtotal", f.subtotal],
                  ["IVA", f.iva],
                ].map(([k, v]) => (
                  <tr key={k}>
                    <td colSpan={4} className="px-3 pt-2 text-right text-muted">
                      {k}
                    </td>
                    <td className="px-5 pt-2 text-right">{fmtMoneda(v)}</td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={4} className="px-3 py-3 text-right font-semibold">
                    Total
                  </td>
                  <td className="px-5 py-3 text-right text-lg font-semibold">{fmtMoneda(f.total)}</td>
                </tr>
              </tfoot>
            </table>
          </section>}
        </div>

        <aside className="space-y-6">
          {qr && (
            <section className="card p-5">
              {/* eslint-disable-next-line @next/next/no-img-element -- QR en data URL */}
              <img src={qr} alt="Código QR para consultar la factura en la DIAN" className="mx-auto size-44" />
              <p className="mt-3 text-[13px] text-muted">CUFE</p>
              <p className="break-all text-xs">{f.cufe}</p>
              {edita && !f.simulada && (
                <ActionForm action={actualizarArchivos} exito="Archivos actualizados." className="mt-3">
                  <input type="hidden" name="id" value={f.id} />
                  <button className="cursor-pointer text-[13px] font-semibold text-brand hover:underline">Traer de nuevo PDF y XML oficiales</button>
                </ActionForm>
              )}
            </section>
          )}
          {rips && (
            <section className="card p-5 text-sm">
              <h2 className="section-title mb-2">RIPS de esta factura</h2>
              {rips.falta.length ? (
                <>
                  <p>Para descargarlo falta completar:</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-muted">
                    {rips.falta.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <>
                  <a href={`/factura-electronica/${f.id}/rips`} className="btn-ghost">
                    <Download size={16} /> RIPS (JSON)
                  </a>
                  <p className="mt-3 text-muted">{f.simulada ? "De una factura de prueba: no lo reportes." : "Revísalo antes de reportarlo: la causa, la finalidad, el tipo de diagnóstico y el país salen con valores generales. Luego pásalo con el XML por el validador del Ministerio (MUV) para obtener el CUV."}</p>
                </>
              )}
            </section>
          )}
          {eventos.length > 0 && <section>
            <h2 className="section-title mb-3">Qué ha pasado</h2>
            <ol className="space-y-3 text-sm">
              {eventos.map(({ e: x, usuario }) => (
                <li key={x.id} className="border-l-2 border-line pl-3">
                  <p className="font-medium first-letter:uppercase">{x.estado}</p>
                  {x.detalle && <p className="whitespace-pre-line text-muted">{x.detalle}</p>}
                  <p className="text-[13px] text-faint">
                    {fmtFechaHora(x.fecha)}, {usuario ?? "automático"}
                  </p>
                </li>
              ))}
            </ol>
          </section>}
          {edita && abierta && (
            <EliminarFactura id={f.id} nombre={f.numero ?? `Borrador #${f.id}`} />
          )}
        </aside>
      </div>
    </div>
  );
}
