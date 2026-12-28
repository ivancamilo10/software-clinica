import type { Modulo } from "./plan";

/**
 * Matriz de permisos por rol (control de acceso basado en roles, RBAC).
 * Se usa en el servidor para autorizar y en el cliente sólo para ocultar menús.
 */
export const ROLES = ["admin", "medico", "recepcion", "contador", "auditor"] as const;
export type Rol = (typeof ROLES)[number];

export const ROL_LABEL: Record<Rol, string> = {
  admin: "Administrador",
  medico: "Profesional clínico",
  recepcion: "Asesora / recepción",
  contador: "Facturación",
  auditor: "Auditor (sólo lectura)",
};

const MATRIZ = {
  panel: ["admin", "medico", "recepcion", "contador", "auditor"],
  agenda: ["admin", "medico", "recepcion", "auditor"], // ver la agenda
  operarAgenda: ["admin", "medico", "recepcion"], // cambiar el estado de una cita
  agendar: ["admin", "recepcion"], // crear turnos
  urgencias: ["admin"], // atender fuera de horario, en festivo o con la agenda cerrada: lo decide la doctora
  recordatorios: ["admin", "recepcion"], // cola de recordatorios y enlace al portal de reservas
  disponibilidad: ["admin", "recepcion"], // horarios de atención, licencias, feriados y cierres
  pacientes: ["admin", "medico", "recepcion", "auditor"], // ver datos administrativos
  editarPaciente: ["admin", "recepcion", "medico"],
  historia: ["admin", "medico", "auditor"], // administración clínica y médicos tratantes; otros accesos quedan auditados como emergencia
  clinico: ["admin", "medico"], // registrar en las fichas clínicas (lesiones, biopsias), siempre con acceso a la historia
  auditoria: ["admin", "auditor"], // registro de auditoría e integridad de la HC
  fotos: ["admin", "medico", "recepcion"], // tomar y ver fotos antes/después (exige consentimiento fotográfico firmado)
  resultados: ["admin", "medico"], // el antes y después de todos sus pacientes en un solo PDF
  chat: ["admin", "recepcion"], // bandeja de WhatsApp: responder a los pacientes
  revisionChat: ["admin"], // leer todas las conversaciones y evaluar a las asesoras
  verConsentimientos: ["admin", "medico", "recepcion", "auditor"], // consultar y descargar consentimientos
  consentimientos: ["admin", "medico", "recepcion"], // firmar y consultar consentimientos de un paciente (no contienen datos clínicos)
  plantillas: ["admin"], // redactar los textos de consentimiento
  presupuestos: ["admin", "medico", "recepcion"], // armar y presentar presupuestos de tratamiento (cobrar exige el permiso de caja)
  inventario: ["admin", "recepcion", "contador"], // productos, existencias y ventas de mostrador (separado de las historias)
  tareas: ["admin", "medico", "recepcion"], // pendientes calculados solos: cumpleaños, seguimientos, saldos, controles vencidos
  encuestas: ["admin"], // resultados de satisfacción
  consultar: ["admin", "medico"], // escribir evoluciones: además exige ficha de profesional (ver `atiende`)
  caja: ["admin", "recepcion", "contador"],
  packs: ["admin", "recepcion", "contador"], // paquetes de sesiones: vender, agendar en serie, seguimiento
  egresos: ["admin", "recepcion", "contador"], // registrar gastos (en efectivo salen de la caja)
  verIngresos: ["admin"], // cuánto genera la clínica: totales, gráficos, reportes de dinero e informe mensual
  verEsperado: ["admin", "contador"], // ver el efectivo esperado antes de contar (recepción hace arqueo "ciego")
  tarifas: ["admin", "contador"], // servicios y precios particulares
  rips: ["admin", "contador"], // exportación clínica RIPS, independiente de convenios
  convenios: [], // no hay convenios activos; se conservan los registros históricos
  facturacion: [], // facturación a terceros deshabilitada; se conservan los registros históricos
  honorarios: ["admin", "contador"], // liquidación y pago de honorarios médicos
  exportar: ["admin", "contador"], // descargar reportes para Excel
  facturaElectronica: ["admin", "contador", "recepcion", "auditor"], // ver facturas electrónicas
  emitirFactura: ["admin", "contador", "recepcion"], // crear, emitir y reenviar
  indicadores: ["admin", "contador", "medico", "auditor"],
  supervision: ["admin", "auditor"], // tablero de calidad del chat
  gestionarSupervision: ["admin"], // analizar, atender alertas, generar resúmenes
  salas: ["admin", "recepcion"], // consultorios y catálogo de servicios
  configuracion: ["admin"], // recordatorios, asistente, presupuesto, datos fiscales
  guia: ["admin", "medico", "recepcion", "contador", "auditor"],
  profesionales: ["admin"],
  usuarios: ["admin"],
  organizacion: ["admin"], // datos de la empresa, sedes y especialidades
} as const satisfies Record<string, readonly Rol[]>;

export type Permiso = keyof typeof MATRIZ;

export function puede(rol: Rol, permiso: Permiso) {
  return (MATRIZ[permiso] as readonly Rol[]).includes(rol);
}

type ConFicha = { rol: Rol; profesionalId: number | null };

/** Puede atender y firmar: rol clínico o administración, siempre con su propia ficha de profesional. */
export const atiende = (u: ConFicha) => puede(u.rol, "consultar") && u.profesionalId !== null;

/** Quien administra y además atiende (la Dra.) tiene los dos perfiles en una sola cuenta. */
export const nombreRol = (u: ConFicha) => (u.rol === "admin" && atiende(u) ? "Administración y consulta" : ROL_LABEL[u.rol]);

/** El administrador y el auditor ven todas las sedes; el resto, sólo en las que tiene asignadas. */
export const veTodasLasSedes = (rol: Rol) => rol === "admin" || rol === "auditor";

/** Módulo del plan al que pertenece cada permiso (los demás están en todos los planes). */
export const MODULO_DE: Partial<Record<Permiso, Modulo>> = {
  chat: "whatsapp",
  revisionChat: "whatsapp",
  supervision: "supervision",
  gestionarSupervision: "supervision",
};
