import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { BuscadorAyuda } from "@/components/buscador-ayuda";
import { Casilla, ConfigForm } from "@/components/config-form";
import { Empty, Field, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { requerir } from "@/lib/auth";
import { PREGUNTAS, TIPOS_SOPORTE } from "@/lib/ayuda";
import { getConfig } from "@/lib/configuracion";
import { fmtFechaHora } from "@/lib/fechas";
import { GUIAS } from "@/lib/guias";
import { atiende, puede, type Permiso } from "@/lib/permisos";
import { pedirSoporte, responderSoporte } from "@/lib/soporte-actions";
import { numeroVisible } from "@/lib/telefono";

export const metadata: Metadata = { title: "Ayuda y soporte" };

/** Qué permiso pide cada pantalla, para no mostrar guías de lo que la persona no usa. */
const PERMISO_RUTA: Record<string, Permiso> = {
  agenda: "agenda", pacientes: "pacientes", historias: "historia", consentimientos: "plantillas", fotos: "fotos", "mapa-facial": "consultar", tarjetas: "caja", vitrina: "fotos", recuperar: "tareas", salas: "salas", ventas: "inventario", inventario: "inventario", caja: "caja", deudas: "caja",
  "factura-electronica": "facturaElectronica", facturacion: "facturacion", chat: "chat", supervision: "supervision", indicadores: "indicadores", "informe-mensual": "verIngresos", consumo: "consumo",
  auditoria: "auditoria", disponibilidad: "disponibilidad", recordatorios: "recordatorios", profesionales: "profesionales", usuarios: "usuarios", convenios: "convenios",
};

export default async function AyudaPage() {
  const u = await requerir("guia");
  const admin = puede(u.rol, "configuracion");
  const { solicitudesSoporte: s, usuarios } = schema;
  const [c, pedidos] = await Promise.all([
    getConfig("soporte"),
    db
      .select({ s, quien: usuarios.nombre })
      .from(s)
      .innerJoin(usuarios, eq(s.usuarioId, usuarios.id))
      .where(and(admin ? undefined : eq(s.usuarioId, u.id)))
      .orderBy(s.estado, desc(s.urgente), desc(s.creadaEn))
      .limit(30),
  ]);
  const guias = GUIAS.filter(([r]) => {
    const p = PERMISO_RUTA[r.split("/")[1]];
    return !p || puede(u.rol, p);
  }).map(([ruta, g]) => ({ ruta, g }));
  const hayContacto = c.whatsapp || c.correo;

  return (
    <div>
      <PageHeader title="Ayuda y soporte" subtitle="Busca tu duda o cuéntanos qué pasó. La respuesta llega aquí mismo." />
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <BuscadorAyuda preguntas={PREGUNTAS.filter((x) => !x.permiso || (x.permiso === "consultar" ? atiende(u) : puede(u.rol, x.permiso)))} guias={guias} />
        </div>
        <aside className="space-y-6">
          <section className="card p-5">
            <h2 className="section-title mb-4">Pedir ayuda</h2>
            <ActionForm action={pedirSoporte} exito="Recibido. La respuesta aparecerá abajo, en «Pedidos»." limpiar className="space-y-4">
              <Field label="¿Qué pasó?">
                <select name="tipo" className="input" defaultValue="error">
                  {TIPOS_SOPORTE.map((t) => (
                    <option key={t.v} value={t.v}>
                      {t.l}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="¿En qué pantalla?">
                <select name="pantalla" className="input" defaultValue="">
                  <option value="">No estoy seguro</option>
                  {[...new Set(guias.map(({ g }) => g.titulo))].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </Field>
              <Field label="Cuéntanos" hint="Qué hiciste y qué salió. No escribas nombres ni datos de pacientes.">
                <textarea name="detalle" className="input min-h-28" required minLength={10} maxLength={2000} />
              </Field>
              <Casilla name="urgente" marcada={false}>
                Es urgente: no puedo seguir trabajando
              </Casilla>
              <SubmitButton>Enviar</SubmitButton>
            </ActionForm>
          </section>

          <section className="card space-y-3 p-5">
            <h2 className="section-title">Hablar con soporte</h2>
            {hayContacto ? (
              <>
                <p className="text-sm text-muted">
                  {c.nombre || "Equipo de soporte"}
                  {c.horario && `, ${c.horario}`}
                </p>
                <div className="flex flex-wrap gap-2">
                  {c.whatsapp && (
                    <a href={`https://wa.me/${c.whatsapp}`} target="_blank" rel="noreferrer" className="btn-ghost">
                      WhatsApp {numeroVisible(c.whatsapp)}
                    </a>
                  )}
                  {c.correo && (
                    <a href={`mailto:${c.correo}`} className="btn-ghost">
                      {c.correo}
                    </a>
                  )}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted">{admin ? "Escribe abajo a quién contacta tu equipo." : "La administración aún no ha publicado un contacto. Usa el formulario de arriba."}</p>
            )}
            {admin && (
              <details>
                <summary className="btn-accion list-none">Editar contacto</summary>
                <div className="mt-4">
                  <ConfigForm clave="soporte">
                    <Field label="Quién atiende">
                      <input name="nombre" className="input" defaultValue={c.nombre} maxLength={80} />
                    </Field>
                    <Field label="WhatsApp">
                      <input name="whatsapp" className="input" defaultValue={c.whatsapp} inputMode="tel" placeholder="300 000 0000" />
                    </Field>
                    <Field label="Correo">
                      <input name="correo" type="email" className="input" defaultValue={c.correo} maxLength={120} />
                    </Field>
                    <Field label="Horario">
                      <input name="horario" className="input" defaultValue={c.horario} placeholder="lunes a viernes, 8:00 a 18:00" maxLength={120} />
                    </Field>
                  </ConfigForm>
                </div>
              </details>
            )}
          </section>

          <section className="card p-5">
            <h2 className="section-title mb-2">{admin ? "Pedidos del equipo" : "Tus pedidos"}</h2>
            {pedidos.length === 0 && <Empty>Aquí verás los pedidos y sus respuestas.</Empty>}
            <ul className="divide-y divide-line">
              {pedidos.map(({ s: x, quien }) => (
                <li key={x.id} className="space-y-1.5 py-3 text-sm">
                  <p className="flex items-start justify-between gap-3">
                    <b className="font-semibold">{TIPOS_SOPORTE.find((t) => t.v === x.tipo)?.l}</b>
                    <span className={`pill ${x.estado === "resuelta" ? "bg-emerald-50 text-success" : x.urgente ? "bg-rose-50 text-danger" : "bg-oro-50 text-oro"}`}>{x.estado === "resuelta" ? "Respondido" : x.urgente ? "Urgente" : "Pendiente"}</span>
                  </p>
                  <p className="whitespace-pre-line break-words">{x.detalle}</p>
                  <p className="text-[13px] text-muted">{[admin && quien, x.pantalla, fmtFechaHora(x.creadaEn)].filter(Boolean).join(", ")}</p>
                  {x.respuesta && <p className="whitespace-pre-line break-words rounded-lg bg-acento-50 px-3 py-2">{x.respuesta}</p>}
                  {admin && x.estado !== "resuelta" && (
                    <ActionForm action={responderSoporte} className="space-y-2 pt-1">
                      <input type="hidden" name="id" value={x.id} />
                      <textarea name="respuesta" aria-label={`Respuesta al pedido ${x.id}`} className="input min-h-20" required maxLength={2000} />
                      <SubmitButton>Responder</SubmitButton>
                    </ActionForm>
                  )}
                </li>
              ))}
            </ul>
          </section>
          <p className="text-sm text-muted">
            ¿Es tu primer día? Empieza por <Link href="/guia" className="font-semibold text-brand hover:underline">tu recorrido</Link>.
          </p>
        </aside>
      </div>
    </div>
  );
}
