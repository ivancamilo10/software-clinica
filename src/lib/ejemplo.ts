/**
 * Historia clínica de EJEMPLO, para mostrar y practicar: una paciente inventada con identificación completa, tres
 * evoluciones, consentimientos, mapa facial y fotos ilustradas. Queda marcada como de prueba: se edita y se borra completa.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { asc, eq, like, sql } from "drizzle-orm";
import { db, schema as x } from "@/db";
import { fmtFecha, sumarDias, hoyISO } from "./fechas";
import { ZONAS_FACIALES, type Contenido } from "./mapa-facial";
import { huellaAplicacion, huellaConsentimiento, huellaFoto } from "./huellas";
import { renderizarTexto } from "./consentimiento-texto";
import { firmaEjemplo } from "./ejemplo-firma";

/** El paciente de práctica de la clínica. Si ya existe sin consultas, la historia se escribe en él. */
const DOCUMENTO = "000000";
const MARCA = "Se creó la historia de ejemplo";

export const hayEjemplo = async () => (await db.select({ id: x.consultas.id }).from(x.consultas).innerJoin(x.pacientes, eq(x.consultas.pacienteId, x.pacientes.id)).where(eq(x.pacientes.documento, DOCUMENTO)).limit(1)).length > 0;
/** Alguna vez se creó, aunque ya la hayan borrado: así una publicación nueva no la vuelve a poner. */
export const huboEjemplo = async () => (await db.select({ id: x.auditoria.id }).from(x.auditoria).where(like(x.auditoria.detalle, `${MARCA}%`)).limit(1)).length > 0;

/** Devuelve el paciente creado, o por qué no se creó. */
export async function sembrarEjemplo(): Promise<{ id: number } | { error: string }> {
  if (await hayEjemplo()) return { error: "La historia de ejemplo ya existe." };
  const [previo] = await db.select().from(x.pacientes).where(eq(x.pacientes.documento, DOCUMENTO));
  if (previo && !previo.esPrueba) return { error: `El documento ${DOCUMENTO} es de un paciente real.` };
  const [pro] = await db
    .select({ id: x.profesionales.id, nombre: x.profesionales.nombre })
    .from(x.profesionales)
    .innerJoin(x.especialidades, eq(x.especialidades.id, x.profesionales.especialidadId))
    .where(eq(x.profesionales.activo, true))
    .orderBy(sql`${x.especialidades.nombre} = 'Dermatología' desc`, asc(x.profesionales.id))
    .limit(1);
  if (!pro) return { error: "Falta un profesional activo." };
  const [[org], plantillas] = await Promise.all([db.select().from(x.organizacion).limit(1), db.select().from(x.plantillasConsentimiento)]);
  const clinica = org?.nombre ?? "Consulta";
  const dia = (d: number, hora: string) => new Date(`${sumarDias(hoyISO(), d)}T${hora}:00-05:00`);
  const primera = dia(-63, "10:00");
  const laser = dia(-56, "15:00");
  const control = dia(-14, "10:30");

  const ficha = {
    nombres: "Paciente",
    apellidos: "de Prueba",
    documento: DOCUMENTO,
    esPrueba: true,
    fechaNacimiento: "1988-04-17",
    sexo: "F",
    estadoCivil: "casado",
    ocupacion: "Docente",
    direccion: "Calle 00 # 00-00",
    municipio: "Barranquilla",
    municipioCodigo: "08001",
    zona: "urbana",
    telefono: "300 000 0000",
    regimen: "particular",
    grupoSanguineo: "O+",
    fototipo: 4,
    alergias: "Ninguna conocida",
    antecedentes: "Dos embarazos. Usó anticonceptivos orales hasta 2024. Madre con melasma. Sin cirugías.",
    emergenciaNombre: "Familiar de Ejemplo",
    emergenciaParentesco: "esposo",
    emergenciaTelefono: "300 000 0001",
  };
  // Lo que ya tenía escrito el paciente de práctica se respeta.
  const faltan = previo && Object.fromEntries(Object.entries(ficha).filter(([k]) => previo[k as keyof typeof previo] === null));
  const [p] = previo ? await db.update(x.pacientes).set({ ...faltan, archivadoEn: null }).where(eq(x.pacientes.id, previo.id)).returning() : await db.insert(x.pacientes).values(ficha).returning();

  await db.insert(x.consultas).values({
    pacienteId: p.id,
    profesionalId: pro.id,
    fecha: primera,
    firmadaEn: primera,
    motivo: "Manchas en las mejillas",
    acompanante: "Asistió sola",
    enfermedadActual: "Paciente de 38 años con manchas color café en ambas mejillas, de tres años de evolución, que se oscurecen con el sol y el calor. No pican ni duelen. Usa protector solar de forma irregular, una vez al día.",
    antecedentes: "Dos embarazos. Anticonceptivos orales hasta 2024. Madre con melasma. Niega alergias, cirugías y embarazo o lactancia actuales.",
    revisionSistemas: "Niega fiebre, pérdida de peso, dolor articular y otras lesiones en la piel.",
    examenFisico: "Buen estado general. Fototipo IV. Máculas color café claro, de bordes irregulares, simétricas, en las dos regiones malares. Sin descamación, eritema ni signos de infección. Dermatoscopia: red de pigmento acentuada con respeto de los folículos. Luz de Wood: aumento del contraste, patrón epidérmico.",
    presionSistolica: 116,
    presionDiastolica: 74,
    frecuenciaCardiaca: 72,
    frecuenciaRespiratoria: 16,
    temperatura: "36.5",
    saturacion: 98,
    peso: "62.0",
    talla: 163,
    analisis: "Cuadro compatible con melasma malar de predominio epidérmico, relacionado con exposición solar, antecedente hormonal y familiar. Sin hallazgos de alarma. Por su fototipo hay mayor riesgo de hiperpigmentación después de procedimientos: se prepara la piel antes de cualquier energía.",
    diagnostico: "Cloasma (melasma)",
    codigoCie10: "L81.1",
    tipoDiagnostico: "nuevo",
    finalidad: "diagnostico_tratamiento",
    causaExterna: "enfermedad_general",
    tratamiento: "Fotoprotección estricta y medidas físicas. Se explica que el melasma es crónico y puede reaparecer. Se propone una sesión de láser de baja energía, previo consentimiento.",
    receta: "Protector solar con color, factor 50: aplicar cada mañana y repetir cada tres horas.\nÁcido azelaico al 15 por ciento, gel: una capa fina en las manchas cada noche, durante ocho semanas.",
    recomendaciones: "Usar sombrero y evitar el sol entre las diez y las cuatro. Consultar de inmediato si hay ardor intenso, ampollas o heridas.",
    control: "Control en ocho semanas",
  });

  const firmar = async (tipo: string, nombre: string | null, procedimiento: string | null, fecha: Date) => {
    const t = plantillas.find((q) => q.tipo === tipo && (!nombre || q.nombre === nombre)) ?? plantillas.find((q) => q.tipo === tipo);
    if (!t) throw new Error(`Falta la plantilla de ${tipo}.`);
    const persona = `${p.nombres} ${p.apellidos}`;
    const doc = {
      pacienteId: p.id,
      titulo: t.nombre,
      version: t.version,
      texto: renderizarTexto(t.texto, { paciente: persona, documento: `CC ${DOCUMENTO}`, clinica, procedimiento: procedimiento ?? undefined, fecha: fmtFecha(fecha), profesional: pro.nombre }),
      procedimiento,
      decision: "acepta",
      firmanteNombre: persona,
      firmanteDocumento: DOCUMENTO,
      firmanteRelacion: "paciente",
      parentesco: null,
      firma: firmaEjemplo,
      fecha,
    };
    const [c] = await db.insert(x.consentimientosFirmados).values({ ...doc, tipo, plantillaId: t.id, profesionalId: pro.id, huella: huellaConsentimiento(doc) }).returning({ id: x.consentimientosFirmados.id });
    return c.id;
  };
  await firmar("datos", null, null, primera);
  const autoriza = await firmar("imagenes", null, null, primera);
  await firmar("difusion", null, null, control);
  await firmar("procedimiento", "Consentimiento para láser", "Láser para manchas, mejillas", laser);

  await db.insert(x.consultas).values({
    pacienteId: p.id,
    profesionalId: pro.id,
    fecha: new Date(laser.getTime() + 40 * 60_000),
    firmadaEn: new Date(laser.getTime() + 40 * 60_000),
    motivo: "Sesión de láser para manchas",
    acompanante: "Asistió sola",
    enfermedadActual: "Asiste para la sesión propuesta en la consulta anterior. Sin exposición solar reciente, bronceado, heridas ni infección. Niega embarazo, lactancia y medicamentos que aumenten la sensibilidad a la luz.",
    antecedentes: "Sin cambios desde la consulta anterior.",
    examenFisico: "Buen estado general. Piel íntegra en las dos regiones malares, sin signos de infección. Manchas sin cambios.",
    presionSistolica: 118,
    presionDiastolica: 76,
    frecuenciaCardiaca: 74,
    frecuenciaRespiratoria: 16,
    temperatura: "36.5",
    saturacion: 98,
    analisis: "Apta para el procedimiento. Consentimiento informado firmado antes de iniciar y fotografías previas tomadas.",
    diagnostico: "Cloasma (melasma)",
    codigoCie10: "L81.1",
    tipoDiagnostico: "repetido",
    finalidad: "diagnostico_tratamiento",
    causaExterna: "enfermedad_general",
    tratamiento: "Láser de baja energía en las dos mejillas, una sesión, con protección ocular de la paciente y del equipo. Enrojecimiento leve inmediato, esperado. Sin complicaciones. Sale en buenas condiciones.",
    recomendaciones: "Compresas frías, crema hidratante y protector solar. No retirar costras. Consultar de inmediato si hay ampollas, dolor intenso, secreción o fiebre.",
    control: "Control en seis semanas",
  });

  const archivo = (n: string) => readFileSync(join(process.cwd(), "scripts", "ejemplo", `${n}.jpg`)).toString("base64");
  const fotos: number[] = [];
  for (const [tipo, fecha] of [["antes", laser], ["despues", control]] as const) {
    const datos = archivo(tipo);
    const cuando = new Date(fecha.getTime() - 5 * 60_000);
    const [f] = await db.insert(x.fotosPaciente).values({ pacienteId: p.id, tipo, zona: "Mejillas", nota: "Ilustración de ejemplo, no es una persona real.", mime: "image/jpeg", datos, miniatura: archivo(`${tipo}Mini`), bytes: Buffer.from(datos, "base64").length, consentimientoId: autoriza, fecha: cuando, huella: huellaFoto(p.id, datos, cuando) }).returning({ id: x.fotosPaciente.id });
    fotos.push(f.id);
  }
  await db.insert(x.casosVitrina).values({ pacienteId: p.id, antesId: fotos[0], despuesId: fotos[1], titulo: "Láser para manchas (ilustración)" });

  await db.insert(x.consultas).values({
    pacienteId: p.id,
    profesionalId: pro.id,
    fecha: control,
    firmadaEn: control,
    motivo: "Control de manchas después del láser",
    acompanante: "Asistió sola",
    enfermedadActual: "Control a las seis semanas de una sesión de láser en las mejillas. Refiere enrojecimiento leve durante dos días, sin ampollas ni heridas. Usa el protector solar cada tres horas y el gel cada noche. Nota las manchas más claras.",
    antecedentes: "Sin cambios desde la consulta anterior.",
    examenFisico: "Buen estado general. Disminución visible del pigmento en las dos regiones malares frente a la foto inicial. Sin eritema, cicatriz ni hiperpigmentación posterior al procedimiento.",
    presionSistolica: 114,
    presionDiastolica: 72,
    frecuenciaCardiaca: 70,
    frecuenciaRespiratoria: 16,
    temperatura: "36.4",
    saturacion: 98,
    peso: "61.8",
    talla: 163,
    analisis: "Buena respuesta y buena tolerancia. Persiste pigmento residual leve. No se justifica otra sesión por ahora; se mantiene el tratamiento tópico y la fotoprotección.",
    evolucion: "Mejoría clínica respecto al registro fotográfico previo.",
    diagnostico: "Cloasma (melasma)",
    codigoCie10: "L81.1",
    tipoDiagnostico: "repetido",
    finalidad: "control",
    causaExterna: "enfermedad_general",
    tratamiento: "Continuar fotoprotección y ácido azelaico ocho semanas más.",
    receta: "Protector solar con color, factor 50: aplicar cada mañana y repetir cada tres horas.\nÁcido azelaico al 15 por ciento, gel: una capa fina cada noche, durante ocho semanas.",
    recomendaciones: "Consultar si las manchas se oscurecen de nuevo o aparece irritación.",
    control: "Control en tres meses",
  });

  // Mapa facial: una aplicación hace casi cuatro meses, con retoque cercano. Cantidades inventadas para mostrar la pantalla, no son una guía de dosis.
  const [medico] = await db.select({ registro: x.profesionales.registro }).from(x.profesionales).where(eq(x.profesionales.id, pro.id));
  const [usuario] = await db.select({ id: x.usuarios.id }).from(x.usuarios).where(eq(x.usuarios.profesionalId, pro.id)).limit(1);
  if (usuario) {
    const punto = (zona: string, i: number, producto: number, c: number) => {
      const [a, b, z, ...n] = ZONAS_FACIALES.find((q) => q.k === zona)!.en[i];
      return { x: a, y: b, z, n: n as [number, number, number], p: producto, c, zona };
    };
    const contenido = JSON.stringify({
      productos: [
        { tipo: "toxina", nombre: "Toxina botulínica 100 U (ejemplo)", lote: "EJ-001", venceEn: sumarDias(hoyISO(), 300) },
        { tipo: "relleno", nombre: "Ácido hialurónico 1 ml (ejemplo)", lote: "EJ-002", venceEn: sumarDias(hoyISO(), 400) },
      ],
      puntos: [
        ...[0, 1, 2].map((i) => punto("frente", i, 0, 2)),
        ...[0, 1, 2].map((i) => punto("entrecejo", i, 0, 4)),
        ...["patas_gallo_der", "patas_gallo_izq"].map((z) => punto(z, 0, 0, 6)),
        ...["pomulo_der", "pomulo_izq"].map((z) => punto(z, 0, 1, 0.3)),
        punto("labio_inf", 0, 1, 0.2),
      ],
      nota: "Registro de ejemplo. Sin reacciones inmediatas.",
    } satisfies Contenido);
    const datos = { pacienteId: p.id, profesionalId: pro.id, autorNombre: pro.nombre, autorRegistro: medico?.registro ?? "Ejemplo, sin registro", fecha: dia(-112, "11:00"), contenido };
    const [ap] = await db.insert(x.aplicacionesFaciales).values({ ...datos, clave: randomUUID(), registradaPor: usuario.id, huella: huellaAplicacion(datos) }).returning({ id: x.aplicacionesFaciales.id });
    await db.insert(x.retoques).values({ aplicacionId: ap.id, pacienteId: p.id, fecha: sumarDias(hoyISO(), 9) });
  }
  await db.insert(x.auditoria).values({ usuario: "Sistema", accion: "configuracion", pacienteId: p.id, detalle: `${MARCA} (${DOCUMENTO})` });
  return { id: p.id };
}
