import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Check } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { puede, atiende, nombreRol, type Rol } from "@/lib/permisos";
import { puestaEnMarcha } from "@/lib/puesta-en-marcha";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Guía" };

type Paso = { t: string; d: string; href: string };
const RECORRIDO: Record<Rol, Paso[]> = {
  recepcion: [
    { t: "Mira tu día", d: "La lente muestra quién sigue y quién ya llegó.", href: "/" },
    { t: "Registra un paciente", d: "Con su celular de WhatsApp y la autorización de datos.", href: "/pacientes/nuevo" },
    { t: "Dale una cita", d: "Elige servicio y hora; el sistema cuida los cruces.", href: "/agenda/nuevo" },
    { t: "Marca su llegada", d: "Confirmar, Llegó y Pasó a consulta, desde la lista.", href: "/agenda?vista=lista" },
    { t: "Cobra", d: "Abre la caja, cobra la atención y entrega la factura.", href: "/caja" },
    { t: "Atiende el chat", d: "Empieza por quienes esperan a una persona.", href: "/chat?estado=espera" },
  ],
  medico: [
    { t: "Carga tu firma", d: "Se estampa en cada consulta que cierres.", href: "/cuenta" },
    { t: "Mira tu día", d: "El siguiente paciente está en el centro de la lente.", href: "/" },
    { t: "Atiende", d: "Pulsa Atender: verás el resumen del historial al lado del formulario.", href: "/agenda?vista=lista" },
    { t: "Dicta y revisa", d: "La IA ordena tu dictado; tú corriges y firmas.", href: "/agenda?vista=lista" },
    { t: "Corrige con una nota", d: "Una consulta firmada no cambia: se aclara debajo.", href: "/historias" },
  ],
  contador: [
    { t: "Revisa la caja", d: "Cobros, egresos y cierres.", href: "/caja" },
    { t: "Emite facturas", d: "Desde «Por facturar», ante la DIAN.", href: "/factura-electronica" },
    { t: "Cobra a las EPS", d: "Factura, radica y registra pagos o glosas.", href: "/facturacion" },
    { t: "Controla el consumo", d: "Lo que cobran WhatsApp, IA y Factus.", href: "/consumo" },
  ],
  admin: [
    { t: "Completa la puesta en marcha", d: "Está arriba: avanza sola con lo que configures.", href: "/guia" },
    { t: "Prueba el asistente", d: "Conversa con él como si fueras paciente.", href: "/chat/simulador" },
    { t: "Mira los indicadores", d: "Citas, inasistencia e ingresos.", href: "/indicadores" },
    { t: "Supervisa la atención", d: "Alertas y puntajes de cada asesora.", href: "/supervision" },
    { t: "Revisa la auditoría", d: "Quién abrió cada historia.", href: "/auditoria" },
  ],
  auditor: [
    { t: "Abre la auditoría", d: "Filtra por acción, usuario o paciente.", href: "/auditoria" },
    { t: "Comprueba la integridad", d: "Cada consulta coincide con su huella.", href: "/auditoria" },
    { t: "Revisa la calidad", d: "Alertas y tiempos de respuesta.", href: "/supervision" },
  ],
};

const GLOSARIO: [string, string][] = [
  ["Nota aclaratoria", "Corrección o agregado a una consulta ya firmada. La original no cambia."],
  ["CIE-10", "Clasificación internacional de enfermedades: el código de cada diagnóstico, como L70.0 (acné vulgar)."],
  ["Huella", "Código calculado con el contenido firmado. Si alguien lo altera, deja de coincidir."],
  ["Fototipo", "Escala de Fitzpatrick, de I a VI: cómo responde la piel al sol. Orienta el láser y la fotoprotección."],
  ["CUFE", "Código único de una factura electrónica. Con él se consulta en la DIAN."],
  ["Rango de numeración", "Los números de factura que la DIAN autoriza, con prefijo y fecha de vencimiento."],
  ["Kardex", "Cada entrada y salida de un producto, con el saldo que queda."],
  ["Arqueo", "Contar el efectivo al cerrar la caja y compararlo con lo registrado."],
  ["RIPS", "Reporte de las atenciones que se entrega a las EPS."],
  ["FHIR", "Formato estándar para compartir historias clínicas entre instituciones."],
];

export default async function GuiaPage() {
  const u = await requerir("guia");
  // La Dra. administra y atiende: ve primero la consulta y después la administración.
  const recorrido = u.rol === "admin" && atiende(u) ? [...RECORRIDO.medico, ...RECORRIDO.admin] : RECORRIDO[u.rol];
  const pasos = puede(u.rol, "configuracion") ? await puestaEnMarcha() : [];
  const hechos = pasos.filter((p) => p.hecho).length;
  const siguiente = pasos.find((p) => !p.hecho);
  return (
    <div className="max-w-5xl space-y-12">
      <div>
        <PageHeader title="Guía" subtitle="Lo esencial para usar el sistema con confianza. En cada pantalla, el botón «Guía» explica qué hacer ahí." />
        {pasos.length > 0 && (
          <section>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
              <h2 className="text-2xl font-semibold">Puesta en marcha</h2>
              <p className="text-muted">
                {hechos} de {pasos.length} listos
              </p>
            </div>
            <div className="mb-5 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Avance de la puesta en marcha" aria-valuenow={hechos} aria-valuemin={0} aria-valuemax={pasos.length}>
              <div className="h-full rounded-full bg-brand" style={{ width: `${(hechos / pasos.length) * 100}%` }} />
            </div>
            <ul className="card grid divide-line px-5 sm:grid-cols-2 sm:gap-x-10">
              {pasos.map((p) => (
                <li key={p.titulo} className="border-b border-line">
                  <Link href={p.href} className="group flex items-start gap-3 py-3.5">
                    <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${p.hecho ? "bg-emerald-50 text-success" : p === siguiente ? "bg-oro-claro text-ink" : "bg-well text-faint"}`}>{p.hecho ? <Check size={14} strokeWidth={2.5} aria-label="Listo" /> : <ArrowRight size={13} aria-label="Pendiente" />}</span>
                    <span>
                      <span className={`block font-semibold group-hover:text-brand ${p.hecho ? "text-muted" : ""}`}>{p.titulo}</span>
                      <span className="block text-sm text-muted">{p === siguiente ? `Sigue este. ${p.detalle}` : p.detalle}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <section>
        <h2 className="mb-1 text-2xl font-semibold">Tu recorrido</h2>
        <p className="mb-5 text-muted">Para tu perfil: {nombreRol(u).toLowerCase()}. Hazlo una vez en orden y ya conoces el sistema.</p>
        <ol className="grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {recorrido.map((p, i) => (
            <li key={p.t} className="border-t-2 border-brand pt-3">
              <Link href={p.href} className="group block">
                <span className="con-remate text-2xl font-semibold text-brand">{i + 1}</span>
                <span className="mt-1 block text-lg font-semibold group-hover:text-brand">{p.t}</span>
                <span className="block text-muted">{p.d}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="mb-4 text-2xl font-semibold">Palabras que verás</h2>
        <dl className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
          {GLOSARIO.map(([k, v]) => (
            <div key={k}>
              <dt className="font-semibold">{k}</dt>
              <dd className="text-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
