import Link from "next/link";
import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { retoquesPorAgendar } from "@/lib/aplicaciones";
import { getPorVolver } from "@/lib/despues-cita";
import { mensajeVolver } from "@/lib/despues-cita-reglas";
import { tareasDePacientes } from "@/lib/cuenta";
import { getTareas } from "@/lib/tareas";
import { normalizarCelular } from "@/lib/telefono";
import { nombreZona } from "@/lib/dermatologia-zonas";
import { Empty, PageHeader } from "@/components/ui";
import { fmtDiaISO, fmtMoneda } from "@/lib/fechas";

export const metadata: Metadata = { title: "Tareas" };

type Fila = Record<string, string | number | null>;

const waLink = (tel: Fila[string], texto: string) => {
  const d = normalizarCelular(String(tel ?? ""));
  return d ? `https://wa.me/${d}?text=${encodeURIComponent(texto)}` : null;
};

function Bloque({ titulo, hint, vacio, children, n }: { titulo: string; hint: string; vacio: string; children: React.ReactNode; n: number }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="section-title">
          {titulo} ({n})
        </h2>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <div className="card p-2">{n === 0 ? <Empty>{vacio}</Empty> : children}</div>
    </section>
  );
}

function Fila({ id, titulo, detalle, href, wa, falta = "Sin celular" }: { id: string; titulo: string; detalle: string; href: string; wa: string | null; falta?: string }) {
  return (
    <div key={id} className="fila md:grid-cols-[1.4fr_1.6fr_auto_auto]">
      <Link href={href} className="truncate text-sm font-semibold hover:underline">
        {titulo}
      </Link>
      <span className="truncate text-xs text-muted">{detalle}</span>
      {wa ? (
        <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-accion">
          WhatsApp
        </a>
      ) : (
        <span className="text-xs text-faint">{falta}</span>
      )}
      <Link href={href} className="btn-accion">
        Abrir
      </Link>
    </div>
  );
}

export default async function TareasPage() {
  const u = await requerir("tareas");
  const [t, retoques, propias, volver] = await Promise.all([getTareas({ clinicas: puede(u.rol, "historia") }), retoquesPorAgendar(), tareasDePacientes(), getPorVolver()]);
  const total = propias.length + volver.length + retoques.length + t.cumpleanos.length + t.presupuestos.length + t.saldos.length + t.packs.length + t.biopsias.length + t.lesiones.length + (t.sinEncuesta ? 1 : 0);

  return (
    <div className="space-y-8">
      <PageHeader title="Tareas" subtitle={`Pendientes que el sistema calcula solo, al día de hoy. ${total ? `${total} para revisar.` : "Todo al día."}`} />

      <div className="grid gap-8 xl:grid-cols-2">
        <Bloque titulo="Tareas anotadas" hint="Las que el equipo escribió en la ficha, para esta semana o sin fecha." vacio="Ninguna abierta." n={propias.length}>
          {propias.map((c) => (
            <Fila key={c.n.id} id={String(c.n.id)} titulo={c.paciente} detalle={`${c.n.texto}${c.n.para ? `, para el ${fmtDiaISO(c.n.para)}` : ""}`} href={`/pacientes/${c.n.pacienteId}/pendientes`} wa={waLink(c.telefono, `Hola ${c.paciente.split(" ")[0]}`)} />
          ))}
        </Bloque>

        <Bloque titulo="Retoques por agendar" hint="Se acerca la fecha que fijó la doctora y aún no tienen cita." vacio="Ninguno por ahora." n={retoques.length}>
          {retoques.map((c) => (
            <Fila key={c.id} id={String(c.id)} titulo={c.paciente} detalle={`Hacia el ${fmtDiaISO(c.fecha)}${c.avisado ? ", ya se le escribió" : ""}`} href={`/pacientes/${c.paciente_id}`} wa={waLink(c.telefono, `Hola ${c.paciente.split(" ")[0]}, se acerca la fecha de tu control, hacia el ${fmtDiaISO(c.fecha)}. ¿Te apartamos un espacio?`)} />
          ))}
        </Bloque>

        <Bloque titulo="Les toca volver" hint="Según los días de cada servicio. Aún no tienen cita." vacio="Nadie por ahora." n={volver.length}>
          {volver.map((c) => (
            <Fila key={c.turnoId} id={String(c.turnoId)} titulo={c.paciente} detalle={`${c.servicio}, hacia el ${fmtDiaISO(c.fecha)}${c.avisado ? ", ya se le escribió" : ""}`} href={`/pacientes/${c.pacienteId}`} wa={c.autoriza ? waLink(c.telefono, mensajeVolver(c.paciente, c.fecha)) : null} falta={c.autoriza ? undefined : "No ha autorizado mensajes"} />
          ))}
        </Bloque>

        <Bloque titulo="Cumpleaños de la semana" hint="Un saludo a tiempo fideliza." vacio="Nadie cumple años esta semana." n={t.cumpleanos.length}>
          {t.cumpleanos.map((c) => (
            <Fila key={c.id} id={String(c.id)} titulo={String(c.paciente)} detalle={`${c.dia} · cumple ${c.edad}`} href={`/pacientes/${c.id}`} wa={waLink(c.telefono, `¡Feliz cumpleaños, ${String(c.paciente).split(" ")[0]}! Te desea un día muy especial la Dra. Angélica Gnecco y su equipo.`)} />
          ))}
        </Bloque>

        <Bloque titulo="Presupuestos sin respuesta" hint="Presentados hace más de 7 días y aún sin aceptar." vacio="Ninguno pendiente." n={t.presupuestos.length}>
          {t.presupuestos.map((c) => (
            <Fila key={c.id} id={String(c.id)} titulo={String(c.paciente)} detalle={`${c.titulo} · hace ${c.dias} días`} href={`/presupuestos/${c.id}`} wa={waLink(c.telefono, `Hola ${String(c.paciente).split(" ")[0]}, ¿pudiste revisar el presupuesto «${c.titulo}»? Quedamos atentos a tus dudas.`)} />
          ))}
        </Bloque>

        <Bloque titulo="Saldos por cobrar" hint="Presupuestos aceptados con abonos pendientes." vacio="Sin saldos." n={t.saldos.length}>
          {t.saldos.map((c) => (
            <Fila key={c.id} id={String(c.id)} titulo={String(c.paciente)} detalle={`${c.titulo} · saldo ${fmtMoneda(Number(c.saldo))}`} href={`/presupuestos/${c.id}`} wa={waLink(c.telefono, `Hola ${String(c.paciente).split(" ")[0]}, te recordamos el saldo pendiente de tu tratamiento. Gracias por tu confianza.`)} />
          ))}
        </Bloque>

        <Bloque titulo="Paquetes por vencer" hint="Con sesiones sin usar y vencimiento en 15 días." vacio="Ninguno por vencer." n={t.packs.length}>
          {t.packs.map((c) => (
            <Fila key={c.id} id={String(c.id)} titulo={String(c.paciente)} detalle={`Faltan ${c.faltan} sesiones · vence ${fmtDiaISO(String(c.vence))}`} href={`/packs/${c.id}`} wa={waLink(c.telefono, `Hola ${String(c.paciente).split(" ")[0]}, tu paquete de sesiones vence pronto. ¿Agendamos tus próximas sesiones?`)} />
          ))}
        </Bloque>

        {puede(u.rol, "historia") && (
          <>
            <Bloque titulo="Biopsias sin resultado" hint="Tomadas hace más de 7 días: reclamar a patología." vacio="Ninguna pendiente." n={t.biopsias.length}>
              {t.biopsias.map((c) => (
                <Fila key={c.id} id={String(c.id)} titulo={String(c.paciente)} detalle={`${c.sitio} · hace ${c.dias} días`} href={`/pacientes/${c.paciente_id}/dermatologia`} wa={null} />
              ))}
            </Bloque>

            <Bloque titulo="Lesiones sin control" hint="En vigilancia y sin control hace más de 90 días." vacio="Todas con control reciente." n={t.lesiones.length}>
              {t.lesiones.map((c) => (
                <Fila key={c.id} id={String(c.id)} titulo={String(c.paciente)} detalle={`${c.tipo} · ${nombreZona(String(c.zona))} · hace ${c.dias} días`} href={`/pacientes/${c.paciente_id}/dermatologia`} wa={null} />
              ))}
            </Bloque>
          </>
        )}
      </div>

      {t.sinEncuesta > 0 && puede(u.rol, "encuestas") && (
        <p className="card p-4 text-sm">
          {t.sinEncuesta} pacientes atendidos aún no tienen encuesta de satisfacción.{" "}
          <Link href="/encuestas" className="font-semibold text-brand hover:underline">
            Generar enlaces
          </Link>
        </p>
      )}
    </div>
  );
}
