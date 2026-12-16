import type { Paciente } from "@/db/schema";
import { guardarPaciente } from "@/lib/actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field } from "@/components/ui";
import { planesParaSelect } from "@/lib/tarifas";

export async function PacienteForm({ p }: { p?: Paciente }) {
  const planes = await planesParaSelect();
  const porAseguradora = Object.groupBy(planes, (pl) => pl.aseguradora);
  return (
    <ActionForm action={guardarPaciente} className="space-y-6">
      {p && <input type="hidden" name="id" value={p.id} />}

      <fieldset className="card space-y-4 p-6">
        <legend className="section-title mb-2">Identificación</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombres *">
            <input name="nombres" className="input" defaultValue={p?.nombres} required />
          </Field>
          <Field label="Apellidos *">
            <input name="apellidos" className="input" defaultValue={p?.apellidos} required />
          </Field>
          <div className="grid grid-cols-[110px_1fr] gap-3">
            <Field label="Tipo">
              <select name="tipoDocumento" className="input" defaultValue={p?.tipoDocumento ?? "CC"}>
                <option value="CC">CC</option>
                <option value="TI">TI</option>
                <option value="CE">CE</option>
                <option value="PA">Pasaporte</option>
                <option value="RC">RC</option>
              </select>
            </Field>
            <Field label="Número de documento *">
              <input name="documento" className="input" defaultValue={p?.documento} required />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Fecha de nacimiento">
              <input type="date" name="fechaNacimiento" className="input" defaultValue={p?.fechaNacimiento ?? ""} />
            </Field>
            <Field label="Sexo">
              <select name="sexo" className="input" defaultValue={p?.sexo ?? ""}>
                <option value="">—</option>
                <option value="F">Femenino</option>
                <option value="M">Masculino</option>
                <option value="O">Otro</option>
              </select>
            </Field>
          </div>
        </div>
      </fieldset>

      <fieldset className="card space-y-4 p-6">
        <legend className="section-title mb-2">Contacto y cobertura</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Teléfono">
            <input name="telefono" type="tel" className="input" defaultValue={p?.telefono ?? ""} />
          </Field>
          <Field label="Correo">
            <input name="email" type="email" className="input" defaultValue={p?.email ?? ""} />
          </Field>
          <Field label="Dirección">
            <input name="direccion" className="input" defaultValue={p?.direccion ?? ""} />
          </Field>
          <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-3">
            <Field label="EPS / plan" hint="Define cuánto paga el paciente en caja.">
              <select name="planId" className="input" defaultValue={p?.planId ?? ""}>
                <option value="">Particular</option>
                {Object.entries(porAseguradora).map(([aseguradora, pls]) => (
                  <optgroup key={aseguradora} label={aseguradora}>
                    {pls!.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {aseguradora} · {pl.nombre}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </Field>
            <Field label="N.º afiliado">
              <input name="numeroAfiliado" className="input" defaultValue={p?.numeroAfiliado ?? ""} />
            </Field>
          </div>
        </div>
        <div className="grid gap-4 rounded-xl bg-well p-4 sm:grid-cols-[220px_1fr] sm:items-end">
          <Field label="Recordatorios de citas">
            <select name="canalRecordatorio" className="input" defaultValue={p?.canalRecordatorio ?? ""}>
              <option value="">No enviar</option>
              <option value="whatsapp">WhatsApp (al teléfono)</option>
              <option value="email">Correo</option>
            </select>
          </Field>
          <label className="flex items-start gap-2 pb-2 text-[13px] text-muted">
            <input type="checkbox" name="autoriza" className="mt-0.5" />
            El paciente autoriza recibir mensajes de sus citas por ese medio (Ley 1581 de 2012). Queda registrado con fecha.
          </label>
        </div>
      </fieldset>

      <fieldset className="card space-y-4 p-6">
        <legend className="section-title mb-2">Datos clínicos básicos</legend>
        <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
          <Field label="Grupo sanguíneo">
            <select name="grupoSanguineo" className="input" defaultValue={p?.grupoSanguineo ?? ""}>
              <option value="">—</option>
              {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </Field>
          <Field label="Alergias" hint="Se muestran en rojo en la ficha del paciente.">
            <input name="alergias" className="input" defaultValue={p?.alergias ?? ""} placeholder="Ej. penicilina" />
          </Field>
        </div>
        <Field label="Antecedentes personales y familiares">
          <textarea name="antecedentes" className="input" defaultValue={p?.antecedentes ?? ""} />
        </Field>
      </fieldset>

      <div className="flex justify-end">
        <SubmitButton>{p ? "Guardar cambios" : "Registrar paciente"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
