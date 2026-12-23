import type { Metadata } from "next";
import Link from "next/link";
import { EscribirPaciente, MarcarPaciente } from "@/components/recuperar-botones";
import { Empty, Fichas, PageHeader } from "@/components/ui";
import { requerir } from "@/lib/auth";
import { fmtFecha } from "@/lib/fechas";
import { puede } from "@/lib/permisos";
import { getPorRecuperar, MESES, type PorRecuperar } from "@/lib/recuperar";
import { normalizarCelular } from "@/lib/telefono";

export const metadata: Metadata = { title: "Pacientes por recuperar" };

/** Sin nombrar el tratamiento: otra persona puede leer la pantalla del celular. */
const mensaje = (nombre: string) =>
  `Hola ${nombre.split(" ")[0]}, te escribimos del consultorio de la Dra. Angélica Gnecco. Hace un tiempo no te vemos y queremos saber cómo sigues. ¿Te apartamos un espacio para tu control? Si prefieres no recibir estos mensajes, dínoslo.`;

export default async function RecuperarPage({ searchParams }: PageProps<"/recuperar">) {
  const u = await requerir("tareas");
  const sp = await searchParams;
  const meses = MESES.find((m) => m === sp.meses) ?? "6";
  const { porEscribir, escritos, noEscribir, resultado } = await getPorRecuperar(Number(meses));
  const agendar = puede(u.rol, "agendar");

  const lista = (l: PorRecuperar[], accion: (p: PorRecuperar) => React.ReactNode) => (
    <ul className="card divide-y divide-line px-5">
      {l.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
          <div className="min-w-0 flex-1 basis-60">
            <Link href={`/pacientes/${p.id}`} className="font-semibold hover:text-brand">
              {p.nombre}
            </Link>
            <p className="text-sm text-muted">
              Última visita el {fmtFecha(new Date(p.ultima))}
              {p.servicio && `, ${p.servicio}`}.{p.visitas > 0 && ` Ha venido ${p.visitas} ${p.visitas === 1 ? "vez" : "veces"}.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {agendar && (
              <Link href={`/agenda/nuevo?paciente=${p.id}`} className="btn-accion">
                Agendar
              </Link>
            )}
            {accion(p)}
          </div>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-8">
      <PageHeader title="Pacientes por recuperar" subtitle="Vinieron, llevan meses sin volver y no tienen cita. Primero los más fieles." />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Fichas etiqueta="Tiempo sin venir" actual={meses} opciones={MESES.map((m) => ({ v: m, l: `Más de ${m} meses`, href: `/recuperar?meses=${m}` }))} />
        {resultado.escritos > 0 && (
          <p>
            En los últimos seis meses se le escribió a <b>{resultado.escritos}</b> y <b className="text-success">{resultado.volvieron}</b> {resultado.volvieron === 1 ? "volvió" : "volvieron"} a agendar.
          </p>
        )}
      </div>

      <section className="space-y-3">
        <h2 className="section-title">Por escribir ({porEscribir.length})</h2>
        {porEscribir.length === 0 ? (
          <div className="card">
            <Empty>Nadie por ahora.</Empty>
          </div>
        ) : (
          lista(porEscribir, (p) => {
            const celular = normalizarCelular(p.telefono);
            if (!p.autoriza) return <span className="text-sm text-muted">No ha autorizado mensajes</span>;
            if (!celular) return <span className="text-sm text-muted">Sin celular</span>;
            return (
              <>
                <MarcarPaciente id={p.id} tipo="no_escribir">
                  No escribirle
                </MarcarPaciente>
                <EscribirPaciente id={p.id} href={`https://wa.me/${celular}?text=${encodeURIComponent(mensaje(p.nombre))}`} />
              </>
            );
          })
        )}
      </section>

      {escritos.length > 0 && (
        <section className="space-y-3">
          <h2 className="section-title">Ya se les escribió ({escritos.length})</h2>
          {lista(escritos, (p) => (
            <span className="text-sm text-muted">Mensaje del {fmtFecha(new Date(p.escrito!))}</span>
          ))}
        </section>
      )}
      {noEscribir.length > 0 && (
        <details>
          <summary className="btn-accion w-fit list-none">No quieren mensajes ({noEscribir.length})</summary>
          <div className="mt-3">
            {lista(noEscribir, (p) => (
              <MarcarPaciente id={p.id} tipo="incluir">
                Volver a incluir
              </MarcarPaciente>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
