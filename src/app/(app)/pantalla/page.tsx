import type { Metadata } from "next";
import Link from "next/link";
import { Casilla, ConfigForm } from "@/components/config-form";
import { ExternalLink } from "@/components/iconos";
import { Field, PageHeader } from "@/components/ui";
import { requerir } from "@/lib/auth";
import { getConfig } from "@/lib/configuracion";
import { puede } from "@/lib/permisos";
import { getVitrina } from "@/lib/vitrina";

export const metadata: Metadata = { title: "Pantalla de la sala" };

export default async function PantallaPage() {
  const u = await requerir("salas");
  const [c, casos] = await Promise.all([getConfig("pantalla"), getVitrina()]);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Pantalla de la sala"
        subtitle="Para un televisor en la sala de espera: llama a cada paciente y, mientras tanto, muestra tus mensajes y resultados."
        action={
          <Link href="/sala-de-espera" target="_blank" className="btn-primary">
            Abrir la pantalla <ExternalLink size={16} />
          </Link>
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="card p-6">
          {puede(u.rol, "configuracion") ? (
            <ConfigForm clave="pantalla">
              <Casilla name="llamados" marcada={c.llamados}>
                Llamar al paciente cuando en la agenda se marque «Pasó a consulta»
              </Casilla>
              <Casilla name="voz" marcada={c.voz}>
                Decir el nombre en voz alta, además de la campana
              </Casilla>
              <Casilla name="vitrina" marcada={c.vitrina}>
                Mostrar los casos de la vitrina ({casos.length} con autorización firmada)
              </Casilla>
              <Field label="Mensajes" hint="Uno por renglón, hasta 8. Ej. Pregunta por el cuidado de tu piel después del láser.">
                <textarea name="mensajes" rows={5} className="input h-auto py-3" defaultValue={c.mensajes.join("\n")} />
              </Field>
              <Field label="WhatsApp de la consulta" hint="Con él aparece un código para avisar «Ya llegué». Vacío: se usa el que esté vinculado por QR.">
                <input name="whatsapp" className="input" inputMode="tel" defaultValue={c.whatsapp} placeholder="300 123 4567" />
              </Field>
            </ConfigForm>
          ) : (
            <p className="text-muted">La administradora elige aquí qué se muestra. Tú puedes abrir la pantalla en el televisor.</p>
          )}
        </section>
        <aside className="card space-y-3 p-6 text-sm">
          <h2 className="section-title">Cómo ponerla en el televisor</h2>
          <ol className="list-decimal space-y-2 pl-5">
            <li>Abre el software en el navegador del televisor, o en un computador conectado a él.</li>
            <li>Entra con el usuario de recepción y abre esta pantalla.</li>
            <li>Pulsa «Pantalla completa con sonido» y déjala abierta.</li>
          </ol>
          <p className="text-muted">Sólo se ve el primer nombre y una inicial. Nunca el servicio ni el motivo.</p>
        </aside>
      </div>
    </div>
  );
}
