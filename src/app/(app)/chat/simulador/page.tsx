import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft } from "@/components/iconos";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requerir } from "@/lib/auth";
import { modo } from "@/lib/modos";
import { getConversacion } from "@/lib/whatsapp";
import { normalizarCelular } from "@/lib/telefono";
import { Aviso, Field, PageHeader } from "@/components/ui";
import { MensajesChat } from "@/components/mensajes-chat";
import { SimuladorChat } from "@/components/simulador-chat";

export const metadata: Metadata = { title: "Simulador de WhatsApp" };

export default async function SimuladorPage({ searchParams }: PageProps<"/chat/simulador">) {
  await requerir("chat");
  const sp = await searchParams;
  const telefono = normalizarCelular(typeof sp.telefono === "string" ? sp.telefono : "") ?? "573005550100";
  const [c] = await db.select({ id: schema.waConversaciones.id }).from(schema.waConversaciones).where(eq(schema.waConversaciones.telefono, telefono));
  const conv = c ? await getConversacion(c.id) : null;
  const estado = conv?.c;

  return (
    <div>
      <Link href="/chat" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
        <ArrowLeft size={15} /> Chat
      </Link>
      <PageHeader title="Simulador de WhatsApp" subtitle="Escribe como si fueras el paciente. Todo lo demás es real: la agenda, las citas y el paso a una asesora." />
      {modo("whatsapp") === "real" && <Aviso tono="aviso" className="mb-5">WhatsApp está conectado de verdad, así que el simulador está apagado para no escribirle a nadie por error.</Aviso>}
      <div className="grid gap-8 lg:grid-cols-[420px_minmax(0,1fr)]">
        <section className="overflow-hidden rounded-[28px] border-[6px] border-ink bg-card" aria-label="Teléfono del paciente">
          <header className="bg-brand px-5 py-4 text-white">
            <p className="font-semibold">Consulta Dra. Angélica Gnecco</p>
            <p className="text-[13px] text-white/80">+{telefono}</p>
          </header>
          <div className="flex h-[440px] flex-col-reverse overflow-y-auto p-4">
            {conv ? <MensajesChat mensajes={conv.mensajes} nombre="Paciente" comoPaciente /> : <p className="m-auto max-w-56 text-center text-sm text-muted">Escribe «hola» para empezar, o toca uno de los ejemplos.</p>}
          </div>
          <SimuladorChat telefono={telefono} />
        </section>

        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="section-title mb-2">Qué está pasando</h2>
            <dl className="grid grid-cols-[130px_1fr] gap-y-2 text-sm">
              <dt className="text-muted">Quién contesta</dt>
              <dd className="font-medium">{!estado ? "Nadie todavía" : estado.modo === "bot" ? "El asistente" : estado.modo === "espera" ? "Espera a una asesora" : "Una asesora"}</dd>
              <dt className="text-muted">Paciente</dt>
              <dd className="font-medium">{conv?.paciente ?? "No registrado: el asistente le pedirá los datos"}</dd>
              <dt className="text-muted">Entendió</dt>
              <dd className="font-medium">{conv?.mensajes.findLast((m) => m.m.intencion)?.m.intencion?.replace("_", " ") ?? "—"}</dd>
            </dl>
            {estado?.resumenEscalamiento && estado.modo !== "bot" && (
              <div className="mt-4 rounded-lg bg-oro-50 p-3 text-sm">
                <p className="font-semibold">Esto recibe la asesora:</p>
                <p className="mt-1 whitespace-pre-line">{estado.resumenEscalamiento}</p>
              </div>
            )}
            {conv && (
              <Link href={`/chat/${conv.c.id}`} className="btn-ghost mt-4">
                Ver en la bandeja
              </Link>
            )}
          </section>
          <section className="card p-5">
            <h2 className="section-title mb-2">Cambiar de paciente</h2>
            <p className="mb-3 text-sm text-muted">Usa el celular de un paciente registrado para que el asistente lo reconozca, o uno nuevo para ver el registro completo.</p>
            <form className="flex items-end gap-2">
              <Field label="Celular">
                <input name="telefono" className="input" inputMode="tel" placeholder="300 555 0100" required />
              </Field>
              <button className="btn-ghost">Usar</button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
