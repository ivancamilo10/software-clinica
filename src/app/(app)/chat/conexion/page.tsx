import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { conectarWhatsapp, desconectarWhatsapp, probarWhatsapp } from "@/lib/chat-actions";
import { modo, proveedorWhatsapp, variablesFaltantes } from "@/lib/modos";
import { estadoPuente } from "@/lib/puente";
import { numeroVisible } from "@/lib/telefono";
import { Refrescar } from "@/components/refrescar";
import { Aviso, Field, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";

export const metadata: Metadata = { title: "Conexión de WhatsApp" };

const Conectar = ({ boton }: { boton: string }) => (
  <ActionForm action={conectarWhatsapp}>
    <SubmitButton>{boton}</SubmitButton>
  </ActionForm>
);

async function PorQr() {
  const s = await estadoPuente({ conQr: true });
  switch (s.estado) {
    case "conectado":
      return (
        <div className="space-y-5">
          <section className="card p-6">
            <h2 className="section-title">WhatsApp está conectado</h2>
            <p className="mt-1 text-lg">
              {numeroVisible(s.numero)}
              {s.nombre && `, ${s.nombre}`}
            </p>
            <p className="mt-1 text-sm text-muted">El asistente contesta los mensajes que lleguen a este número y las citas entran a la agenda.</p>
          </section>
          {s.restringido && <Aviso tono="error">WhatsApp restringió este número: por ahora no deja escribirles a personas nuevas. Sigue contestando a quien escriba y no envíes mensajes masivos.</Aviso>}
          <section className="card p-6">
            <h2 className="section-title mb-3">Probar con tu celular</h2>
            <ActionForm action={probarWhatsapp} exito="Enviado. Contéstalo con «hola» para probar el asistente." className="space-y-3">
              <Field label="Celular">
                <input name="telefono" className="input" inputMode="tel" placeholder="300 123 4567" required />
              </Field>
              <SubmitButton>Enviar prueba</SubmitButton>
            </ActionForm>
          </section>
          <details className="card p-6">
            <summary className="cursor-pointer font-semibold">Desvincular este celular</summary>
            <p className="my-3 text-sm text-muted">El asistente deja de contestar y no salen recordatorios hasta que vincules otro número. El historial se conserva.</p>
            <ActionForm action={desconectarWhatsapp}>
              <button className="btn-ghost">Desvincular</button>
            </ActionForm>
          </details>
        </div>
      );
    case "escanear":
      return (
        <section className="card grid gap-6 p-6 sm:grid-cols-[280px_1fr]">
          <Refrescar segundos={12} />
          {s.qr ? (
            // eslint-disable-next-line @next/next/no-img-element -- es un código de un solo uso, no una imagen del sitio
            <img src={s.qr} alt="Código QR para vincular WhatsApp" width={280} height={280} className="w-full max-w-[280px] rounded-lg bg-white p-3" />
          ) : (
            <p className="text-muted">Generando el código…</p>
          )}
          <div>
            <h2 className="section-title mb-3">Escanéalo con el celular de las citas</h2>
            <ol className="list-decimal space-y-2 pl-5">
              <li>Abre WhatsApp en ese celular.</li>
              <li>Entra a Dispositivos vinculados y toca Vincular dispositivo.</li>
              <li>Apunta la cámara a este código.</li>
            </ol>
            <p className="mt-4 text-sm text-muted">El código cambia cada pocos segundos y esta página lo actualiza sola. No lo compartas: quien lo escanee conecta su propio WhatsApp.</p>
          </div>
        </section>
      );
    case "iniciando":
      return (
        <Aviso>
          <Refrescar segundos={4} />
          Conectando con WhatsApp. Tarda unos segundos.
        </Aviso>
      );
    case "llave":
      return (
        <div className="space-y-4">
          <Aviso tono="aviso">WhatsApp pide confirmar la vinculación con una llave de acceso, y desde aquí no se puede. En el celular abre WhatsApp → Ajustes → Cuenta → Llaves de acceso, quítala y vuelve a intentarlo.</Aviso>
          <Conectar boton="Mostrar código QR" />
        </div>
      );
    case "error":
      return (
        <div className="space-y-4">
          <Aviso tono="error">{s.motivo}</Aviso>
          <Link href="/chat/conexion" className="btn-ghost">
            Revisar otra vez
          </Link>
        </div>
      );
    default:
      return (
        <section className="card space-y-4 p-6">
          <h2 className="section-title">{s.estado === "fallo" ? "La conexión se cayó" : "Aún no hay un número conectado"}</h2>
          {s.estado === "fallo" && <p>El servidor no logró comunicarse con WhatsApp. Espera un minuto y pide un código nuevo; si se repite, revisa su salida a internet.</p>}
          <p>Ten a la mano el celular con el WhatsApp de las citas.</p>
          <Aviso tono="aviso">Usa un número sólo para citas, nunca el principal de la consulta. Esta conexión no es la oficial de WhatsApp y el número puede ser bloqueado, sobre todo si se envían mensajes masivos.</Aviso>
          <Conectar boton="Mostrar código QR" />
        </section>
      );
  }
}

export default async function ConexionPage() {
  await requerir("configuracion");
  const m = modo("whatsapp");
  const faltan = variablesFaltantes("whatsapp");
  return (
    <div className="max-w-3xl">
      <Link href="/chat" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
        <ArrowLeft size={15} /> Chat
      </Link>
      <PageHeader title="Conexión de WhatsApp" subtitle="El número por el que los pacientes piden sus citas." />
      {m === "sandbox" ? (
        <Aviso>
          WhatsApp está en modo de prueba: nada sale a un celular real. Practica en el{" "}
          <Link href="/chat/simulador" className="font-semibold text-brand underline">
            simulador
          </Link>
          .
        </Aviso>
      ) : proveedorWhatsapp() === "meta" ? (
        <Aviso>{m === "real" ? "WhatsApp está conectado por la API oficial de Meta. Aquí no hay nada que escanear." : "Hay credenciales de Meta incompletas o sin activar. Para conectar por código QR, define WHATSAPP_PUENTE_URL."}</Aviso>
      ) : m === "sin_configurar" ? (
        <section className="card space-y-3 p-6">
          <h2 className="section-title">Falta el servidor de WhatsApp</h2>
          <p>El código QR necesita un servidor encendido todo el día que mantenga la sesión, como WhatsApp Web.</p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              Crea un servidor con Ubuntu 24.04 y ejecuta en él:
              <code className="mt-2 block overflow-x-auto rounded-xl bg-slate-900 px-4 py-3 text-sm whitespace-nowrap text-white select-all">curl -fsSL {(process.env.APP_URL ?? "https://software-clinica-rho.vercel.app").replace(/\/+$/, "")}/puente/instalar.sh | sudo bash</code>
            </li>
            <li>Al terminar muestra las claves. Agrégalas en el alojamiento de esta aplicación. Falta: {faltan.join(" y ")}.</li>
            <li>Publica de nuevo y vuelve aquí para escanear el código.</li>
          </ol>
        </section>
      ) : (
        <PorQr />
      )}
    </div>
  );
}
