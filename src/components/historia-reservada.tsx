import Link from "next/link";
import { Lock } from "@/components/iconos";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { accesoEmergencia } from "@/lib/hc-actions";
import { puede, type Rol } from "@/lib/permisos";
import { HORAS_EMERGENCIA, TIPOS_EMERGENCIA } from "@/lib/hc";

/** Por qué no se ve lo clínico y cómo abrirlo, en lugar de esconderlo o mostrar un error. */
export function HistoriaReservada({ pacienteId, rol, seccion }: { pacienteId: number; rol: Rol; seccion?: "mapa-facial" | "dermatologia" | "aparatologia" | "nutricion" }) {
  return (
    <section className="card space-y-4 p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-50 text-amber-700">
          <Lock size={18} />
        </span>
        <div>
          <h2 className="font-semibold">Historia clínica reservada</h2>
          <p className="text-sm text-muted">
            No eres profesional tratante de este paciente. Se abre sola cuando tiene una cita con quien lo atiende: {puede(rol, "agendar") ? <Link href={`/agenda/nuevo?paciente=${pacienteId}`} className="font-semibold text-brand hover:underline">agéndale una</Link> : "pide que le agenden una"}, aunque sea para ahora. Si no puedes esperar, declara un acceso de emergencia: dura {HORAS_EMERGENCIA} horas y queda registrado con tu nombre y el motivo.
          </p>
        </div>
      </div>
      <ActionForm action={accesoEmergencia} className="grid gap-3 sm:grid-cols-[220px_1fr]">
        <input type="hidden" name="pacienteId" value={pacienteId} />
        {seccion && <input type="hidden" name="seccion" value={seccion} />}
        <select name="tipo" className="input" required defaultValue="">
          <option value="" disabled>
            Tipo de acceso…
          </option>
          {TIPOS_EMERGENCIA.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <input name="motivo" className="input" placeholder="Motivo concreto (mín. 20 letras)" required minLength={20} />
        <div className="sm:col-span-2">
          <SubmitButton>Abrir con acceso de emergencia</SubmitButton>
        </div>
      </ActionForm>
    </section>
  );
}
