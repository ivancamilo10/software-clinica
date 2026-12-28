import type { Paciente } from "@/db/schema";
import { guardarPaciente } from "@/lib/actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field } from "@/components/ui";
import { planesParaSelect } from "@/lib/tarifas";
import { SelectorFototipo } from "@/components/fototipo";
import { DISCAPACIDADES, ESTADOS_CIVILES, ETNIAS, IDENTIDADES_GENERO, REGIMENES, TIPOS_DOCUMENTO, ZONAS_RESIDENCIA } from "@/lib/hc-legal";
import { separarApellidos } from "@/lib/hc-plantilla";

const Opciones = ({ lista }: { lista: readonly { v: string; l: string }[] }) =>
  lista.map((x) => (
    <option key={x.v} value={x.v}>
      {x.l}
    </option>
  ));

export async function PacienteForm({ p }: { p?: Paciente }) {
  const planes = await planesParaSelect();
  const porAseguradora = Object.groupBy(planes, (pl) => pl.aseguradora);
  const [primerApellido, segundoApellido] = separarApellidos(p?.apellidos ?? "");
  return (
    <ActionForm action={guardarPaciente} className="space-y-6">
      {p && <input type="hidden" name="id" value={p.id} />}

      <fieldset className="card space-y-4 p-6">
        <legend className="section-title mb-2">Identificación</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Nombres *">
            <input name="nombres" className="input" defaultValue={p?.nombres} required />
          </Field>
          <Field label="Primer apellido *">
            <input name="primerApellido" className="input" defaultValue={primerApellido} required />
          </Field>
          <Field label="Segundo apellido">
            <input name="segundoApellido" className="input" defaultValue={segundoApellido} />
          </Field>
          <div className="grid grid-cols-[110px_1fr] gap-3">
            <Field label="Tipo de documento">
              <select name="tipoDocumento" className="input" defaultValue={p?.tipoDocumento ?? "CC"}>
                {TIPOS_DOCUMENTO.map((t) => (
                  <option key={t.v} value={t.v} title={t.l}>
                    {t.v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Número de documento *">
              <input name="documento" className="input" defaultValue={p?.documento} required />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Fecha nacimiento">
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
          <Field label="Residen en Colombia">
            <select name="resideColombia" className="input" defaultValue={p?.resideColombia == null ? "" : p.resideColombia ? "si" : "no"}>
              <option value="">Sin especificar</option>
              <option value="si">Sí reside</option>
              <option value="no">No reside</option>
            </select>
          </Field>
          <Field label="Número de hijos">
            <input type="number" name="numeroHijos" min={0} max={99} inputMode="numeric" className="input" defaultValue={p?.numeroHijos ?? ""} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="card space-y-4 p-6">
        <legend className="section-title mb-2">Contacto y cobertura</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Teléfono">
              <input name="telefono" type="tel" className="input" defaultValue={p?.telefono ?? ""} />
            </Field>
            <Field label="WhatsApp" hint="Sólo si es otro número.">
              <input name="telefonoWhatsapp" type="tel" className="input" defaultValue={p?.telefonoWhatsapp ?? ""} />
            </Field>
          </div>
          <Field label="Correo">
            <input name="email" type="email" className="input" defaultValue={p?.email ?? ""} />
          </Field>
          <Field label="Dirección completa">
            <input name="direccion" className="input" defaultValue={p?.direccion ?? ""} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ciudad de residencia">
              <input name="municipio" className="input" defaultValue={p?.municipio ?? (p ? "" : "Barranquilla")} />
            </Field>
            <Field label="Código DANE" hint="Lo pide la factura.">
              <input name="municipioCodigo" inputMode="numeric" className="input" defaultValue={p?.municipioCodigo ?? (p ? "" : "08001")} pattern="\d{5}" title="5 dígitos" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ocupación">
              <input name="ocupacion" className="input" defaultValue={p?.ocupacion ?? ""} />
            </Field>
            <Field label="Estado civil">
              <select name="estadoCivil" className="input" defaultValue={p?.estadoCivil ?? ""}>
                <option value="">—</option>
                <Opciones lista={ESTADOS_CIVILES} />
              </select>
            </Field>
          </div>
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
          <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-3">
            <Field label="Tipo de vinculación" hint="Lo exige la historia clínica.">
              <select name="regimen" className="input" defaultValue={p?.regimen ?? (p ? "" : "particular")}>
                <option value="">—</option>
                <Opciones lista={REGIMENES} />
              </select>
            </Field>
            <Field label="Zona de residencia">
              <select name="zona" className="input" defaultValue={p?.zona ?? (p ? "" : "urbana")}>
                <option value="">—</option>
                <Opciones lista={ZONAS_RESIDENCIA} />
              </select>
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
        <legend className="section-title mb-2">Responsable o contacto de emergencia</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Nombre">
            <input name="emergenciaNombre" className="input" defaultValue={p?.emergenciaNombre ?? ""} />
          </Field>
          <Field label="Parentesco">
            <input name="emergenciaParentesco" className="input" defaultValue={p?.emergenciaParentesco ?? ""} placeholder="Ej. madre" />
          </Field>
          <Field label="Teléfono de emergencia">
            <input name="emergenciaTelefono" type="tel" className="input" defaultValue={p?.emergenciaTelefono ?? ""} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="card space-y-4 p-6">
        <legend className="section-title mb-2">Datos clínicos básicos</legend>
        <SelectorFototipo valor={p?.fototipo ?? null} />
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

      <details className="card p-6">
        <summary className="cursor-pointer font-semibold">
          Datos que la persona puede informar si quiere <span className="font-normal text-muted">(género, etnia, discapacidad)</span>
        </summary>
        <p className="mt-2 text-sm text-muted">Son datos sensibles: explícale que responder es voluntario. Sirven para la interoperabilidad de la historia clínica.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Field label="Identidad de género">
            <select name="identidadGenero" className="input" defaultValue={p?.identidadGenero ?? ""}>
              <option value="">Sin preguntar</option>
              <Opciones lista={IDENTIDADES_GENERO} />
            </select>
          </Field>
          <Field label="Pertenencia étnica">
            <select name="etnia" className="input" defaultValue={p?.etnia ?? ""}>
              <option value="">Sin preguntar</option>
              <Opciones lista={ETNIAS} />
            </select>
          </Field>
          <Field label="Discapacidad">
            <select name="discapacidad" className="input" defaultValue={p?.discapacidad ?? ""}>
              <option value="">Sin preguntar</option>
              <Opciones lista={DISCAPACIDADES} />
            </select>
          </Field>
        </div>
      </details>

      <div className="flex justify-end">
        <SubmitButton>{p ? "Guardar cambios" : "Registrar paciente"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
