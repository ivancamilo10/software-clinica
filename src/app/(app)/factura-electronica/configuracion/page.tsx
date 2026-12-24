import Link from "next/link";
import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { ArrowLeft } from "@/components/iconos";
import { db, schema } from "@/db";
import { requerir } from "@/lib/auth";
import { getConfig } from "@/lib/configuracion";
import { alternarRango, sincronizarRangos } from "@/lib/fe-actions";
import { mensajeSinConfigurar, modo } from "@/lib/modos";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Casilla, ConfigForm } from "@/components/config-form";
import { Aviso, Empty, Field, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Configurar factura electrónica" };

export default async function ConfigFacturaPage() {
  await requerir("configuracion");
  const [e, rangos] = await Promise.all([getConfig("emisor"), db.select().from(schema.feRangos).orderBy(desc(schema.feRangos.activo), desc(schema.feRangos.id))]);
  const m = modo("factus");
  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <Link href="/factura-electronica" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
          <ArrowLeft size={15} /> Facturas
        </Link>
        <PageHeader title="Configurar factura electrónica" subtitle="Quién factura y con qué numeración autorizada por la DIAN." />
        <Aviso tono={m === "real" ? "bien" : "aviso"}>
          {m === "real" ? `Conectado a Factus (${process.env.FACTUS_ENTORNO === "production" ? "producción: las facturas son reales" : "ambiente de pruebas: las facturas no valen y se envían con un cliente inventado, porque ese ambiente es público"}).` : m === "sandbox" ? "Modo de prueba local: las facturas se simulan y no llegan a la DIAN. Con el documento 999999999 puedes practicar un rechazo." : mensajeSinConfigurar("factus")}
        </Aviso>
      </div>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="section-title">Rangos de numeración</h2>
          <ActionForm action={sincronizarRangos} exito="Rangos actualizados desde Factus.">
            <SubmitButton>Traer rangos de Factus</SubmitButton>
          </ActionForm>
        </div>
        <div className="card divide-y divide-line px-5">
          {rangos.length === 0 && <Empty>Aún no hay rangos. Pulsa «Traer rangos de Factus».</Empty>}
          {rangos.map((r) => (
            <div key={r.id} className={`flex flex-wrap items-center gap-x-6 gap-y-1 py-4 ${r.activo ? "" : "opacity-60"}`}>
              <p className="min-w-56 flex-1">
                <b className="font-semibold">
                  {r.prefijo} {r.desde} a {r.hasta}
                </b>
                <span className="block text-[13px] text-muted">
                  Resolución {r.resolucion ?? "sin dato"}, vigente hasta {r.vigenteHasta ?? "sin dato"}
                </span>
              </p>
              <p className="text-sm">
                Siguiente: <b className="tabular-nums">{r.siguiente}</b>
                <span className="block text-[13px] text-muted">Quedan {Math.max(0, r.hasta - r.siguiente + 1).toLocaleString("es-CO")}</span>
              </p>
              <form action={alternarRango}>
                <input type="hidden" name="id" value={r.id} />
                <button className="btn-accion">{r.activo ? "Desactivar" : "Activar"}</button>
              </form>
            </div>
          ))}
        </div>
      </section>

      <section className="card p-6">
        <h2 className="section-title mb-4">Datos de quien factura</h2>
        <ConfigForm clave="emisor">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre o razón social">
              <input name="razonSocial" className="input" defaultValue={e.razonSocial} />
            </Field>
            <Field label="NIT" hint={e.dv ? `Dígito de verificación: ${e.dv}` : "El dígito de verificación se calcula solo."}>
              <input name="nit" className="input" defaultValue={e.nit} />
            </Field>
            <Field label="Dirección">
              <input name="direccion" className="input" defaultValue={e.direccion} />
            </Field>
            <Field label="Municipio (código DANE)">
              <input name="municipio" className="input" defaultValue={e.municipio} pattern="\d{5}" title="5 dígitos" />
            </Field>
            <Field label="Teléfono">
              <input name="telefono" className="input" defaultValue={e.telefono} />
            </Field>
            <Field label="Correo">
              <input name="email" type="email" className="input" defaultValue={e.email} />
            </Field>
            <Field label="Responsabilidad tributaria">
              <input name="responsabilidad" className="input" defaultValue={e.responsabilidad} />
            </Field>
          </div>
          <Casilla name="reenvioAutomatico" marcada={e.reenvioAutomatico}>
            Enviar la factura al paciente por WhatsApp apenas la DIAN la acepte
          </Casilla>
          <Casilla name="sectorSalud" marcada={e.sectorSalud}>
            Proponer factura del sector salud (con RIPS) en las citas sin IVA. Confírmalo antes con tu contador.
          </Casilla>
        </ConfigForm>
      </section>
    </div>
  );
}
