import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getSesion } from "@/lib/auth";
import { iniciarSesion } from "@/lib/auth-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field } from "@/components/ui";
import { CalendarCheck, Camera, ClipboardText } from "@phosphor-icons/react/dist/ssr";
import { CampoClave } from "@/components/campo-clave";

export const metadata: Metadata = { title: "Ingresar" };

async function Formulario({
  searchParams,
}: {
  searchParams: PageProps<"/login">["searchParams"];
}) {
  if (await getSesion()) redirect("/");
  const sp = await searchParams;
  const siguiente = typeof sp.siguiente === "string" ? sp.siguiente : "";
  return (
    <ActionForm action={iniciarSesion} className="space-y-5">
      <input type="hidden" name="siguiente" value={siguiente} />
      <Field label="Usuario">
        <input
          name="usuario"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          className="input"
          placeholder="Ej. recepcion"
          required
          autoFocus
        />
      </Field>
      <Field label="Contraseña">
        <CampoClave />
      </Field>
      <div className="pt-3 [&>button]:w-full">
        <SubmitButton>Ingresar</SubmitButton>
      </div>
    </ActionForm>
  );
}

const puntos = [
  { icon: CalendarCheck, titulo: "Agenda y recordatorios", texto: "Turnos por profesional y avisos a tus pacientes." },
  { icon: ClipboardText, titulo: "Historia clínica y consentimientos", texto: "Todo firmado y guardado, listo para imprimir." },
  { icon: Camera, titulo: "Fotos antes y después", texto: "Con el consentimiento del paciente, desde el celular." },
] as const;

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {/* Marca: fondo claro azulado, propio de un entorno clínico */}
      <section className="relative flex flex-col justify-between gap-10 overflow-hidden bg-gradient-to-br from-[#f2f9fb] to-[#d8ecf2] px-8 py-10 sm:px-14 lg:py-14">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-[420px] rounded-full bg-[radial-gradient(circle,rgb(15_139_141/0.18),transparent_65%)]" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-16 size-[360px] rounded-full bg-[radial-gradient(circle,rgb(11_58_91/0.10),transparent_65%)]" />
        <Image src="/logo.png" alt="Dra. Angélica Gnecco · Centro de medicina estética, dermatología y láser" width={600} height={459} priority className="relative h-auto w-48 sm:w-60 lg:w-72" />

        <div className="relative hidden space-y-8 lg:block">
          <h2 className="max-w-md text-4xl font-light leading-tight tracking-tight text-[#0b3a5b]">Cuidamos cada detalle de la atención de tus pacientes.</h2>
          <ul className="space-y-5">
            {puntos.map(({ icon: Icono, titulo, texto }) => (
              <li key={titulo} className="flex items-start gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-[#0f7c8a] shadow-[0_2px_8px_-2px_rgb(11_58_91/0.18)]">
                  <Icono size={22} weight="duotone" />
                </span>
                <span>
                  <span className="block font-semibold text-[#0b3a5b]">{titulo}</span>
                  <span className="block text-sm text-[#4a6a7d]">{texto}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Formulario */}
      <section className="flex flex-col px-6 py-12 sm:px-14 lg:py-14">
        <div className="mx-auto my-auto w-full max-w-sm">
          <h1 className="text-[32px] font-bold tracking-tight">Iniciar sesión</h1>
          <p className="mb-8 mt-1 text-[15px] text-muted">Ingresa con el usuario que te dio el administrador.</p>
          <Suspense fallback={<div className="h-60 animate-pulse rounded-2xl bg-well" />}>
            <Formulario searchParams={searchParams} />
          </Suspense>
          <p className="mt-6 text-center text-sm text-muted">
            ¿Olvidaste tu contraseña? <span className="font-semibold text-[#0f7c8a]">Pídele al administrador que la restablezca.</span>
          </p>
        </div>
        <p className="mt-10 flex items-center justify-center gap-2 text-xs text-faint">
          <ShieldCheck size={14} /> Acceso restringido a personal autorizado.
        </p>
      </section>
    </div>
  );
}