import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Download } from "@/components/iconos";
import { CamaraFotos } from "@/components/camara-fotos";
import { ComparadorFotos } from "@/components/comparador-fotos";
import { PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { requerir } from "@/lib/auth";
import { borrarPractica } from "@/lib/fotos-actions";
import { DIAS_PRACTICA, getFotosPractica, PACIENTE_PRACTICA } from "@/lib/fotos-practica";
import { puede } from "@/lib/permisos";
import { porZona } from "@/lib/zonas-foto";
import antes from "./antes.jpg";
import despues from "./despues.jpg";

export const metadata: Metadata = { title: "Practicar con las fotos" };

const API = "/api/fotos/practica";
const TIPO: Record<string, string> = { antes: "Antes", despues: "Después", otra: "Otra" };

export default async function PracticaPage() {
  const u = await requerir("fotos");
  const fotos = await getFotosPractica(u.id);
  return (
    <div className="space-y-6">
      <Link href="/fotos" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
        <ArrowLeft size={15} /> Fotos de pacientes
      </Link>
      <PageHeader title="Practica con las fotos" subtitle={`La cámara es la real, pero nada entra a la historia de un paciente. Sólo tú ves estas fotos y se borran solas a los ${DIAS_PRACTICA} días.`} />
      <CamaraFotos practica inicial={PACIENTE_PRACTICA} datosIniciales={{ autorizado: true, fotos }} deHoy={[]} />

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-semibold">{fotos.length ? "Tu álbum de práctica" : "Así se verá el resultado"}</h2>
          {fotos.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <a href={`${API}/pdf`} target="_blank" rel="noreferrer" className="btn-ghost">
                <Download size={16} /> Ver el PDF de muestra
              </a>
              <ActionForm action={borrarPractica}>
                <SubmitButton>Borrar la práctica</SubmitButton>
              </ActionForm>
            </div>
          )}
        </div>
        {fotos.length === 0 ? (
          <div className="card max-w-2xl space-y-3 p-5">
            <p className="text-muted">Arrastra la línea. Es una ilustración: toma dos fotos de la misma zona y aquí saldrán las tuyas.</p>
            <ComparadorFotos zona="Mejillas" antes={[{ src: antes.src, etiqueta: "Primera consulta" }]} despues={[{ src: despues.src, etiqueta: "Seis semanas después" }]} ajustar={{ medir: puede(u.rol, "clinico") }} />
          </div>
        ) : (
          <div className="grid items-start gap-5 lg:grid-cols-2">
            {porZona(fotos).map((g) => {
              const lados = (tipo: string) => g.fotos.filter((f) => f.tipo === tipo).map((f, i, t) => ({ src: `${API}/${f.id}`, etiqueta: t.length > 1 ? `${f.fecha}, foto ${t.length - i}` : f.fecha }));
              const a = lados("antes").reverse();
              const d = lados("despues");
              return (
                <div key={g.zona} className="card space-y-4 p-5">
                  <h3 className="section-title">{g.zona}</h3>
                  {a.length > 0 && d.length > 0 ? <ComparadorFotos key={`${a.length}-${d.length}`} zona={g.zona} antes={a} despues={d} ajustar={{ medir: puede(u.rol, "clinico") }} /> : <p className="text-sm text-muted">Toma ahora la foto de {a.length ? "después" : "antes"} de esta zona para compararlas.</p>}
                  <ul className="flex gap-2 overflow-x-auto">
                    {g.fotos.map((f) => (
                      <li key={f.id} className="w-24 shrink-0 text-xs text-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element -- foto protegida por sesión */}
                        <img src={`${API}/${f.id}?m=1`} alt={`${g.zona}, ${TIPO[f.tipo]?.toLowerCase()}`} loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
                        {TIPO[f.tipo]}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
