import Link from "next/link";
import { esDePrueba } from "@/lib/prueba";
import { notFound } from "next/navigation";
import { AlertTriangle, Pencil, Printer, Stethoscope } from "@/components/iconos";
import { PestanasDeslizables } from "@/components/pestanas-deslizables";
import { Eliminar } from "@/components/ui/crud";
import { Avatar } from "@/components/ui";
import { Fototipo } from "@/components/fototipo";
import { accesoHC } from "@/lib/hc";
import { eliminarPaciente } from "@/lib/crud-actions";
import { getNotas } from "@/lib/cuenta";
import { edad } from "@/lib/fechas";
import { sinAlergias } from "@/lib/hc-legal";
import { atiende, puede, type Permiso, type Rol } from "@/lib/permisos";
import { getPaciente } from "@/lib/queries";
import type { requerir } from "@/lib/auth";

const PESTANAS: { k: string; l: string; permiso: Permiso }[] = [
  { k: "", l: "Resumen", permiso: "pacientes" },
  { k: "citas", l: "Citas", permiso: "pacientes" },
  { k: "historia", l: "Historia clínica", permiso: "historia" },
  { k: "cuenta", l: "Resumen financiero", permiso: "caja" },
  { k: "planes", l: "Planes y presupuestos", permiso: "presupuestos" },
  { k: "consentimiento", l: "Consentimientos", permiso: "consentimientos" },
  { k: "fotos", l: "Galería", permiso: "fotos" },
  { k: "mapa-facial", l: "Mapa facial", permiso: "historia" },
  { k: "dermatologia", l: "Ficha dermatológica", permiso: "historia" },
  { k: "aparatologia", l: "TT de aparatología", permiso: "historia" },
  { k: "nutricion", l: "Ficha nutricional", permiso: "historia" },
  { k: "pendientes", l: "Tareas y alertas", permiso: "tareas" },
];

/** Todo lo de una persona, a un toque. Sólo salen las que el rol puede abrir. */
export function PestanasPaciente({ id, rol, activa = "" }: { id: number; rol: Rol; activa?: string }) {
  return (
    <PestanasDeslizables>
      {PESTANAS.filter((x) => puede(rol, x.permiso)).map((x) => (
        <Link
          key={x.k}
          href={`/pacientes/${id}${x.k && `/${x.k}`}`}
          aria-current={activa === x.k ? "page" : undefined}
          className="flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-2 border-transparent px-3 text-[15px] font-semibold text-muted transition-colors hover:text-ink aria-[current=page]:border-brand aria-[current=page]:text-brand"
        >
          {x.l}
        </Link>
      ))}
    </PestanasDeslizables>
  );
}

export async function AlertasPaciente({ id }: { id: number }) {
  const [{ alertas }, prueba] = await Promise.all([getNotas(id), esDePrueba(id)]);
  if (!alertas.length && !prueba) return null;
  return (
    <ul className="space-y-2" aria-label="Alertas del paciente">
      {prueba && (
        <li className="rounded-xl bg-oro-50 px-4 py-3 text-sm">
          <b>Paciente inventado, para practicar.</b> Puedes editar y borrar esta historia. En las historias reales, lo firmado no se cambia: la ley lo exige.
        </li>
      )}
      {alertas.map(({ n }) => (
        <li key={n.id} className="flex items-start gap-2 rounded-xl bg-oro-50 px-4 py-3 text-sm font-semibold">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {n.texto}
        </li>
      ))}
    </ul>
  );
}

type DatosPaciente = NonNullable<Awaited<ReturnType<typeof getPaciente>>>;
type AccesoPaciente = Awaited<ReturnType<typeof accesoHC>>;

/** Encabezado común de las secciones: quién es, qué hay que saber y adónde ir. */
export async function CabeceraPaciente({
  id,
  u,
  activa,
  datos: datosIniciales,
  acceso: accesoInicial,
  mostrarAcciones = true,
}: {
  id: number;
  u: Awaited<ReturnType<typeof requerir>>;
  activa: string;
  datos?: DatosPaciente;
  acceso?: AccesoPaciente;
  mostrarAcciones?: boolean;
}) {
  const [data, acceso] = await Promise.all([datosIniciales ?? getPaciente(id), accesoInicial ?? accesoHC(u, id)]);
  if (!data) notFound();
  const p = data.paciente;
  const nombre = `${p.nombres} ${p.apellidos}`;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={nombre} size="lg" />
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight">{nombre}</h1>
          <p className="text-sm text-muted">
            {p.tipoDocumento} {p.documento} · {edad(p.fechaNacimiento) ?? "—"} años
            {p.archivadoEn && <span className="pill ml-2 bg-well text-ink">En archivo pasivo</span>}
          </p>
        </div>
        {mostrarAcciones && (
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {atiende(u) && acceso.ok && (
              <Link href={`/pacientes/${p.id}/consulta`} className="btn-primary">
                <Stethoscope size={16} /> Nueva consulta
              </Link>
            )}
            {acceso.ok && (
              <Link href={`/pacientes/${p.id}/historia`} className="btn-accion" title="Documento completo de la historia clínica, listo para imprimir o guardar en PDF">
                <Printer size={13} /> Imprimir historia
              </Link>
            )}
            {puede(u.rol, "editarPaciente") && (
              <>
                <Link href={`/pacientes/${p.id}/editar`} className="btn-accion">
                  <Pencil size={13} /> Editar
                </Link>
                <Eliminar
                  action={eliminarPaciente}
                  id={p.id}
                  nombre={nombre}
                  aviso={p.esPrueba ? "Se borra completa: consultas, fotos, consentimientos y cobros de práctica." : "Solo se puede si no tiene turnos, consultas ni pagos."}
                />
              </>
            )}
          </div>
        )}
      </div>
      <PestanasPaciente id={id} rol={u.rol} activa={activa} />
      <AlertasPaciente id={id} />
      {p.alergias && sinAlergias(p.alergias) && <p className="text-sm text-muted">Alergias: {p.alergias}</p>}
      {p.alergias && !sinAlergias(p.alergias) && (
        <p className="flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-danger">
          <AlertTriangle size={16} className="shrink-0" /> Alergias: {p.alergias}
        </p>
      )}
      {p.fototipo && <Fototipo valor={p.fototipo} />}
    </div>
  );
}
