import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CabeceraPaciente } from "@/components/ficha-paciente";
import { Camera } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { fmtFecha } from "@/lib/fechas";
import { getVitrina } from "@/lib/vitrina";
import { consentimientoVigente, getFotosPaciente, nombreTipoFoto } from "@/lib/fotos";
import { getPaciente } from "@/lib/queries";
import { accesoHC, auditarLecturaDiferida } from "@/lib/hc";
import { getMediciones } from "@/lib/mediciones";
import { puede } from "@/lib/permisos";
import { MedicionesLista } from "@/components/mediciones-lista";
import { claveZona, porZona } from "@/lib/zonas-foto";
import { ComparadorFotos } from "@/components/comparador-fotos";
import { Eliminar } from "@/components/ui/crud";
import { borrarFotoPrueba } from "@/lib/prueba-actions";
import { Empty, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Antes y después" };

export default async function FotosPacientePage({ params }: PageProps<"/pacientes/[id]/fotos">) {
  const u = await requerir("fotos");
  const id = Number((await params).id);
  const [data, fotos, difusion, vitrina] = await Promise.all([getPaciente(id), getFotosPaciente(id), consentimientoVigente(id, "difusion"), getVitrina(id)]);
  const compartir = { pacienteId: id, autorizado: !!difusion, enVitrina: vitrina.map((v) => `${v.antesId}-${v.despuesId}`) };
  if (!data) notFound();
  const p = data.paciente;
  // Medir es del profesional con acceso a la historia; las asesoras toman, comparan y comparten.
  const acceso = puede(u.rol, "clinico") ? await accesoHC(u, id) : null;
  const clinico = !!acceso?.ok;
  const mediciones = clinico ? await getMediciones(id) : [];
  if (acceso?.ok && mediciones.length) await auditarLecturaDiferida(u, id, acceso.via, "Comparaciones de fotos");
  return (
    <div className="max-w-5xl space-y-6">
      <CabeceraPaciente id={id} u={u} activa="fotos" datos={data} acceso={acceso ?? undefined} />
      <PageHeader
        title="Antes y después"
        subtitle="Fotos clínicas antes y después."
        action={
          <Link href={`/fotos?paciente=${id}`} className="btn-primary">
            <Camera size={18} /> Tomar foto
          </Link>
        }
      />
      {!fotos.length && <Empty>Aún no tiene fotos.</Empty>}
      {porZona(fotos).map((g) => {
        const lados = (tipo: string) => g.fotos.filter((f) => f.tipo === tipo).map((f) => ({ id: f.id, fecha: f.fecha.toISOString(), src: `/api/fotos/${f.id}`, etiqueta: `${fmtFecha(f.fecha)}${f.nota ? `, ${f.nota.slice(0, 40)}` : ""}` }));
        const antes = lados("antes").reverse(); // la primera: muestra todo el cambio
        const despues = lados("despues");
        const medidas = mediciones.filter((m) => claveZona(m.zona) === claveZona(g.zona) || (!m.zona && g.zona === "Sin zona"));
        return (
          <section key={g.zona} className="card space-y-4 p-5">
            <h2 className="section-title">{g.zona}</h2>
            {antes.length && despues.length ? <ComparadorFotos zona={g.zona} antes={antes} despues={despues} compartir={compartir} ajustar={{ medir: clinico, pacienteId: id }} /> : <p className="text-sm text-muted">{antes.length ? "Cuando tomes la foto de después, aquí podrás compararlas." : "Falta una foto de antes para comparar."}</p>}
            {medidas.length > 0 && (
              <div>
                <h3 className="font-semibold">Comparaciones guardadas</h3>
                <MedicionesLista mediciones={medidas} anular />
              </div>
            )}
            <ul className="flex gap-2 overflow-x-auto">
              {g.fotos.map((f) => (
                <li key={f.id} className="w-28 shrink-0">
                  <a href={`/api/fotos/${f.id}`} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element -- miniatura protegida por sesión */}
                    <img src={`/api/fotos/${f.id}?m=1`} alt={`${nombreTipoFoto(f.tipo)}, ${fmtFecha(f.fecha)}`} loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
                    <span className="mt-1 block text-xs text-muted">
                      {nombreTipoFoto(f.tipo)}, {fmtFecha(f.fecha)}
                    </span>
                  </a>
                  {p.esPrueba && <Eliminar action={borrarFotoPrueba} id={f.id} nombre="esta foto" aviso="Es una historia de prueba." />}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
