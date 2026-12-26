import Link from "next/link";
import type { Metadata } from "next";
import { Pencil, Settings } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { puede } from "@/lib/permisos";
import { ESTADOS_FE, facturaDeEjemplo, listFacturasElectronicas, mostrarEjemplo, POR_PAGINA, porFacturarElectronicamente } from "@/lib/fe";
import { mensajeSinConfigurar, modo } from "@/lib/modos";
import { EliminarFactura } from "@/components/eliminar-factura";
import { Aviso, Cifra, Empty, Fichas, LinkButton, PageHeader, Paginas } from "@/components/ui";
import { fmtFecha, fmtFechaHora, fmtMoneda } from "@/lib/fechas";

export const metadata: Metadata = { title: "Factura electrónica" };

export default async function FacturaElectronicaPage({ searchParams }: PageProps<"/factura-electronica">) {
  const u = await requerir("facturaElectronica");
  const sede = await requerirSede();
  const sp = await searchParams;
  const estado = typeof sp.estado === "string" ? sp.estado : "";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const pagina = Math.max(1, Number(sp.pagina) || 1);
  const emite = puede(u.rol, "emitirFactura");
  const [{ lista, total, mes }, pendientes, conEjemplo] = await Promise.all([listFacturasElectronicas({ estado, q, pagina }), emite ? porFacturarElectronicamente(sede.id) : { citas: [], ventas: [] }, !estado && !q && pagina === 1 ? mostrarEjemplo() : false]);
  const filas = conEjemplo ? [...lista, facturaDeEjemplo().f] : lista;
  const url = (o: { estado?: string; pagina?: number }) => `/factura-electronica?${new URLSearchParams({ ...(q && { q }), ...((o.estado ?? estado) && { estado: o.estado ?? estado }), ...(o.pagina && { pagina: String(o.pagina) }) })}`;

  return (
    <div>
      <PageHeader
        title="Factura electrónica"
        subtitle="Facturas de venta ante la DIAN, emitidas con Factus."
        action={
          <div className="flex gap-2">
            {puede(u.rol, "configuracion") && (
              <Link href="/factura-electronica/configuracion" className="btn-ghost">
                <Settings size={16} /> Configuración
              </Link>
            )}
            {emite && <LinkButton href="/factura-electronica/nueva">Factura libre</LinkButton>}
          </div>
        }
      />
      {modo("factus") === "sin_configurar" && <Aviso tono="aviso" className="mb-5">{mensajeSinConfigurar("factus")} Puedes preparar borradores; se emiten cuando esté listo.</Aviso>}
      {modo("factus") === "real" && process.env.FACTUS_ENTORNO !== "production" && (
        <Aviso tono="aviso" className="mb-5">
          Conexión de prueba: las facturas que emitas aquí son de ensayo y no tienen validez ante la DIAN. No se las entregues a un paciente.
        </Aviso>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {puede(u.rol, "verIngresos") && <Cifra k="Facturado este mes" v={fmtMoneda(mes.emitido)} />}
        <Cifra k="Aceptadas por la DIAN" v={mes.aceptadas} sub="este mes" />
        <Cifra k="Por resolver" v={mes.porResolver} sub="borradores, en espera o rechazadas" tono={mes.porResolver ? "alerta" : undefined} href={url({ estado: "rechazada" })} />
      </div>

      {(pendientes.citas.length > 0 || pendientes.ventas.length > 0) && (
        <section className="mb-8">
          <h2 className="section-title mb-3">Por facturar</h2>
          <ul className="card divide-y divide-line px-2">
            {pendientes.citas.map((c) => (
              <li key={`c${c.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-3">
                <span className="min-w-56 flex-1">
                  <span className="block font-semibold">{c.paciente}</span>
                  <span className="text-[13px] text-muted">
                    {c.servicio ?? "Atención"}, {fmtFechaHora(c.inicio)}
                  </span>
                </span>
                <Link href={`/factura-electronica/nueva?turno=${c.id}`} className="btn-accion">
                  Facturar atención
                </Link>
              </li>
            ))}
            {pendientes.ventas.map((v) => (
              <li key={`v${v.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-3">
                <span className="min-w-56 flex-1">
                  <span className="block font-semibold">Venta de productos{v.cliente ? ` a ${v.cliente}` : ""}</span>
                  <span className="text-[13px] text-muted">
                    {fmtMoneda(v.total)}, {fmtFechaHora(v.fecha)}
                  </span>
                </span>
                <Link href={`/factura-electronica/nueva?venta=${v.id}`} className="btn-accion">
                  Facturar venta
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <Fichas etiqueta="Estado" actual={estado} opciones={[{ v: "", l: "Todas", href: `/factura-electronica${q ? `?q=${encodeURIComponent(q)}` : ""}` }, ...Object.entries(ESTADOS_FE).map(([v, e]) => ({ v, l: e.l.split(",")[0].replace(" por la DIAN", ""), href: url({ estado: v }) }))]} />
          <form className="flex gap-2" role="search">
            {estado && <input type="hidden" name="estado" value={estado} />}
            <input name="q" defaultValue={q} className="input h-10 w-60" placeholder="Número, cliente o documento" aria-label="Buscar factura" />
            <button className="btn-accion">Buscar</button>
          </form>
        </div>
        <div className="card px-2">
          {filas.length === 0 && <Empty>{q || estado ? "Ninguna factura coincide con el filtro." : "Aún no hay facturas electrónicas. Empieza por una atención de «Por facturar»."}</Empty>}
          <ul className="divide-y divide-line">
            {filas.map((f) => {
              const abierta = emite && (f.estado === "borrador" || f.estado === "rechazada");
              const e = ESTADOS_FE[f.estado as keyof typeof ESTADOS_FE];
              return (
                <li key={f.id} className="flex flex-wrap items-center gap-x-2">
                  <Link href={`/factura-electronica/${f.id || "ejemplo"}`} className="flex min-w-0 flex-1 basis-72 flex-wrap items-center gap-x-4 gap-y-1 rounded-lg px-3 py-3 hover:bg-well">
                    <span className="w-40 font-semibold tabular-nums">{f.numero ?? `Borrador #${f.id}`}</span>
                    <span className="min-w-48 flex-1">
                      {f.clienteNombre}
                      <span className="block text-[13px] text-muted">
                        {f.clienteTipoDoc} {f.clienteDocumento}, {fmtFecha(f.creadoEn)}
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums">{fmtMoneda(f.total)}</span>
                    <span className={`pill ${f.id ? e.cls : "bg-oro-50 text-oro"}`}>
                      {f.id ? e.l : "Ejemplo"}
                      {f.id > 0 && f.simulada && " (prueba)"}
                    </span>
                  </Link>
                  {abierta && (
                    <span className="flex gap-2 px-3 pb-3 sm:pb-0">
                      <Link href={`/factura-electronica/${f.id}`} className="btn-accion" aria-label={`Editar borrador #${f.id}`}>
                        <Pencil size={15} /> Editar
                      </Link>
                      <EliminarFactura id={f.id} nombre={f.numero ?? `Borrador #${f.id}`} />
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        <Paginas pagina={pagina} total={total} porPagina={POR_PAGINA} href={(n) => url({ pagina: n })} />
      </section>
    </div>
  );
}
