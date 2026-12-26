import Link from "next/link";
import { sql } from "drizzle-orm";
import { ShieldCheck } from "@/components/iconos";
import { db } from "@/db";
import { filas } from "@/lib/facturacion";
import { puede, type Rol } from "@/lib/permisos";

/**
 * Lo que pide la norma y cómo lo hace el software. Cada línea describe algo que ya funciona (los candados están en la base).
 * En julio de 2026 el Ministerio publicó un proyecto que reemplazaría las resoluciones 1995 de 1999 y 839 de 2017:
 * al expedirse, hay que revisar esta lista.
 */
const REGLAS: { pide: string; hace: string; norma: string }[] = [
  { pide: "Identificar al paciente", hace: "La historia lleva documento, edad, sexo, ocupación, dirección, aseguradora y responsable. Si falta un dato, avisa cuál.", norma: "Resolución 1995 de 1999" },
  { pide: "Escribir en orden y con autor", hace: "Cada consulta queda con número de folio, fecha, hora, nombre, registro y firma de quien atendió.", norma: "Resolución 1995 de 1999" },
  { pide: "No cambiar lo firmado", hace: "Una consulta firmada no se edita ni se borra. Se corrige con una nota aclaratoria y el original queda a la vista. Sólo la historia de práctica se puede editar.", norma: "Resolución 1995 de 1999" },
  { pide: "Firma electrónica que se pueda comprobar", hace: "Al firmar se guarda una huella del contenido. Si alguien lo altera, el software lo muestra.", norma: "Ley 527 de 1999" },
  { pide: "Reserva de la historia", hace: "La abre quien atiende al paciente; por emergencia, otro profesional con un motivo escrito. Cada vez que se ve o se imprime queda en la auditoría.", norma: "Ley 23 de 1981" },
  { pide: "Autorización del paciente", hace: "Los consentimientos se firman en pantalla, quedan con su historia y se pueden revocar.", norma: "Ley 23 de 1981 y Ley 1581 de 2012" },
  { pide: "Conservarla al menos 15 años", hace: "El software la guarda 20 años desde la última atención y no deja borrarla.", norma: "Resolución 839 de 2017" },
  { pide: "Que el paciente pueda tenerla", hace: "Se le entrega completa en PDF, y queda anotado para quién fue la copia.", norma: "Ley 23 de 1981 y Ley 2015 de 2020" },
  { pide: "Poder compartirla con otras instituciones", hace: "Se exporta en HL7 FHIR R4, el formato de intercambio.", norma: "Ley 2015 de 2020 y Resolución 866 de 2021" },
];

const NORMAS: { norma: string; trata: string; clinica: string }[] = [
  { norma: "Resolución 1995 de 1999", trata: "Cómo se escribe, se firma y se reserva la historia clínica.", clinica: "Aplica a cada consulta." },
  { norma: "Resolución 839 de 2017", trata: "Cuánto tiempo se conserva y cómo se custodia.", clinica: "Aplica a todas las historias." },
  { norma: "Ley 2015 de 2020 y Resolución 866 de 2021", trata: "Historia clínica electrónica que se puede compartir y los datos que lleva.", clinica: "Aplica." },
  { norma: "Resolución 1888 de 2025", trata: "Resumen Digital de Atención (RDA) para el Ministerio.", clinica: "Aplica. Falta conectar el envío." },
  { norma: "Resolución 1799 de 2026", trata: "Agrega al RDA la entrega de medicamentos.", clinica: "Sólo si la clínica tiene servicio farmacéutico." },
  { norma: "Circular Externa 019 de 2026", trata: "Pasa al RDA los medicamentos que se pagan con recursos de las EPS.", clinica: "No aplica a la consulta particular." },
];

export async function HistoriaLey({ rol }: { rol: Rol }) {
  const [r] = filas<{ total: number; intactas: number; sinRegistro: string | null }>(
    await db.execute(sql`select
      (select count(*)::int from consultas) as total,
      (select count(*)::int from consultas c where c.huella = huella_consulta(c)) as intactas,
      (select string_agg(nombre, ', ' order by nombre) from profesionales where activo and coalesce(registro, '') = '') as "sinRegistro"`),
  );
  const alteradas = r.total - r.intactas;
  return (
    <section id="ley" aria-labelledby="titulo-ley" className="card mt-8 scroll-mt-24 p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="max-w-2xl">
          <h2 id="titulo-ley" className="section-title flex items-center gap-2">
            <ShieldCheck size={22} className="shrink-0 text-brand" /> Historia clínica basada en la ley colombiana
          </h2>
          <p className="mt-1 text-muted">Lo que pide la norma y cómo lo hace el software en cada consulta.</p>
        </div>
        {r.total > 0 && (
          <p className={`rounded-lg px-4 py-2.5 text-sm font-semibold ${alteradas ? "bg-rose-50 text-danger" : "bg-brand-50 text-brand"}`}>
            {alteradas ? `${alteradas} de ${r.total} consultas no coinciden con su firma` : `${r.total === 1 ? "La consulta firmada está intacta" : `Las ${r.total} consultas firmadas están intactas`}`}
          </p>
        )}
      </div>

      <dl className="mt-6 grid gap-x-10 gap-y-6 md:grid-cols-2">
        {REGLAS.map((x) => (
          <div key={x.pide}>
            <dt className="font-semibold">{x.pide}</dt>
            <dd className="mt-1">{x.hace}</dd>
            <dd className="mt-1 text-sm text-muted">{x.norma}</dd>
          </div>
        ))}
      </dl>

      <h3 className="mt-8 font-semibold">Normas vigentes</h3>
      <ul className="mt-2 divide-y divide-line">
        {NORMAS.map((x) => (
          <li key={x.norma} className="grid gap-x-6 gap-y-1 py-3 md:grid-cols-[1.1fr_1.6fr_1.2fr]">
            <span className="font-semibold">{x.norma}</span>
            <span>{x.trata}</span>
            <span className="text-muted">{x.clinica}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-muted">En julio de 2026 el Ministerio publicó un proyecto que uniría las resoluciones 1995 y 839. Mientras no se expida, siguen vigentes.</p>

      <div className="mt-7 rounded-lg bg-oro-50 p-4">
        <h3 className="font-semibold">Lo que falta</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {r.sinRegistro && (
            <li>
              El registro médico de {r.sinRegistro}. Sin él no se puede firmar.{" "}
              {puede(rol, "profesionales") && (
                <Link href="/profesionales" className="font-semibold text-brand hover:underline">
                  Agregarlo
                </Link>
              )}
            </li>
          )}
          <li>Enviar el RDA al Ministerio. El software genera el resumen de la historia, pero todavía no lo envía: falta el registro de la clínica como prestador y validar el archivo con el Ministerio.</li>
        </ul>
      </div>
    </section>
  );
}
