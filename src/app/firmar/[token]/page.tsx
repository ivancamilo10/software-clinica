import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { Metadata } from "next";
import { CheckCircle2 } from "@/components/iconos";
import { getSolicitudPorToken } from "@/lib/solicitudes";
import { getNombreClinica } from "@/lib/consentimientos";
import { ConsentimientoForm } from "@/components/consentimiento-form";
import { fmtFecha, fmtFechaHora } from "@/lib/fechas";

export const metadata: Metadata = { title: "Firma tu consentimiento", robots: { index: false }, referrer: "no-referrer" };

/** Página pública a la que llega el paciente desde WhatsApp. Muestra sólo lo necesario: nada de su historia clínica. */
export default async function FirmarPage({ params }: PageProps<"/firmar/[token]">) {
  await connection();
  const { token } = await params;
  const [s, clinica] = await Promise.all([getSolicitudPorToken(token), getNombreClinica()]);
  if (!s) notFound();
  const vencida = s.s.venceEn < new Date();

  return (
    <div className="min-h-dvh bg-canvas px-5 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <header>
          {/* eslint-disable-next-line @next/next/no-img-element -- logo estático */}
          <img src="/logo.png" alt={clinica} className="mb-5 h-20 w-auto" />
          <h1 className="text-[28px] font-semibold leading-tight">{s.plantilla.nombre}</h1>
          <p className="mt-1 text-muted">
            {[s.s.procedimiento, s.inicio && `cita del ${fmtFechaHora(s.inicio)}`, s.profesional].filter(Boolean).join(", ")}
          </p>
        </header>

        {s.s.estado === "firmado" ? (
          <div className="card flex items-start gap-4 p-6">
            <CheckCircle2 size={28} className="shrink-0 text-success" />
            <div>
              <p className="text-lg font-semibold">Listo, recibimos tu firma</p>
              <p className="text-muted">Guardamos una copia en tu historia. Si quieres el PDF, pídelo por WhatsApp escribiendo «consentimiento».</p>
            </div>
          </div>
        ) : s.s.estado !== "pendiente" || vencida ? (
          <div className="card p-6">
            <p className="text-lg font-semibold">Este enlace ya no está disponible</p>
            <p className="text-muted">Escríbenos por WhatsApp y te enviamos uno nuevo.</p>
          </div>
        ) : (
          <>
            <p>
              Hola, {s.p.nombres.split(" ")[0]}. Lee con calma. Si algo no te queda claro, no firmes todavía: pregúntale al profesional antes del procedimiento.
            </p>
            <ConsentimientoForm
              token={token}
              texto={s.plantilla.texto}
              esProcedimiento={s.plantilla.tipo === "procedimiento"}
              procedimientoInicial={s.s.procedimiento}
              variables={{ paciente: `${s.p.nombres} ${s.p.apellidos}`, documento: `${s.p.tipoDocumento} •••${s.p.documento.slice(-2)}`, clinica, profesional: s.profesional, fecha: fmtFecha(new Date()) }}
            />
          </>
        )}
        <footer className="border-t border-line pt-4 text-[13px] text-muted">Este enlace es personal: no lo compartas. Al firmar guardamos la fecha, la hora y la dirección de red desde la que lo hiciste.</footer>
      </div>
    </div>
  );
}
