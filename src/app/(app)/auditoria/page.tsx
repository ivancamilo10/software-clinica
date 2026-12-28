import Link from "next/link";
import type { Metadata } from "next";
import { ShieldAlert, ShieldCheck } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { AUDITORIA_POR_PAGINA, getAuditoria } from "@/lib/hc";
import { schema } from "@/db";
import { Empty, PageHeader } from "@/components/ui";
import { fmtFechaHora } from "@/lib/fechas";

export const metadata: Metadata = { title: "Auditoría" };

const ACCIONES: Record<(typeof schema.accionAuditoria.enumValues)[number], string> = {
  inicio_sesion: "Inicio de sesión",
  inicio_fallido: "Intento fallido",
  ver_hc: "Abrió HC",
  crear_consulta: "Firmó consulta",
  enmienda: "Nota aclaratoria",
  acceso_emergencia: "Acceso de emergencia",
  acceso_denegado: "Acceso denegado",
  exportar: "Exportó datos",
  registro_dermato: "Dermatología",
  guardar_ficha_aparatologia: "Actualizó ficha de aparatología",
  guardar_ficha_nutricion: "Actualizó ficha nutricional",
  imprimir_hc: "Imprimió HC",
  descargar_hc: "Descargó HC en PDF",
  exportar_interop: "Exportó HC (FHIR)",
  consentimiento: "Consentimiento",
  descargar_documento: "Abrió documento",
  factura_electronica: "Factura electrónica",
  configuracion: "Cambió configuración",
  archivar_hc: "Archivó HC",
};
const TONO: Partial<Record<keyof typeof ACCIONES, string>> = {
  inicio_fallido: "bg-rose-50 text-danger",
  acceso_denegado: "bg-rose-50 text-danger",
  acceso_emergencia: "bg-amber-50 text-amber-800",
  enmienda: "bg-amber-50 text-amber-800",
  crear_consulta: "bg-brand-50 text-brand",
  guardar_ficha_aparatologia: "bg-brand-50 text-brand",
  guardar_ficha_nutricion: "bg-brand-50 text-brand",
};

export default async function AuditoriaPage({ searchParams }: PageProps<"/auditoria">) {
  await requerir("auditoria");
  const sp = await searchParams;
  const accion = typeof sp.accion === "string" && sp.accion in ACCIONES ? (sp.accion as keyof typeof ACCIONES) : undefined;
  const usuarioId = typeof sp.usuario === "string" ? Number(sp.usuario) || undefined : undefined;
  const pacienteId = typeof sp.paciente === "string" ? Number(sp.paciente) || undefined : undefined;
  const pagina = Math.max(1, Number(sp.pagina) || 1);
  const { eventos, emergencias, integridad, usuarios } = await getAuditoria({ accion, usuarioId, pacienteId, pagina });
  const qs = (n: number) => `/auditoria?${new URLSearchParams({ ...(accion && { accion }), ...(usuarioId && { usuario: String(usuarioId) }), ...(pacienteId && { paciente: String(pacienteId) }), pagina: String(n) })}`;
  const ahora = new Date();

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0">
        <PageHeader
          title="Auditoría"
          subtitle="Quién entró, qué historia clínica abrió y cuándo. Este registro no se puede editar ni borrar, ni siquiera desde la base de datos."
        />

        <form className="mb-6 flex flex-wrap items-center gap-2">
          <select name="accion" defaultValue={accion ?? ""} className="input w-auto" aria-label="Acción">
            <option value="">Todas las acciones</option>
            {Object.entries(ACCIONES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select name="usuario" defaultValue={usuarioId ?? ""} className="input w-auto" aria-label="Usuario">
            <option value="">Todos los usuarios</option>
            {usuarios.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nombre}
              </option>
            ))}
          </select>
          {pacienteId && <input type="hidden" name="paciente" value={pacienteId} />}
          <button className="btn-primary">Filtrar</button>
          {(accion || usuarioId || pacienteId) && (
            <Link href="/auditoria" className="text-sm font-semibold text-brand">
              Quitar filtros
            </Link>
          )}
        </form>

        <div className="card p-2">
          {eventos.length === 0 && <Empty>Sin eventos.</Empty>}
          {eventos.map(({ a, paciente }) => (
            <div key={a.id} className="fila md:grid-cols-[150px_170px_1fr_1.4fr]">
              <span className="text-xs text-muted">{fmtFechaHora(a.fecha)}</span>
              <span>
                <span className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold ${TONO[a.accion] ?? "bg-well text-ink"}`}>{ACCIONES[a.accion]}</span>
              </span>
              <span className="min-w-0 truncate text-sm">
                {a.usuarioId ? (
                  <Link href={`/auditoria?usuario=${a.usuarioId}`} className="font-semibold hover:text-brand">
                    {a.usuario}
                  </Link>
                ) : (
                  <span className="font-semibold">{a.usuario}</span>
                )}
                {a.rol && <span className="text-xs text-muted"> · {a.rol}</span>}
              </span>
              <span className="min-w-0 truncate text-xs text-muted" title={a.detalle ?? undefined}>
                {paciente && (
                  <Link href={`/auditoria?paciente=${a.pacienteId}`} className="font-semibold text-ink hover:text-brand">
                    {paciente}
                  </Link>
                )}
                {paciente && a.detalle && " · "}
                {a.detalle}
                {a.ip && (
                  <span className="opacity-70" title={a.agente ?? undefined}>
                    {" "}· IP {a.ip}
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>
        <nav aria-label="Páginas" className="mt-4 flex justify-between">
          {pagina > 1 ? <Link href={qs(pagina - 1)} className="btn-accion">Más recientes</Link> : <span />}
          {eventos.length === AUDITORIA_POR_PAGINA && <Link href={qs(pagina + 1)} className="btn-accion">Más antiguos</Link>}
        </nav>
      </div>

      <aside className="space-y-6">
        <section className="space-y-4">
          <h2 className="section-title">Integridad de la HC</h2>
          <div className="card flex items-center gap-4 p-5">
            <span
              className={`grid size-12 place-items-center rounded-full ${integridad.alteradas ? "bg-rose-50 text-danger" : "bg-emerald-50 text-emerald-700"}`}
            >
              {integridad.alteradas ? <ShieldAlert size={22} /> : <ShieldCheck size={22} />}
            </span>
            <div>
              <p className="text-2xl font-semibold">
                {integridad.total - integridad.alteradas} / {integridad.total}
              </p>
              <p className="text-xs text-muted">
                {integridad.alteradas
                  ? `${integridad.alteradas} consulta(s) no coinciden con su firma: fueron alteradas por fuera del sistema.`
                  : "Consultas íntegras: el contenido coincide con su huella de firma."}
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="section-title">Accesos de emergencia</h2>
          <div className="card space-y-2 p-3">
            {emergencias.length === 0 && <Empty>Nadie ha usado el acceso de emergencia.</Empty>}
            {emergencias.map(({ a, usuario, rol, paciente }) => (
              <div key={a.id} className="rounded-xl bg-well/60 p-3 text-[13px]">
                <p className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{usuario}</span>
                  {a.hasta > ahora ? (
                    <span className="rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">Vigente</span>
                  ) : (
                    <span className="text-[11px] text-muted">Vencido</span>
                  )}
                </p>
                <p className="text-xs text-muted">
                  {rol} → {paciente} · {fmtFechaHora(a.desde)}
                </p>
                <p className="mt-1">
                  <b>{a.tipo}:</b> {a.motivo}
                </p>
              </div>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
}
