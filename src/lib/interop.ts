import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { fmtFecha, fmtFechaHora } from "./fechas";
import { getHistoria } from "./hc";
import { CAUSAS_EXTERNAS, etiqueta, FINALIDADES, TIPOS_DIAGNOSTICO } from "./hc-plantilla";
import { getConsentimientosPaciente } from "./consentimientos";
import { Documento } from "./pdf";
import { identificacion, TIPOS_DOCUMENTO, sinAlergias } from "./hc-legal";
import { getPaciente } from "./queries";
import { agregarFotosPdf, consentimientoFotos, getFotosPaciente } from "./fotos";
import { agregarAplicacionesPdf, getAplicaciones } from "./aplicaciones";
import { paresAntesDespues } from "./zonas-foto";

const DOC_FHIR: Record<string, string> = Object.fromEntries(TIPOS_DOCUMENTO.map((t) => [t.v, t.l]));
const CIE = "http://hl7.org/fhir/sid/icd-10";
const LOINC = "http://loinc.org";
const texto = (code: string, display: string, contenido: string | null) =>
  contenido ? [{ title: display, code: { coding: [{ system: LOINC, code, display }] }, text: { status: "generated", div: `<div xmlns="http://www.w3.org/1999/xhtml">${contenido.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]!).replace(/\n/g, "<br/>")}</div>` } }] : [];

/**
 * Resumen digital de la atención como Bundle HL7 FHIR R4 de tipo "document" (estructura pedida por la Resolución 866 de 2021).
 * Es la base de interoperabilidad: el registro ante el Ministerio y sus perfiles finales se validan al habilitar el envío.
 */
export async function bundleFhir(pacienteId: number) {
  const [[p], [org], historia] = await Promise.all([db.select().from(schema.pacientes).where(eq(schema.pacientes.id, pacienteId)), db.select().from(schema.organizacion).limit(1), getHistoria(pacienteId)]);
  if (!p) return null;
  const ahora = new Date().toISOString();
  const ref = (tipo: string, id: number | string) => ({ reference: `${tipo}/${id}` });
  const profesionales = new Map(historia.map((h) => [h.c.profesionalId, h]));
  const paciente = {
    resourceType: "Patient",
    id: String(p.id),
    identifier: [{ use: "official", type: { coding: [{ system: "https://fhir.minsalud.gov.co/rda/CodeSystem/ColombianPersonIdentifier", code: p.tipoDocumento, display: DOC_FHIR[p.tipoDocumento] }] }, value: p.documento }],
    name: [{ use: "official", family: p.apellidos, given: p.nombres.split(" ") }],
    gender: p.sexo === "F" ? "female" : p.sexo === "M" ? "male" : p.sexo === "O" ? "other" : "unknown",
    ...(p.fechaNacimiento && { birthDate: p.fechaNacimiento }),
    ...(p.telefono && { telecom: [{ system: "phone", value: p.telefono }] }),
    address: [{ country: "CO", ...(p.municipioCodigo && { district: p.municipioCodigo }), ...(p.municipio && { city: p.municipio }), ...(p.direccion && { line: [p.direccion] }) }],
  };
  const alergias = p.alergias ? [{ resourceType: "AllergyIntolerance", id: `alergia-${p.id}`, patient: ref("Patient", p.id), code: { text: p.alergias } }] : [];
  const recursos = historia.flatMap((h) => {
    const { c } = h;
    const obs = (codigo: string, nombre: string, valor: number | string | null, unidad: string) =>
      valor == null ? [] : [{ resourceType: "Observation", id: `obs-${c.id}-${codigo}`, status: "final", code: { coding: [{ system: LOINC, code: codigo, display: nombre }] }, subject: ref("Patient", p.id), encounter: ref("Encounter", c.id), effectiveDateTime: c.fecha.toISOString(), valueQuantity: { value: Number(valor), unit: unidad } }];
    return [
      { resourceType: "Encounter", id: String(c.id), status: "finished", class: { system: "http://terminology.hl7.org/CodeSystem/v3-ActCode", code: "AMB", display: "ambulatory" }, subject: ref("Patient", p.id), participant: [{ individual: ref("Practitioner", c.profesionalId) }], period: { start: c.fecha.toISOString() }, reasonCode: [{ text: c.motivo }], serviceProvider: ref("Organization", org?.id ?? 1) },
      ...(c.diagnostico || c.codigoCie10
        ? [{ resourceType: "Condition", id: `dx-${c.id}`, verificationStatus: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-ver-status", code: c.tipoDiagnostico === "impresion" ? "provisional" : "confirmed" }] }, code: { ...(c.codigoCie10 && { coding: [{ system: CIE, code: c.codigoCie10, display: c.diagnostico ?? undefined }] }), text: c.diagnostico ?? c.codigoCie10 }, subject: ref("Patient", p.id), encounter: ref("Encounter", c.id), recordedDate: c.fecha.toISOString() }]
        : []),
      ...obs("8480-6", "Presión arterial sistólica", c.presionSistolica, "mmHg"),
      ...obs("8462-4", "Presión arterial diastólica", c.presionDiastolica, "mmHg"),
      ...obs("8867-4", "Frecuencia cardíaca", c.frecuenciaCardiaca, "/min"),
      ...obs("9279-1", "Frecuencia respiratoria", c.frecuenciaRespiratoria, "/min"),
      ...obs("8310-5", "Temperatura corporal", c.temperatura, "Cel"),
      ...obs("59408-5", "Saturación de oxígeno", c.saturacion, "%"),
      ...obs("29463-7", "Peso", c.peso, "kg"),
      ...obs("8302-2", "Talla", c.talla, "cm"),
      ...(c.receta ? c.receta.split("\n").filter((l) => l.trim()).map((l, i) => ({ resourceType: "MedicationStatement", id: `med-${c.id}-${i + 1}`, status: "active", medicationCodeableConcept: { text: l.trim() }, subject: ref("Patient", p.id), context: ref("Encounter", c.id), effectiveDateTime: c.fecha.toISOString() })) : []),
      {
        resourceType: "Composition",
        id: `nota-${c.id}`,
        status: h.enmiendas.length ? "amended" : "final",
        type: { coding: [{ system: LOINC, code: "11488-4", display: "Consult note" }] },
        subject: ref("Patient", p.id),
        encounter: ref("Encounter", c.id),
        date: (c.firmadaEn ?? c.fecha).toISOString(),
        author: [ref("Practitioner", c.profesionalId)],
        title: `Consulta del ${fmtFecha(c.fecha)}`,
        attester: [{ mode: "legal", time: (c.firmadaEn ?? c.fecha).toISOString(), party: ref("Practitioner", c.profesionalId) }],
        extension: [{ url: "urn:software-clinica:huella-sha256", valueString: c.huella }],
        section: [
          ...texto("10164-2", "Enfermedad actual", [c.enfermedadActual, c.anamnesis].filter(Boolean).join("\n") || null),
          ...texto("11348-0", "Antecedentes", c.antecedentes),
          ...texto("29545-1", "Examen físico", c.examenFisico),
          ...texto("11506-3", "Evolución", c.evolucion),
          ...texto("51848-0", "Análisis", c.analisis),
          ...texto("18776-5", "Plan", [c.tratamiento, c.recomendaciones, c.control].filter(Boolean).join("\n") || null),
          ...h.enmiendas.flatMap((x) => texto("48767-8", `Nota aclaratoria del ${fmtFechaHora(x.e.fecha)}`, `${x.e.motivo}\n${x.e.texto}`)),
        ],
      },
    ];
  });
  const todos = [
    paciente,
    { resourceType: "Organization", id: String(org?.id ?? 1), name: org?.nombre ?? "Dra. Angélica Gnecco", identifier: [...(org?.nit ? [{ system: "urn:co:nit", value: org.nit }] : []), ...(org?.codigoPrestador ? [{ system: "urn:co:reps", value: org.codigoPrestador }] : [])] },
    ...[...profesionales].map(([id, h]) => ({ resourceType: "Practitioner", id: String(id), name: [{ text: h.c.autorNombre ?? h.profesional }], ...((h.c.autorRegistro ?? h.registro) && { identifier: [{ system: "urn:co:rethus", value: h.c.autorRegistro ?? h.registro }] }), qualification: [{ code: { text: h.especialidad } }] })),
    ...alergias,
    ...recursos,
  ];
  // En un Bundle de tipo documento la primera entrada es la Composition que lo encabeza.
  const portada = {
    resourceType: "Composition",
    id: `resumen-${p.id}`,
    status: "final",
    type: { coding: [{ system: LOINC, code: "60591-5", display: "Patient summary Document" }] },
    subject: ref("Patient", p.id),
    date: ahora,
    author: [ref("Organization", org?.id ?? 1)],
    title: "Resumen digital de atención",
    section: [
      { title: "Atenciones", entry: historia.map((h) => ref("Encounter", h.c.id)) },
      ...(alergias.length ? [{ title: "Alergias", entry: alergias.map((a) => ref("AllergyIntolerance", a.id)) }] : []),
    ].filter((s) => s.entry.length),
  };
  return {
    resourceType: "Bundle",
    type: "document",
    timestamp: ahora,
    identifier: { system: "urn:software-clinica:resumen", value: `${p.id}-${Date.parse(ahora)}` },
    entry: [portada, ...todos].map((r) => ({ fullUrl: `urn:software-clinica:${r.resourceType}/${r.id}`, resource: r })),
  };
}

/** Historia clínica completa en PDF, con cada evolución, sus notas aclaratorias, firmas y huellas. */
export async function pdfHistoria(pacienteId: number, generadaPor: string, conFotos = false) {
  const [data, [org], historia, consentimientos, aplicaciones] = await Promise.all([
    getPaciente(pacienteId),
    db.select().from(schema.organizacion).limit(1),
    getHistoria(pacienteId),
    getConsentimientosPaciente(pacienteId),
    getAplicaciones(pacienteId),
  ]);
  if (!data) return null;
  const p = data.paciente;
  const fotos = conFotos && (await consentimientoFotos(pacienteId)) ? paresAntesDespues(await getFotosPaciente(pacienteId)) : [];
  const d = await Documento.crear({
    titulo: "Historia clínica",
    subtitulo: `Generada el ${fmtFechaHora(new Date())} por ${generadaPor}`,
    encabezado: [org?.nombre, org?.nit && `NIT ${org.nit}`, org?.codigoPrestador && `Prestador ${org.codigoPrestador}`, org?.direccion, org?.telefono],
  });
  d.seccion("Identificación del paciente").escribir(`${p.nombres} ${p.apellidos}`, { tam: 13, fuerte: true });
  d.ficha(identificacion(p, data.cobertura));
  if (p.alergias) {
    if (sinAlergias(p.alergias)) d.dato("Alergias", p.alergias);
    else d.aviso(`Alergias: ${p.alergias}`);
  }
  d.dato("Antecedentes", p.antecedentes);
  for (const h of historia.toReversed()) {
    const { c } = h;
    d.separador().seccion(`Folio ${h.folio}. ${c.motivo}`);
    d.nota(`Atención del ${fmtFechaHora(c.fecha)}. ${h.especialidad}.`).dato("Acompañante", c.acompanante);
    if (!h.integra) d.aviso("ATENCIÓN: el contenido no coincide con su huella de firma.");
    d.dato("Enfermedad actual", c.enfermedadActual).dato("Anamnesis", c.anamnesis).dato("Antecedentes", c.antecedentes).dato("Revisión por sistemas", c.revisionSistemas);
    d.dato(
      "Signos vitales",
      [c.presionSistolica && `Presión arterial ${c.presionSistolica}/${c.presionDiastolica ?? "-"} mmHg`, c.frecuenciaCardiaca && `frecuencia cardíaca ${c.frecuenciaCardiaca} por minuto`, c.frecuenciaRespiratoria && `frecuencia respiratoria ${c.frecuenciaRespiratoria} por minuto`, c.temperatura && `temperatura ${c.temperatura} °C`, c.saturacion && `saturación de oxígeno ${c.saturacion}%`, c.peso && `peso ${c.peso} kg`, c.talla && `talla ${c.talla} cm`].filter(Boolean).join(", "),
    );
    d.dato("Examen físico", c.examenFisico).dato("Evolución", c.evolucion).dato("Análisis", c.analisis);
    d.dato("Diagnóstico principal", c.diagnostico && `${c.codigoCie10 ? `${c.codigoCie10} ` : ""}${c.diagnostico}${c.tipoDiagnostico ? ` (${etiqueta(TIPOS_DIAGNOSTICO, c.tipoDiagnostico)?.toLowerCase()})` : ""}`).dato("Diagnósticos relacionados", c.diagnosticosRelacionados);
    d.dato("Finalidad y causa", [etiqueta(FINALIDADES, c.finalidad), etiqueta(CAUSAS_EXTERNAS, c.causaExterna)].filter(Boolean).join(" · "));
    d.dato("Tratamiento e indicaciones", c.tratamiento).dato("Fórmula", c.receta).dato("Órdenes", c.ordenes).dato("Incapacidad", c.incapacidadDias ? `${c.incapacidadDias} días` : null).dato("Remisión", c.remision).dato("Recomendaciones", c.recomendaciones).dato("Control", c.control);
    await d.imagen(c.autorFirma, 45);
    d.nota(`Firmada por ${c.autorNombre ?? h.profesional}${(c.autorRegistro ?? h.registro) ? `, registro ${c.autorRegistro ?? h.registro}` : ""}, el ${fmtFechaHora(c.firmadaEn ?? c.fecha)}. Huella SHA-256: ${c.huella}`);
    for (const x of h.enmiendas) {
      d.dato(`Nota aclaratoria del ${fmtFechaHora(x.e.fecha)}: ${x.e.motivo}`, x.e.texto);
      d.nota(`Firmada por ${x.e.autorNombre ?? x.profesional}${x.e.autorRegistro ? `, registro ${x.e.autorRegistro}` : ""}. Huella: ${x.e.huella}`);
    }
  }
  if (!historia.length) d.escribir("Sin evoluciones registradas.");
  if (consentimientos.length) {
    d.separador().seccion("Consentimientos");
    for (const c of consentimientos) d.escribir(`${fmtFechaHora(c.fecha)} · ${c.titulo}${c.procedimiento ? ` (${c.procedimiento})` : ""} · ${c.revocadoEn ? "revocado" : c.decision === "acepta" ? "aceptado" : "no aceptado"} · firmó ${c.firmante}`, { tam: 9 });
  }
  await agregarAplicacionesPdf(d, aplicaciones);
  if (fotos.length) {
    d.salto().seccion("Registro fotográfico");
    await agregarFotosPdf(d, fotos);
  }
  if (p.fechaRetencionMinima) d.nota(`Conservación mínima de esta historia: hasta el ${p.fechaRetencionMinima}.`);
  return d.terminar(`Documento reservado (Ley 23 de 1981, Ley 1581 de 2012, Resolución 1995 de 1999). ${p.tipoDocumento} ${p.documento}`);
}
