import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft, ArrowRight } from "@/components/iconos";
import { Empty, PageHeader } from "@/components/ui";
import { requerir } from "@/lib/auth";
import { hoyISO } from "@/lib/fechas";
import { getResultados, POR_PARTE } from "@/lib/resultados";
import { moverMes, nombreMes } from "@/lib/tablero";

export const metadata: Metadata = { title: "Resultados del mes" };

export default async function ResultadosPage({ searchParams }: PageProps<"/resultados">) {
  await connection();
  const u = await requerir("resultados");
  const sp = await searchParams;
  const actual = hoyISO().slice(0, 7);
  const mes = typeof sp.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes) && sp.mes <= actual ? sp.mes : actual;
  const { lista, comparaciones, sinAntes } = await getResultados(mes, u.rol === "medico" ? (u.profesionalId ?? -1) : null);
  const partes = Math.ceil(lista.length / POR_PARTE);
  return (
    <div className="space-y-6">
      <PageHeader title="Resultados del mes" subtitle="El antes y después de cada paciente que vino a control, listo para guardar en un PDF." />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1">
          <Link href={`/resultados?mes=${moverMes(mes, -1)}`} className="btn-circle" aria-label="Mes anterior">
            <ArrowLeft size={16} />
          </Link>
          <h2 className="min-w-44 text-center text-lg font-semibold first-letter:uppercase">{nombreMes(mes)}</h2>
          {mes < actual && (
            <Link href={`/resultados?mes=${moverMes(mes, 1)}`} className="btn-circle" aria-label="Mes siguiente">
              <ArrowRight size={16} />
            </Link>
          )}
        </div>
        {lista.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: partes }, (_, i) => (
              <span key={i} className="flex flex-wrap gap-2">
                <a href={`/resultados/pdf?mes=${mes}&parte=${i + 1}`} className="btn-primary">
                  Descargar PDF{partes > 1 && `, parte ${i + 1}`}
                </a>
                <a href={`/resultados/pdf?mes=${mes}&parte=${i + 1}&nombres=no`} className="btn-ghost">
                  Sin nombres{partes > 1 && `, parte ${i + 1}`}
                </a>
              </span>
            ))}
          </div>
        )}
      </div>

      {lista.length === 0 ? (
        <div className="card">
          <Empty>Nadie tiene todavía foto de antes y de después en {nombreMes(mes)}. Aparecen solos cuando tomas la foto de «después» de una zona que ya tenía la de «antes».</Empty>
        </div>
      ) : (
        <>
          <p className="text-muted">
            {lista.length} {lista.length === 1 ? "paciente" : "pacientes"}, {comparaciones} {comparaciones === 1 ? "comparación" : "comparaciones"}.
            {sinAntes > 0 && ` ${sinAntes} ${sinAntes === 1 ? "foto" : "fotos"} de «después» no ${sinAntes === 1 ? "sale" : "salen"} porque esa zona no tiene foto de antes.`}
          </p>
          <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
            {lista.flatMap((r) =>
              r.pares.map((p) => (
                <li key={p.despues.id}>
                  <Link href={`/pacientes/${r.pacienteId}/fotos`} className="group block">
                    <span className="grid aspect-[4/3] grid-cols-2 gap-0.5 overflow-hidden rounded-xl bg-well">
                      {[p.antes, p.despues].map((f, i) => (
                        // eslint-disable-next-line @next/next/no-img-element -- miniatura protegida por sesión
                        <img key={f.id} src={`/api/fotos/${f.id}?m=1`} alt={`${p.zona}, ${i ? "después" : "antes"}`} loading="lazy" className="size-full object-cover" />
                      ))}
                    </span>
                    <span className="mt-2 block font-semibold group-hover:text-brand">{r.paciente}</span>
                    <span className="block text-sm text-muted">
                      {p.zona}, {p.tiempo === "El mismo día" ? "el mismo día" : `${p.tiempo} después`}
                    </span>
                  </Link>
                </li>
              )),
            )}
          </ul>
        </>
      )}
    </div>
  );
}
