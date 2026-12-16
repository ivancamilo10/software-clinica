import type { Metadata } from "next";
import { getUsuarioActual } from "@/lib/auth";
import { actualizarPerfil, cambiarMiPassword } from "@/lib/usuarios-actions";
import { Field, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { ROL_LABEL } from "@/lib/permisos";
import { PASSWORD_MIN } from "@/lib/password";

export const metadata: Metadata = { title: "Editar perfil" };

const MENSAJES: Record<string, string> = { perfil: "Perfil actualizado.", password: "Contraseña actualizada." };

export default async function CuentaPage({ searchParams }: PageProps<"/cuenta">) {
  const u = await getUsuarioActual();
  const { ok } = await searchParams;
  const mensaje = typeof ok === "string" ? MENSAJES[ok] : undefined;

  return (
    <div className="max-w-xl space-y-6">
      <PageHeader title="Editar perfil" subtitle={`${u.nombre} · ${ROL_LABEL[u.rol]}`} />
      {mensaje && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">{mensaje}</p>}

      <ActionForm action={actualizarPerfil} className="card space-y-4 p-6">
        <h2 className="section-title">Datos de la cuenta</h2>
        <Field label="Usuario" hint="Solo el administrador puede cambiarlo.">
          <input className="input" value={u.usuario} readOnly />
        </Field>
        <Field label="Correo" hint="Se usará para avisos y para recuperar el acceso.">
          <input name="email" type="email" autoComplete="email" className="input" defaultValue={u.email ?? ""} placeholder="tu@correo.com" />
        </Field>
        <SubmitButton>Guardar perfil</SubmitButton>
      </ActionForm>

      <ActionForm action={cambiarMiPassword} className="card space-y-4 p-6">
        <h2 className="section-title">Cambiar contraseña</h2>
        <Field label="Contraseña actual">
          <input name="actual" type="password" autoComplete="current-password" className="input" required />
        </Field>
        <Field label="Nueva contraseña" hint={`Mínimo ${PASSWORD_MIN} caracteres. Usa una frase fácil de recordar.`}>
          <input name="nueva" type="password" minLength={PASSWORD_MIN} autoComplete="new-password" className="input" required />
        </Field>
        <Field label="Repite la nueva contraseña">
          <input name="confirmar" type="password" minLength={PASSWORD_MIN} autoComplete="new-password" className="input" required />
        </Field>
        <SubmitButton>Guardar contraseña</SubmitButton>
      </ActionForm>
    </div>
  );
}
