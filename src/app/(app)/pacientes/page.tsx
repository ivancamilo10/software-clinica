import Link from "next/link";
import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { Pencil, Search } from "lucide-react";
import { Eliminar } from "@/components/ui/crud";
import { eliminarPaciente } from "@/lib/crud-actions";
import { listPacientes } from "@/lib/queries";
import { Avatar, Empty, LinkButton, PageHeader } from "@/components/ui";
import { edad, fmtFecha } from "@/lib/fechas";

export const metadata: Metadata = { title: "Pacientes" };

export default async function PacientesPage({ searchParams }: PageProps<"/pacientes">) {
  await requerir("pacientes");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const lista = await listPacientes(q || undefined);

  return (
    <div>
      <PageHeader
        title="Pacientes"
        subtitle={`${lista.length} ${q ? "resultados" : "pacientes registrados"}`}
        action={<LinkButton href="/pacientes/nuevo">Nuevo paciente</LinkButton>}
      />

      <form className="mb-6 flex max-w-md items-center gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Nombre, apellido o documento…" className="input" aria-label="Buscar paciente" />
        <button className="btn-circle" aria-label="Buscar">
          <Search size={16} strokeWidth={1.6} />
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
          <div key={p.id} className="fila xl:grid-cols-[2fr_1fr_0.6fr_1fr_1fr_auto]">
            <Link href={`/pacientes/${p.id}`} className="flex min-w-0 items-center gap-3 hover:text-brand">
              <Avatar name={p.nombre} size="sm" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{p.nombre}</span>
                <span className="block truncate text-xs text-muted">{p.telefono}</span>
              </span>
            </Link>
            <span className="text-sm tabular-nums">
              <span className="text-muted">{p.tipoDocumento}</span> {p.documento}
            </span>
            <span className="text-sm">{edad(p.fechaNacimiento) ?? "—"} años</span>
            <span className="text-sm">{p.cobertura ?? "Particular"}</span>
            <span className="text-sm text-muted">{p.ultimaVisita ? fmtFecha(new Date(p.ultimaVisita)) : "Sin visitas"}</span>
            <span className="flex w-[190px] items-center justify-end gap-2">
              <Link href={`/pacientes/${p.id}/editar`} className="btn-accion">
                <Pencil size={13} strokeWidth={1.8} /> Editar
              </Link>
              <Eliminar action={eliminarPaciente} id={p.id} nombre={p.nombre} aviso="Solo se puede si no tiene turnos, consultas ni pagos." />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
