import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { fmtFecha, fmtFechaDocumento, fmtFechaHoraDocumento } from "./fechas";
import { getHistoria } from "./hc";
import { CAUSAS_EXTERNAS, etiqueta, FINALIDADES, TIPOS_DIAGNOSTICO } from "./hc-plantilla";
import { getConsentimientosPaciente } from "./consentimientos";
import { Documento } from "./pdf";
import { identificacion, TIPOS_DOCUMENTO, sinAlergias } from "./hc-legal";
import { getPaciente } from "./queries";
import { agregarFotosPdf, consentimientoFotos, getFotosPaciente } from "./fotos";
import { agregarAplicacionesPdf, getAplicaciones } from "./aplicaciones";
import { paresAntesDespues } from "./zonas-foto";
import { getDermatologia } from "./dermatologia";
import { detalleMedicion, fotosDeMedicion, getMediciones, NOTA_MEDICION } from "./mediciones";
import { ESTADOS_LESION, nombreZona, TECNICAS_BIOPSIA } from "./dermatologia-zonas";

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
          ...h.enmiendas.flatMap((x) => texto("48767-8", `Nota aclaratoria del ${fmtFechaHoraDocumento(x.e.fecha)}`, `${x.e.motivo}\n${x.e.texto}`)),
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
export async function pdfHistoria(pacienteId: number, generadaPor: string, conFotos = false, para = "") {
  const [data, [org], historia, consentimientos, aplicaciones, derma, mediciones] = await Promise.all([
    getPaciente(pacienteId),
    db.select().from(schema.organizacion).limit(1),
    getHistoria(pacienteId),
    getConsentimientosPaciente(pacienteId),
    getAplicaciones(pacienteId),
    getDermatologia(pacienteId),
    getMediciones(pacienteId),
  ]);
  if (!data) return null;
  const p = data.paciente;
  const fotos = conFotos && (await consentimientoFotos(pacienteId)) ? paresAntesDespues(await getFotosPaciente(pacienteId)) : [];
  const d = await Documento.crear({
    titulo: "Historia clínica",
    subtitulo: `Copia generada el ${fmtFechaHoraDocumento(new Date())} por ${generadaPor}${para ? `. Para: ${para}` : ""}`,
    logo: true,
    identidad: [`${p.nombres} ${p.apellidos}`, `Historia clínica n.º ${p.documento}`, TIPOS_DOCUMENTO.find((t) => t.v === p.tipoDocumento)?.l ?? p.tipoDocumento],
    encabezado: [org?.nombre, org?.nit && `NIT ${org.nit}`, org?.codigoPrestador && `Prestador ${org.codigoPrestador}`, org?.direccion, org?.telefono],
  });
  if (p.esPrueba) d.aviso("Documento de ejemplo: la persona y sus datos son ficticios.");
  d.seccion("Identificación del paciente").escribir(`${p.nombres} ${p.apellidos}`, { tam: 13, fuerte: true });
  d.ficha(identificacion(p, data.cobertura));
  if (p.alergias) {
    if (sinAlergias(p.alergias)) d.dato("Alergias", p.alergias);
    else d.aviso(`Alergias: ${p.alergias}`);
  }
  d.dato("Antecedentes", p.antecedentes);
  for (const h of historia.toReversed()) {
    const { c } = h;
    d.separador().seccion(`Folio ${h.folio}. ${h.especialidad}, ${fmtFechaHoraDocumento(c.fecha)}`);
    d.dato("Motivo de consulta", c.motivo).dato("Acompañante", c.acompanante);
    if (!h.integra) d.aviso("ATENCIÓN: el contenido no coincide con su huella de firma.");
    d.dato("Enfermedad actual", c.enfermedadActual).dato("Anamnesis", c.anamnesis).dato("Antecedentes", c.antecedentes).dato("Revisión por sistemas", c.revisionSistemas);
    d.dato(
      "Signos vitales",
      [c.presionSistolica && `Presión arterial ${c.presionSistolica}/${c.presionDiastolica ?? "-"} mmHg`, c.frecuenciaCardiaca && `frecuencia cardíaca ${c.frecuenciaCardiaca} por minuto`, c.frecuenciaRespiratoria && `frecuencia respiratoria ${c.frecuenciaRespiratoria} por minuto`, c.temperatura && `temperatura ${c.temperatura} °C`, c.saturacion && `saturación de oxígeno ${c.saturacion}%`, c.peso && `peso ${c.peso} kg`, c.talla && `talla ${c.talla} cm`].filter(Boolean).join(", "),
    );
    d.dato("Examen físico", c.examenFisico).dato("Evolución", c.evolucion).dato("Análisis", c.analisis);
    d.dato("Diagnóstico principal", c.diagnostico && `${c.codigoCie10 ? `${c.codigoCie10} ` : ""}${c.diagnostico}${c.tipoDiagnostico ? ` (${etiqueta(TIPOS_DIAGNOSTICO, c.tipoDiagnostico)?.toLowerCase()})` : ""}`).dato("Diagnósticos relacionados", c.diagnosticosRelacionados);
    d.dato("Finalidad y causa", [etiqueta(FINALIDADES, c.finalidad), etiqueta(CAUSAS_EXTERNAS, c.causaExterna)].filter(Boolean).join(" · "));
    d.dato("Tratamiento e indicaciones", c.tratamiento).dato("Fórmula", c.receta).dato("Órdenes", c.ordenes).dato("Incapacidad", c.incapacidadDias ? `${c.incapacidadDias} días` : null).dato("Remisión", c.remision).dato("Recomendaciones", c.recomendaciones).junto(130).dato("Control", c.control);
    const registro = c.autorRegistro ?? h.registro;
    await d.firma({
      imagen: c.autorFirma,
      nombre: c.autorNombre ?? h.profesional,
      detalle: `${h.especialidad}. Registro médico ${registro || "sin dato"}`,
      fecha: `Firmada electrónicamente el ${fmtFechaHoraDocumento(c.firmadaEn ?? c.fecha)}`,
    });
    for (const x of h.enmiendas) {
      d.junto(70).dato(`Nota aclaratoria del ${fmtFechaHoraDocumento(x.e.fecha)}: ${x.e.motivo}`, x.e.texto);
      d.nota(`Firmada por ${x.e.autorNombre ?? x.profesional}${x.e.autorRegistro ? `, registro ${x.e.autorRegistro}` : ""}.`);
    }
  }
  if (!historia.length) d.escribir("Sin evoluciones registradas.");
  if (derma.lesiones.length || derma.biopsias.length) {
    d.separador().seccion("Registro dermatológico");
    for (const { l, seguimientos } of derma.lesiones.toReversed()) {
      d.junto(80).escribir(`${l.tipo}. ${nombreZona(l.zona)}`, { tam: 10.5, fuerte: true }).dato("Descripción", l.descripcion).dato("Impresión diagnóstica", l.presuntivo);
      d.dato("Estado", ESTADOS_LESION[l.estado as keyof typeof ESTADOS_LESION]);
      if (seguimientos.length) d.tabla(["Fecha", "Tamaño", "Control", "Registró"], seguimientos.map(({ s, autor }) => [fmtFechaHoraDocumento(s.fecha), s.tamanoMm ? `${Number(s.tamanoMm)} mm` : "No medido", s.nota, autor ?? "Sin dato"]), [2.1, 1, 3.6, 1.8]);
    }
    if (derma.biopsias.length) {
      d.junto(80).escribir("Biopsias", { tam: 10.5, fuerte: true });
      d.tabla(
        ["Tomada", "Sitio y técnica", "Laboratorio", "Resultado"],
        derma.biopsias.toReversed().map((b) => [fmtFechaDocumento(b.tomadaEn), `${b.sitio}, ${TECNICAS_BIOPSIA[b.tecnica as keyof typeof TECNICAS_BIOPSIA]?.toLowerCase() ?? b.tecnica}`, b.laboratorio ?? "Sin dato", b.resultado ? `${b.resultado}${b.resultadoEn ? ` (${fmtFechaDocumento(b.resultadoEn)})` : ""}` : "Pendiente"]),
        [1.7, 2, 1.6, 3.2],
      );
    }
  }
  if (mediciones.length) {
    d.separador().seccion("Comparación medida de fotos").nota(NOTA_MEDICION);
    d.tabla(["Fecha", "Fotos comparadas", "Resultado", "Registró"], mediciones.toReversed().map((x) => [fmtFechaHoraDocumento(x.fecha), fotosDeMedicion(x), detalleMedicion(x), x.autor]), [1.7, 2.3, 3.4, 1.6]);
  }
  if (consentimientos.length) {
    const filas: string[][] = [];
    for (const c of consentimientos.toReversed()) filas.push([fmtFechaHoraDocumento(c.fecha), `${c.titulo}${c.procedimiento ? ` (${c.procedimiento})` : ""}`, c.revocadoEn ? "Revocado" : c.decision === "acepta" ? "Aceptado" : "No aceptado", c.firmante]);
    d.separador().seccion("Consentimientos informados").tabla(["Fecha", "Documento", "Decisión", "Firmó"], filas, [2.1, 3.6, 1, 1.8]);
  }
  await agregarAplicacionesPdf(d, aplicaciones);
  if (fotos.length) {
    d.salto().seccion("Registro fotográfico");
    await agregarFotosPdf(d, fotos);
  }
  const firmados = historia.toReversed().flatMap((h) => [
    [`Folio ${h.folio}`, h.c.huella ?? ""],
    ...h.enmiendas.map((x) => [`Folio ${h.folio}, nota aclaratoria`, x.e.huella ?? ""]),
  ]);
  for (const f of aplicaciones.toReversed()) firmados.push([`Aplicación facial n.º ${f.a.id}`, f.a.huella]);
  if (firmados.length) {
    d.junto(110).seccion("Verificación de las firmas electrónicas").nota("Con este código se comprueba en el sistema que el contenido no cambió después de firmado.");
    d.tabla(["Registro", "Código"], firmados, [1.4, 4]);
  }
  if (p.fechaRetencionMinima) d.nota(`Conservación mínima de esta historia: hasta el ${fmtFechaDocumento(new Date(`${p.fechaRetencionMinima}T12:00:00Z`))}.`);
  return d.terminar(`Documento reservado (Ley 23 de 1981, Ley 1581 de 2012, Ley 2015 de 2020, Resolución 1995 de 1999).`);
}
