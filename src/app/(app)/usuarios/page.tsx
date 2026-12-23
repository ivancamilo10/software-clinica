import type { Metadata } from "next";
import { Building2, KeyRound } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { listProfesionales, listSedes, listUsuarios } from "@/lib/queries";
import { actualizarSedesUsuario, alternarUsuario, crearUsuario, restablecerPassword } from "@/lib/usuarios-actions";
import { SedesCheckboxes } from "@/components/sedes-checkboxes";
import { Avatar, Field, PageHeader } from "@/components/ui";
import { Desplegable } from "@/components/ui/desplegable";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { nombreRol, ROL_LABEL, ROLES, veTodasLasSedes } from "@/lib/permisos";
import { PASSWORD_MIN } from "@/lib/password";
import { fmtFechaHora } from "@/lib/fechas";
import { Editar, Eliminar } from "@/components/ui/crud";
import { editarUsuario, eliminarUsuario } from "@/lib/crud-actions";

export const metadata: Metadata = { title: "Usuarios" };

const ROL_CLS = {
  admin: "bg-ink text-white",
  medico: "bg-brand-50 text-brand",
  recepcion: "bg-amber-50 text-amber-700",
  contador: "bg-emerald-50 text-emerald-700",
  auditor: "bg-well text-ink",
} as const;

export default async function UsuariosPage() {
  const yo = await requerir("usuarios");
  const [lista, pros, sedes] = await Promise.all([listUsuarios(), listProfesionales({ soloActivos: true }), listSedes()]);

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0">
        <PageHeader title="Usuarios" subtitle="Quién puede entrar al sistema y qué puede hacer según su rol." />

        <div className="card p-2">
          {lista.map((u) => (
            <div key={u.id} className={`flex flex-wrap items-center gap-4 rounded-xl px-3 py-3 ${u.activo ? "" : "opacity-55"}`}>
              <Avatar name={u.nombre} size="sm" />
              <div className="min-w-48 flex-1">
                <p className="text-sm font-semibold">
                  {u.nombre} {u.id === yo.id && <span className="text-xs font-normal text-muted">(tú)</span>}
                </p>
                <p className="text-xs text-muted">
                  @{u.usuario}
                  {u.email && ` · ${u.email}`}
                  {u.profesional && ` · ficha: ${u.profesional}`}
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-brand">
                  <Building2 size={11} /> {veTodasLasSedes(u.rol) ? "Todas las sedes" : (u.sedesNombres ?? "Sin sede")}
                </p>
              </div>
              <span className={`pill ${ROL_CLS[u.rol]}`}>{nombreRol(u)}</span>
              <span className="w-40 text-xs text-muted">{u.ultimoAcceso ? `Último ingreso ${fmtFechaHora(u.ultimoAcceso)}` : "Nunca ingresó"}</span>

              {!veTodasLasSedes(u.rol) && (
                <details className="relative">
                  <summary className="grid size-8 cursor-pointer list-none place-items-center rounded-lg hover:bg-well [&::-webkit-details-marker]:hidden" title="Sedes">
                    <Building2 size={15} />
                  </summary>
                  <div className="absolute right-0 z-20 mt-2 w-72 rounded-xl bg-card p-4 shadow-[var(--shadow-float)]">
                    <ActionForm action={actualizarSedesUsuario} className="space-y-3">
                      <input type="hidden" name="id" value={u.id} />
                      <p className="label">Sedes donde trabaja</p>
                      <SedesCheckboxes sedes={sedes} marcadas={u.sedeIds} />
                      <SubmitButton>Guardar sedes</SubmitButton>
                    </ActionForm>
                  </div>
                </details>
              )}

              <details className="relative">
                <summary className="grid size-8 cursor-pointer list-none place-items-center rounded-lg hover:bg-well [&::-webkit-details-marker]:hidden" title="Restablecer contraseña">
                  <KeyRound size={15} />
                </summary>
                <div className="absolute right-0 z-20 mt-2 w-72 rounded-xl bg-card p-4 shadow-[var(--shadow-float)]">
                  <ActionForm action={restablecerPassword} className="space-y-3">
                    <input type="hidden" name="id" value={u.id} />
                    <Field label="Nueva contraseña" hint="Se cerrarán sus sesiones abiertas.">
                      <input name="password" type="password" minLength={PASSWORD_MIN} autoComplete="new-password" className="input" required />
                    </Field>
                    <SubmitButton>Restablecer</SubmitButton>
                  </ActionForm>
                </div>
              </details>

              <Editar titulo={`Editar · ${u.nombre}`}>
                <ActionForm action={editarUsuario} className="space-y-3">
                  <input type="hidden" name="id" value={u.id} />
                  <Field label="Nombre">
                    <input name="nombre" className="input" defaultValue={u.nombre} required />
                  </Field>
                  <Field label="Correo">
                    <input name="email" type="email" className="input" defaultValue={u.email ?? ""} />
                  </Field>
                  <Field label="Rol" hint={u.id === yo.id ? "No puedes cambiar tu propio rol." : undefined}>
                    <select name="rol" className="input" defaultValue={u.rol}>
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROL_LABEL[r]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Ficha de profesional" hint="Obligatoria para el profesional clínico. En un administrador, le permite además atender y firmar.">
                    <select name="profesionalId" className="input" defaultValue={u.profesionalId ?? ""}>
                      <option value="">— Ninguna —</option>
                      {pros.map(({ p }) => (
                        <option key={p.id} value={p.id}>
                          {p.nombre}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <SubmitButton>Guardar cambios</SubmitButton>
                </ActionForm>
              </Editar>

              {u.id !== yo.id && <Eliminar action={eliminarUsuario} id={u.id} nombre={`el usuario @${u.usuario}`} />}

              {u.id !== yo.id && (
                <form action={alternarUsuario}>
                  <input type="hidden" name="id" value={u.id} />
                  <button className="h-8 rounded-lg px-3 text-xs font-semibold text-muted hover:bg-well hover:text-ink">
                    {u.activo ? "Desactivar" : "Activar"}
                  </button>
                </form>
              )}
            </div>
          ))}
        </div>

        <div className="card mt-6 overflow-x-auto p-5">
          <h2 className="section-title mb-4">Qué puede hacer cada rol</h2>
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="py-2 font-medium">Módulo</th>
                {ROLES.map((r) => (
                  <th key={r} className="py-2 font-medium">
                    {ROL_LABEL[r]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                ["Sedes", "Todas", "Las asignadas", "Las asignadas", "Las asignadas", "Todas"],
                ["Agenda", "✔", "✔ (su agenda)", "✔", "—", "Ver"],
                ["Dar y mover citas", "✔", "—", "✔", "—", "—"],
                ["Datos del paciente", "✔", "✔", "✔", "—", "Ver"],
                ["Historia clínica (leer)", "Por emergencia; con ficha, sus pacientes", "✔ sus pacientes", "—", "—", "Por emergencia"],
                ["Escribir y firmar consultas", "✔ si tiene ficha con registro", "✔ con su registro", "—", "—", "—"],
                ["Consentimientos", "✔", "✔", "✔", "—", "Ver"],
                ["Chat de WhatsApp", "✔", "—", "✔", "—", "—"],
                ["Caja", "✔", "—", "✔", "✔", "—"],
                ["Factura electrónica", "✔", "—", "✔", "✔", "Ver"],
                ["Calidad, consumo y auditoría", "✔", "—", "—", "Consumo", "Ver"],
                ["Usuarios y configuración", "✔", "—", "—", "—", "—"],
              ].map(([m, ...v]) => (
                <tr key={m} className="border-t border-line/60">
                  <td className="py-2 font-medium">{m}</td>
                  {v.map((x, i) => (
                    <td key={i} className={`py-2 ${x === "—" ? "text-faint" : ""}`}>
                      {x}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Desplegable titulo="Nuevo usuario">
        <ActionForm action={crearUsuario} className="card space-y-4 p-5">
          <Field label="Nombre *">
            <input name="nombre" className="input" required />
          </Field>
          <Field label="Usuario *" hint="Con este nombre ingresa al sistema. Ej. dperez">
            <input name="usuario" autoComplete="off" pattern="[A-Za-z0-9._\-]{3,40}" className="input lowercase" required />
          </Field>
          <Field label="Rol *">
            <select name="rol" className="input" defaultValue="recepcion">
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROL_LABEL[r]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Sedes *" hint="No aplica al administrador ni al auditor: ven todas.">
            <SedesCheckboxes sedes={sedes} marcadas={sedes.length === 1 ? [sedes[0].id] : []} />
          </Field>
          <Field label="Ficha de profesional" hint="Obligatoria para el profesional clínico. En un administrador, le permite además atender y firmar.">
            <select name="profesionalId" className="input" defaultValue="">
              <option value="">— Ninguna —</option>
              {pros.map(({ p }) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Contraseña inicial *" hint={`Mínimo ${PASSWORD_MIN} caracteres. El usuario la cambia en "Editar perfil".`}>
            <input name="password" type="password" minLength={PASSWORD_MIN} autoComplete="new-password" className="input" required />
          </Field>
          <SubmitButton>Crear usuario</SubmitButton>
        </ActionForm>
      </Desplegable>
    </div>
  );
}
