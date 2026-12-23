import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getConsentimientosPaciente } from "./consentimientos";
import { fmtFecha } from "./fechas";
import { getHistoria } from "./hc";
import { PREGUNTAS_ANAMNESIS } from "./asistente-nlu";

/** Resumen del historial con los datos tal como están en la historia: no interpreta nada, así que siempre está disponible. */
export async function resumenHistorial(p: typeof schema.pacientes.$inferSelect) {
  const [historia, consentimientos, [previa]] = await Promise.all([
    getHistoria(p.id),
    getConsentimientosPaciente(p.id),
    db.select().from(schema.anamnesisPrevias).where(and(eq(schema.anamnesisPrevias.pacienteId, p.id), eq(schema.anamnesisPrevias.estado, "completa"))).orderBy(desc(schema.anamnesisPrevias.id)).limit(1),
  ]);
  const dx = new Map<string, { codigo: string | null; nombre: string; veces: number; ultima: Date }>();
  for (const { c } of historia) {
    if (!c.diagnostico) continue;
    const k = c.codigoCie10 ?? c.diagnostico;
    const v = dx.get(k);
    if (v) v.veces++;
    else dx.set(k, { codigo: c.codigoCie10, nombre: c.diagnostico, veces: 1, ultima: c.fecha });
  }
  const respuestas = previa ? (JSON.parse(previa.respuestas) as Record<string, string>) : null;
  return {
    total: historia.length,
    alergias: p.alergias,
    antecedentes: p.antecedentes,
    fototipo: p.fototipo,
    diagnosticos: [...dx.values()].slice(0, 8),
    atenciones: historia.slice(0, 5).map(({ c, profesional }) => ({ id: c.id, fecha: c.fecha, motivo: c.motivo, plan: c.tratamiento, receta: c.receta, control: c.control, profesional })),
    notas: historia.flatMap((h) => h.enmiendas.map((x) => ({ id: x.e.id, fecha: x.e.fecha, motivo: x.e.motivo, texto: x.e.texto }))).slice(0, 5),
    consentimientos: consentimientos.slice(0, 6).map((c) => ({ id: c.id, titulo: c.titulo, estado: c.revocadoEn ? "revocado" : c.decision === "acepta" ? "aceptado" : "no aceptado", fecha: c.fecha })),
    cuestionario: respuestas && previa ? { turnoId: previa.turnoId, fecha: previa.completadaEn, respuestas: PREGUNTAS_ANAMNESIS.filter((q) => respuestas[q.k]).map((q) => ({ p: q.p, r: respuestas[q.k] })) } : null,
  };
}

export type ResumenHistorial = Awaited<ReturnType<typeof resumenHistorial>>;

/** El mismo contenido en texto plano, para pedirle a la IA que lo sintetice. */
export function textoResumen(r: ResumenHistorial) {
  return [
    r.alergias && `Alergias: ${r.alergias}`,
    r.antecedentes && `Antecedentes: ${r.antecedentes}`,
    r.fototipo && `Fototipo: ${r.fototipo}`,
    r.diagnosticos.length && `Diagnósticos registrados: ${r.diagnosticos.map((d) => `${d.codigo ?? ""} ${d.nombre} (${d.veces} vez/veces, última ${fmtFecha(d.ultima)})`).join("; ")}`,
    ...r.atenciones.map((a) => [`## ${fmtFecha(a.fecha)}`, `Motivo: ${a.motivo}`, a.plan && `Plan: ${a.plan}`, a.receta && `Fórmula: ${a.receta}`, a.control && `Control: ${a.control}`].filter(Boolean).join("\n")),
    ...r.notas.map((n) => `Nota aclaratoria ${fmtFecha(n.fecha)}: ${n.motivo}. ${n.texto}`),
    r.consentimientos.length && `Consentimientos: ${r.consentimientos.map((c) => `${c.titulo} (${c.estado})`).join("; ")}`,
  ]
    .filter(Boolean)
    .join("\n");
}
