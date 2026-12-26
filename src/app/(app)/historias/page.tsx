import Link from "next/link";
import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { pacienteAccesible } from "@/lib/hc";
import { schema } from "@/db";
import { HistoriaLey } from "@/components/historia-ley";
import { Search, ShieldCheck } from "@/components/iconos";
import { listConsultasRecientes } from "@/lib/queries";
import { Avatar, Empty, PageHeader } from "@/components/ui";
import { fmtFechaHora } from "@/lib/fechas";

export const metadata: Metadata = { title: "Historias clínicas" };

export default async function HistoriasPage({ searchParams }: PageProps<"/historias">) {
  const u = await requerir("historia");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const lista = await listConsultasRecientes(q || undefined, pacienteAccesible(u, schema.pacientes.id));

  return (
    <div>
      <PageHeader
        title="Historias clínicas"
        subtitle="Evoluciones de tus pacientes (los que atiendes o tienes con acceso de emergencia). Busca por paciente, documento, diagnóstico o CIE-10."
        action={
          <a href="#ley" className="btn-ghost">
            <ShieldCheck size={18} /> Basada en la ley colombiana
          </a>
        }
      />
      <form className="mb-6 flex max-w-md items-center gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Ej. hipertensión, I10, García…" className="input" aria-label="Buscar en historias" />
        <button className="btn-circle" aria-label="Buscar">
          <Search size={16} />
        </button>
      </form>

      <div className="card p-2">
        {lista.length === 0 && (
          <Empty>
            {q ? "Ninguna consulta coincide. Si es un paciente nuevo, todavía no tiene consultas. " : "Todavía no hay consultas. "}
            <Link href={q ? `/pacientes?q=${encodeURIComponent(q)}` : "/pacientes"} className="font-semibold text-brand hover:underline">
              Buscar en Pacientes
            </Link>
          </Empty>
        )}
        {lista.map((c) => (
          <Link key={c.id} href={`/pacientes/${c.pacienteId}`} className="fila md:grid-cols-[1.4fr_1.6fr_1fr_0.9fr]">
            <span className="flex min-w-0 items-center gap-3">
              <Avatar name={c.paciente} size="sm" />
              <span className="truncate text-sm font-semibold">{c.paciente}</span>
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm">{c.motivo}</span>
              {c.diagnostico && (
                <span className="block truncate text-xs text-brand">
                  {c.cie10 && <b>{c.cie10} </b>}
                  {c.diagnostico}
                </span>
              )}
            </span>
            <span className="truncate text-sm text-muted">{c.profesional}</span>
            <span className="text-xs text-muted">{fmtFechaHora(c.fecha)}</span>
          </Link>
        ))}
      </div>

      <HistoriaLey rol={u.rol} />
    </div>
  );
}
