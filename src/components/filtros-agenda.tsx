import type { UsuarioSesion } from "@/lib/auth";
import { listProfesionales } from "@/lib/queries";
import { listSalas, serviciosConSalas } from "@/lib/salas";
import { SelectAuto } from "@/components/ui/select-auto";

export type Filtro = { profesionalId?: number; servicioId?: number; salaId?: number; todos?: boolean };
const num = (v: unknown) => (typeof v === "string" ? Number(v) || undefined : undefined);

/** Un profesional clínico ve por defecto sólo su agenda; «Todos» usa profesional=todos. */
export function leerFiltros(sp: Record<string, string | string[] | undefined>, u: UsuarioSesion): Filtro {
  const explicito = typeof sp.profesional === "string";
  return { profesionalId: explicito ? num(sp.profesional) : u.rol === "medico" ? (u.profesionalId ?? undefined) : undefined, servicioId: num(sp.servicio), salaId: num(sp.sala), todos: explicito && !num(sp.profesional) };
}

export const qsFiltros = (f: Filtro) => `${f.profesionalId ? `&profesional=${f.profesionalId}` : f.todos ? "&profesional=todos" : ""}${f.servicioId ? `&servicio=${f.servicioId}` : ""}${f.salaId ? `&sala=${f.salaId}` : ""}`;

/** Filtros por profesional, servicio y sala. Se aplican al elegir. */
export async function FiltrosAgenda({ base, oculto, sedeId, filtro }: { base: string; oculto: Record<string, string>; sedeId: number; filtro: Filtro }) {
  const [pros, servicios, salas] = await Promise.all([listProfesionales({ soloActivos: true, sedeId }), serviciosConSalas(), listSalas(sedeId)]);
  return (
    <form action={base} className="mb-5 flex items-center gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:[scrollbar-width:none] sm:flex-wrap" aria-label="Filtros">
      {Object.entries(oculto).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <SelectAuto name="profesional" etiqueta="Profesional" valor={String(filtro.profesionalId ?? "todos")} opciones={[["todos", "Todos los profesionales"], ...pros.map(({ p }) => [String(p.id), p.nombre] as [string, string])]} />
      <SelectAuto name="servicio" etiqueta="Servicio" valor={String(filtro.servicioId ?? "")} opciones={[["", "Todos los servicios"], ...servicios.filter((s) => s.activo).map((s) => [String(s.id), s.nombre] as [string, string])]} />
      {salas.length > 0 && <SelectAuto name="sala" etiqueta="Sala" valor={String(filtro.salaId ?? "")} opciones={[["", "Todas las salas"], ...salas.map(({ s }) => [String(s.id), s.nombre] as [string, string])]} />}
    </form>
  );
}
