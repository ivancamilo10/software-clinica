import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getSesion } from "@/lib/auth";
import { iniciarSesion } from "@/lib/auth-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field } from "@/components/ui";
import { LoginVitrina } from "@/components/login-vitrina";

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
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          className="input"
          required
        />
      </Field>
      <div className="pt-3 [&>button]:w-full">
        <SubmitButton>Ingresar</SubmitButton>
      </div>
    </ActionForm>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="grid min-h-screen bg-gradient-to-br from-[#e4edff] to-[#c9dbff] lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)]">
      {/* Panel de marca */}
      <section className="relative flex flex-col gap-6 px-8 pb-4 pt-8 sm:px-12 lg:pb-12 lg:pt-12">
        <span className="flex size-16 items-center justify-center rounded-full bg-white text-2xl font-extrabold shadow-[var(--shadow-soft)]">
          C<span className="-mt-3 text-base text-brand">+</span>
        </span>
        <p className="max-w-sm text-2xl font-medium leading-snug tracking-tight text-ink/80">
          En <span className="font-bold text-brand">Clínica+</span> cuidamos
          cada detalle de la atención de tus pacientes.
        </p>
        <div className="hidden flex-1 items-center lg:flex">
          <LoginVitrina />
        </div>
      </section>

      {/* Panel del formulario: la curva del borde izquierdo forma la división */}
      <section className="relative z-10 flex flex-col rounded-t-[40px] bg-card px-6 py-10 shadow-[-16px_0_48px_-12px_rgb(11_99_246/0.3)] sm:px-14 lg:rounded-l-[64px] lg:rounded-tr-none lg:py-14">
        <div className="mx-auto my-auto w-full max-w-sm">
          <h1 className="text-[30px] font-bold tracking-tight">
            Iniciar sesión
          </h1>
          <p className="mb-8 mt-1 text-sm text-muted">
            Ingresa con el usuario que te asignó el administrador.
          </p>
          <Suspense
            fallback={
              <div className="h-60 animate-pulse rounded-2xl bg-well" />
            }
          >
            <Formulario searchParams={searchParams} />
          </Suspense>
          <p className="mt-6 text-center text-sm text-muted">
            ¿Olvidaste tu contraseña?{" "}
            <span className="font-semibold text-brand">
              Pídele al administrador que la restablezca.
            </span>
          </p>
        </div>
        <p className="mt-10 flex items-center justify-center gap-2 text-xs text-faint">
          <ShieldCheck size={14} /> Acceso restringido a personal autorizado.
        </p>
      </section>
    </div>
  );
}
