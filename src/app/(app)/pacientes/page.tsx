import Link from "next/link";
import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { Pencil, Search } from "@/components/iconos";
import { Eliminar } from "@/components/ui/crud";
import { eliminarPaciente } from "@/lib/crud-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { hayEjemplo } from "@/lib/ejemplo";
import { crearHistoriaEjemplo } from "@/lib/prueba-actions";
import { puede } from "@/lib/permisos";
import { listPacientes, PACIENTES_POR_PAGINA } from "@/lib/queries";
import { Avatar, Empty, LinkButton, PageHeader, Paginas } from "@/components/ui";
import { edad, fmtFecha } from "@/lib/fechas";

export const metadata: Metadata = { title: "Pacientes" };

export default async function PacientesPage({ searchParams }: PageProps<"/pacientes">) {
  const u = await requerir("pacientes");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const pagina = Math.max(1, Number(sp.pagina) || 1);
  const archivados = sp.archivados === "1";
  const { lista, total } = await listPacientes(q || undefined, pagina, archivados);
  const edita = puede(u.rol, "editarPaciente");
  const admin = puede(u.rol, "configuracion");
  const ofrecerEjemplo = admin && !q && !archivados && !(await hayEjemplo());

  return (
    <div>
      <PageHeader
        title="Pacientes"
        subtitle={`${total} ${q ? "resultados" : archivados ? "historias en archivo" : "pacientes registrados"}`}
        action={
          edita && (
            <div className="flex flex-wrap gap-2">
              {admin && (
                <LinkButton href="/pacientes/importar" variant="ghost">
                  Importar de Excel
                </LinkButton>
              )}
              <LinkButton href="/pacientes/nuevo">Nuevo paciente</LinkButton>
            </div>
          )
        }
      />

      <form className="mb-6 flex max-w-md items-center gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Nombre, documento o celular…" className="input" aria-label="Buscar paciente" />
        <button className="btn-circle" aria-label="Buscar">
          <Search size={16} />
        </button>
      </form>

      <div className="card p-2">
        <div className="hidden grid-cols-[2fr_1fr_0.6fr_1fr_1fr_auto] gap-4 px-4 py-2 text-xs font-medium text-muted xl:grid">
          <span>Paciente</span>
          <span>Documento</span>
          <span>Edad</span>
          <span>Aseguradora</span>
          <span>Última visita</span>
          <span className="w-[190px] text-right">Acciones</span>
        </div>
        {lista.length === 0 && <Empty>No se encontraron pacientes{q && ` para "${q}"`}.</Empty>}
        {lista.map((p) => (
          <div key={p.id} className="fila max-xl:flex max-xl:flex-wrap max-xl:items-center max-xl:gap-x-4 max-xl:gap-y-1.5 xl:grid-cols-[2fr_1fr_0.6fr_1fr_1fr_auto]">
            <Link href={`/pacientes/${p.id}`} className="flex min-w-0 items-center gap-3 hover:text-brand max-xl:w-full">
              <Avatar name={p.nombre} size="sm" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">
                  {p.nombre}
                  {p.esPrueba && <span className="pill ml-2 bg-oro-50 text-ink">Prueba</span>}
                </span>
                <span className="block truncate text-xs text-muted">{p.telefono}</span>
              </span>
            </Link>
            <span className="text-sm tabular-nums">
              <span className="text-muted">{p.tipoDocumento}</span> {p.documento}
            </span>
            <span className="text-sm">{edad(p.fechaNacimiento) == null ? "Sin fecha" : `${edad(p.fechaNacimiento)} años`}</span>
            <span className="text-sm">{p.cobertura ?? "Particular"}</span>
            <span className="text-sm text-muted">{p.ultimaVisita ? fmtFecha(new Date(p.ultimaVisita)) : "Sin visitas"}</span>
            <span className="flex items-center gap-2 max-xl:w-full xl:w-[190px] xl:justify-end">
              {edita && (
                <>
                  <Link href={`/pacientes/${p.id}/editar`} className="btn-accion">
                    <Pencil size={13} /> Editar
                  </Link>
                  <Eliminar action={eliminarPaciente} id={p.id} nombre={p.nombre} aviso={p.esPrueba ? "Se borra completa: consultas, fotos, consentimientos y cobros de práctica." : "Solo se puede si no tiene turnos, consultas ni pagos."} />
                </>
              )}
            </span>
          </div>
        ))}
      </div>
      <Paginas pagina={pagina} total={total} porPagina={PACIENTES_POR_PAGINA} href={(n) => `/pacientes?${new URLSearchParams({ ...(q && { q }), ...(archivados && { archivados: "1" }), pagina: String(n) })}`} />
      <p className="mt-4 text-sm">
        <Link href={archivados ? "/pacientes" : "/pacientes?archivados=1"} className="font-semibold text-brand hover:underline">
          {archivados ? "Volver a los pacientes activos" : "Ver historias en archivo pasivo"}
        </Link>
      </p>
      {ofrecerEjemplo && (
        <ActionForm action={crearHistoriaEjemplo} className="card mt-6 flex flex-wrap items-center justify-between gap-4 p-5">
          <p className="max-w-[60ch]">
            <b>¿Quieres practicar?</b> Crea una paciente inventada con su historia completa. La puedes editar y borrar cuando quieras.
          </p>
          <SubmitButton>Crear historia de ejemplo</SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}
