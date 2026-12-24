import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft, ArrowRight } from "@/components/iconos";
import { Casilla, ConfigForm } from "@/components/config-form";
import { Aviso, Empty, Field, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { requerir } from "@/lib/auth";
import { getConfig } from "@/lib/configuracion";
import { fmtFechaHora, hoyISO } from "@/lib/fechas";
import { enviarInformeAhora } from "@/lib/informe-actions";
import { getInforme, historialInformes, htmlInforme } from "@/lib/informe-mensual";
import { mensajeSinConfigurar, modo } from "@/lib/modos";
import { moverMes, nombreMes } from "@/lib/tablero";

export const metadata: Metadata = { title: "Informe mensual" };

export default async function InformeMensualPage({ searchParams }: PageProps<"/informe-mensual">) {
  await connection();
  await requerir("verIngresos");
  const sp = await searchParams;
  const actual = hoyISO().slice(0, 7);
  const mes = typeof sp.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes) && sp.mes <= actual ? sp.mes : actual;
  const [c, informe, historial] = await Promise.all([getConfig("informeMensual"), getInforme(mes), historialInformes()]);
  const m = modo("correo");

  return (
    <div className="space-y-6">
      <PageHeader title="Informe mensual" subtitle="Cuánto generó la consulta y cuántos pacientes se atendieron, por correo y sin entrar al sistema." />
      {m === "sin_configurar" && <Aviso tono="aviso">{mensajeSinConfigurar("correo")} Mientras tanto puedes ver el informe aquí y descargarlo en PDF.</Aviso>}
      {m === "sandbox" && <Aviso tono="aviso">El correo está en modo de prueba: se registra el envío, pero no sale ningún mensaje.</Aviso>}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1">
              <Link href={`/informe-mensual?mes=${moverMes(mes, -1)}`} className="btn-circle" aria-label="Mes anterior">
                <ArrowLeft size={16} />
              </Link>
              <h2 className="min-w-44 text-center text-lg font-semibold first-letter:uppercase">{nombreMes(mes)}</h2>
              {mes < actual && (
                <Link href={`/informe-mensual?mes=${moverMes(mes, 1)}`} className="btn-circle" aria-label="Mes siguiente">
                  <ArrowRight size={16} />
                </Link>
              )}
            </div>
            <a href={`/informe-mensual/pdf?mes=${mes}`} className="btn-ghost">
              Descargar PDF
            </a>
          </div>
          {mes === actual && <p className="text-sm text-muted">Este mes aún no termina: son las cifras hasta hoy. El envío automático manda siempre el mes ya completo.</p>}
          <iframe title={`Vista previa: ${informe.titulo}`} srcDoc={htmlInforme(informe)} sandbox="" className="h-[1120px] w-full rounded-[10px] border border-line bg-canvas" />
        </section>

        <aside className="space-y-6">
          <section className="card p-5">
            <h2 className="section-title mb-4">Envío automático</h2>
            <ConfigForm clave="informeMensual">
              <Field label="Correo de la doctora" hint="Si son varios, sepáralos con coma.">
                <input name="correos" className="input" defaultValue={c.correos.join(", ")} placeholder="nombre@correo.com" inputMode="email" autoComplete="off" />
              </Field>
              <Field label="Día de cada mes" hint="Se envía el informe del mes que acaba de terminar.">
                <input name="dia" type="number" min={1} max={28} defaultValue={c.dia} className="input" required />
              </Field>
              <Casilla name="activo" marcada={c.activo}>
                Enviarlo solo cada mes
              </Casilla>
            </ConfigForm>
          </section>
          <section className="card space-y-3 p-5">
            <h2 className="section-title">Enviar ahora</h2>
            <p className="text-sm text-muted">{c.correos.length ? `El informe de ${nombreMes(mes)} sale a ${c.correos.join(", ")}.` : "Guarda primero un correo."}</p>
            {c.correos.length > 0 && (
              <ActionForm action={enviarInformeAhora} exito={m === "sandbox" ? "Registrado en modo de prueba: no salió ningún correo." : "Informe enviado."}>
                <input type="hidden" name="mes" value={mes} />
                <SubmitButton>Enviar ahora</SubmitButton>
              </ActionForm>
            )}
          </section>
          <section className="card p-5">
            <h2 className="section-title mb-2">Envíos</h2>
            {historial.length === 0 && <Empty>Todavía no se ha enviado ninguno.</Empty>}
            <ul className="divide-y divide-line text-sm">
              {historial.map((h) => (
                <li key={h.id} className="py-2.5">
                  <p className="flex justify-between gap-3">
                    <span className="font-semibold first-letter:uppercase">{nombreMes(h.mes)}</span>
                    <span className={h.estado === "fallido" ? "text-danger" : "text-success"}>{h.estado === "fallido" ? "No salió" : h.estado === "enviando" ? "Enviando" : h.simulado ? "De prueba" : "Enviado"}</span>
                  </p>
                  <p className="text-[13px] text-muted">
                    {fmtFechaHora(h.fecha)}, {h.automatico ? "automático" : "a mano"}
                  </p>
                  {h.error && <p className="text-[13px] text-danger">{h.error}</p>}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
