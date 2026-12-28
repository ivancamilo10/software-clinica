import type { Metadata } from "next";
import Image from "next/image";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSesion } from "@/lib/auth";
import { iniciarSesion } from "@/lib/auth-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field } from "@/components/ui";
import { UserRound } from "@/components/iconos";
import fondo from "./fondo.jpg";
import laos from "./laos.webp";
import { CampoClave } from "@/components/campo-clave";

export const metadata: Metadata = { title: "Ingresar" };

const inter = Inter({ subsets: ["latin"], display: "swap" });

async function Formulario({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  if (await getSesion()) redirect("/");
  const sp = await searchParams;
  const siguiente = typeof sp.siguiente === "string" ? sp.siguiente : "";
  return (
    <ActionForm action={iniciarSesion} className="space-y-5">
      <input type="hidden" name="siguiente" value={siguiente} />
      <Field label="Usuario">
        <span className="relative block">
          <UserRound size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input name="usuario" autoComplete="username" autoCapitalize="none" spellCheck={false} className="input h-12 pl-12" placeholder="Ej. recepcion" required autoFocus />
        </span>
      </Field>
      <Field label="Contraseña">
        <CampoClave conIcono />
      </Field>
      <div className="pt-3 [&>button]:h-12 [&>button]:w-full">
        <SubmitButton>Ingresar</SubmitButton>
      </div>
    </ActionForm>
  );
}

/** Foto de la clínica a pantalla completa, con la frase abajo a la izquierda y la tarjeta para entrar a la derecha. */
export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col lg:flex-row">
      <Image src={fondo} alt="" fill priority sizes="max(100vw, 178vh)" quality={90} placeholder="blur" className="-z-20 object-cover object-[16%_center] lg:object-left" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-white/60 to-transparent to-40% lg:bg-gradient-to-t lg:from-white/95 lg:from-12% lg:to-32%" />

      <section className="flex-1 px-6 pb-2 pt-8 sm:px-12 lg:flex lg:flex-col lg:justify-between lg:py-10 lg:pl-12 lg:pr-6">
        <Image src="/logo.png" alt="Dra. Angélica Gnecco, centro de medicina estética, dermatología y láser" width={600} height={459} priority className="h-auto w-36 self-start rounded-2xl bg-white/85 px-4 py-3 shadow-[0_10px_30px_-18px_rgb(15_23_42/0.4)] lg:w-44" />
        <div className="hidden lg:block">
          <h2 className={`${inter.className} text-[clamp(2.25rem,3.4vw,3.75rem)] font-bold leading-[1.05] text-oro`}>Tu piel, en buenas manos</h2>
          <p className="mt-3 text-lg">Agenda, historias, fotos y WhatsApp de la consulta, en un solo lugar.</p>
        </div>
      </section>

      <section className="flex flex-1 items-center justify-center p-4 pb-8 sm:p-8 lg:max-w-[600px] lg:justify-end lg:p-8">
        <div className="flex w-full max-w-[500px] flex-col justify-center rounded-3xl bg-card/95 px-6 py-9 shadow-[0_24px_60px_-20px_rgb(15_23_42/0.45)] backdrop-blur-sm sm:px-12 sm:py-12 lg:min-h-[calc(100dvh-4rem)]">
          <h1 className="text-center text-[30px] font-semibold leading-tight">Entra a tu consulta</h1>
          <p className="mb-9 mt-2 text-center text-muted">Usa el usuario que te dio la administración.</p>
          <Suspense fallback={<div className="esqueleto h-64" />}>
            <Formulario searchParams={searchParams} />
          </Suspense>
          <p className="mt-7 text-center text-sm text-muted">¿Olvidaste tu contraseña? Pídele una nueva a la administración.</p>
          <p className="mt-8 border-t border-line pt-5 text-center text-[13px] text-muted">Sólo personal autorizado. Cada ingreso queda registrado.</p>
          <p className="mt-6 flex items-center justify-center gap-3 text-left text-[13px] leading-tight text-muted">
            <Image src={laos} alt="" width={48} height={48} className="rounded-xl" />
            <span>
              Software realizado por
              <b className="block text-[15px] font-semibold text-ink">LAOS Consultores S.A.S.</b>
            </span>
          </p>
        </div>
      </section>
    </div>
  );
}
