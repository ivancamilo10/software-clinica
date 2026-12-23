import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSesion } from "@/lib/auth";
import { iniciarSesion } from "@/lib/auth-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field } from "@/components/ui";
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

const MARCAS = Array.from({ length: 180 }, (_, i) => i);

/** La lente del dermatoscopio: es la misma escala con la que se lee el día al entrar. */
function Lente() {
  return (
    <svg viewBox="-500 -500 1000 1000" aria-hidden className="absolute left-1/2 top-1/2 w-[min(112%,calc(100dvh*1.05))] -translate-x-1/2 -translate-y-1/2">
      <circle r={470} fill="none" stroke="#5eead4" strokeOpacity={0.55} strokeWidth={2} />
      {MARCAS.map((i) => (
        <line key={i} x1={0} x2={0} y1={-462} y2={i % 15 === 0 ? -415 : i % 5 === 0 ? -436 : -450} stroke="#5eead4" strokeOpacity={i % 15 === 0 ? 0.95 : 0.5} strokeWidth={i % 15 === 0 ? 3.5 : 1.5} transform={`rotate(${i * 2})`} />
      ))}
      <circle r={392} fill="#0353e9" />
    </svg>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="grid min-h-dvh bg-card lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <section className="flex flex-col px-6 py-10 sm:px-14">
        <Image src="/logo.png" alt="Dra. Angélica Gnecco, centro de medicina estética, dermatología y láser" width={600} height={459} priority className="h-auto w-40" />
        <div className="my-auto w-full max-w-sm py-10">
          <h1 className="text-[34px] font-semibold leading-tight">Entra a tu consulta</h1>
          <p className="mb-8 mt-2 text-muted">Usa el usuario que te dio el administrador.</p>
          <Suspense fallback={<div className="esqueleto h-60" />}>
            <Formulario searchParams={searchParams} />
          </Suspense>
          <p className="mt-6 text-sm text-muted">¿Olvidaste tu contraseña? El administrador puede darte una nueva.</p>
        </div>
        <p className="text-[13px] text-faint">Sólo personal autorizado. Cada ingreso queda registrado.</p>
      </section>
      <section className="relative hidden overflow-hidden bg-brand text-white lg:block">
        <Lente />
        <div className="relative mx-auto flex h-full max-w-[26rem] flex-col justify-center py-14">
          <h2 className="max-w-[15ch] text-[40px] font-semibold leading-[1.1]">La piel cuenta una historia. Aquí queda bien escrita.</h2>
          <p className="mt-5 max-w-[42ch] text-lg text-white/85">Agenda, historia clínica, consentimientos, facturas y WhatsApp de la consulta, en un solo lugar.</p>
        </div>
      </section>
    </div>
  );
}
