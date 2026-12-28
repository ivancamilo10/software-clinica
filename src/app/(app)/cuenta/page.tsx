import type { Metadata } from "next";
import Image from "next/image";
import { getUsuarioActual } from "@/lib/auth";
import { actualizarFotoPerfil, actualizarPerfil, cambiarMiPassword } from "@/lib/usuarios-actions";
import { Aviso, Field, PageHeader } from "@/components/ui";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { FirmaProfesional } from "@/components/firma-profesional";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { nombreRol } from "@/lib/permisos";
import { PASSWORD_MIN } from "@/lib/password";

export const metadata: Metadata = { title: "Editar perfil" };

const MENSAJES: Record<string, string> = { perfil: "Perfil actualizado.", password: "Contraseña actualizada.", foto: "Foto de perfil actualizada." };

export default async function CuentaPage({ searchParams }: PageProps<"/cuenta">) {
  const u = await getUsuarioActual();
  const { ok } = await searchParams;
  const [pro] = u.profesionalId ? await db.select({ id: schema.profesionales.id, registro: schema.profesionales.registro, firma: schema.profesionales.firma }).from(schema.profesionales).where(eq(schema.profesionales.id, u.profesionalId)) : [];
  const mensaje = typeof ok === "string" ? MENSAJES[ok] : undefined;

  return (
    <div className="max-w-xl space-y-6">
      <PageHeader title="Editar perfil" subtitle={`${u.nombre} · ${nombreRol(u)}`} />
      {mensaje && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">{mensaje}</p>}

      <section className="card space-y-4 p-6">
        <div>
          <h2 className="section-title">Foto de perfil</h2>
          <p className="mt-1 text-sm text-muted">Elige una imagen JPG, PNG o WebP de máximo 700 KB.</p>
        </div>
        <div className="flex items-center gap-4">
          <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-brand text-xl font-bold text-white">
            {u.tieneFoto ? (
              <Image src="/api/cuenta/foto" alt="Foto de perfil actual" width={64} height={64} unoptimized className="size-full object-cover" />
            ) : (
              u.nombre.trim().slice(0, 1).toUpperCase()
            )}
          </span>
          <ActionForm action={actualizarFotoPerfil} className="flex flex-1 flex-col items-start gap-3">
            <Field label="Cambiar foto">
              <input name="fotoPerfil" type="file" accept="image/jpeg,image/png,image/webp" className="input" required />
            </Field>
            <SubmitButton>Guardar foto de perfil</SubmitButton>
          </ActionForm>
        </div>
      </section>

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

      {pro && (
        <section className="card space-y-3 p-6">
          <h2 className="section-title">Mi firma profesional</h2>
          <p className="text-sm text-muted">Se estampa en cada consulta y nota aclaratoria que firmas{pro.registro ? `, junto a tu registro ${pro.registro}` : ""}. Lo ya firmado conserva la firma anterior.</p>
          {!pro.registro && <Aviso tono="aviso">Tu ficha no tiene registro profesional: sin él no podrás firmar. Pídele al administrador que lo agregue.</Aviso>}
          <FirmaProfesional profesionalId={pro.id} actual={pro.firma} />
        </section>
      )}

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
