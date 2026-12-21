/**
 * Matriz de permisos por rol (control de acceso basado en roles, RBAC).
 * Se usa en el servidor para autorizar y en el cliente sólo para ocultar menús.
 */
export const ROLES = ["admin", "medico", "recepcion", "contador"] as const;
export type Rol = (typeof ROLES)[number];

export const ROL_LABEL: Record<Rol, string> = {
  admin: "Administrador",
  medico: "Médico",
  recepcion: "Recepción",
  contador: "Contador",
};

const MATRIZ = {
  panel: ["admin", "medico", "recepcion", "contador"],
  agenda: ["admin", "medico", "recepcion"], // ver agenda y cambiar estados
  agendar: ["admin", "recepcion"], // crear turnos
  recordatorios: ["admin", "recepcion"], // cola de recordatorios y enlace al portal de reservas
  disponibilidad: ["admin", "recepcion"], // horarios de atención, licencias, feriados y cierres
  pacientes: ["admin", "medico", "recepcion"], // datos administrativos
  editarPaciente: ["admin", "recepcion", "medico"],
  historia: ["admin", "medico"], // pedir acceso a la HC: el médico tratante entra directo; el resto, por emergencia
  auditoria: ["admin"], // registro de auditoría e integridad de la HC
  fotos: ["admin", "medico", "recepcion"], // tomar y ver fotos antes/después (exige consentimiento fotográfico firmado)
  chat: ["admin", "recepcion"], // bandeja de WhatsApp: responder a los pacientes
  revisionChat: ["admin"], // leer todas las conversaciones y evaluar a las asesoras
  consentimientos: ["admin", "medico", "recepcion"], // firmar y consultar consentimientos de un paciente (no contienen datos clínicos)
  plantillas: ["admin"], // redactar los textos de consentimiento
  presupuestos: ["admin", "medico", "recepcion"], // armar y presentar presupuestos de tratamiento (cobrar exige el permiso de caja)
  inventario: ["admin", "recepcion", "contador"], // productos, existencias y ventas de mostrador (separado de las historias)
  tareas: ["admin", "medico", "recepcion"], // pendientes calculados solos: cumpleaños, seguimientos, saldos, controles vencidos
  encuestas: ["admin"], // resultados de satisfacción
  consultar: ["medico"], // escribir evoluciones (sólo el médico, con su nombre)
  caja: ["admin", "recepcion", "contador"],
  packs: ["admin", "recepcion", "contador"], // paquetes de sesiones: vender, agendar en serie, seguimiento
  egresos: ["admin", "recepcion", "contador"], // registrar gastos (en efectivo salen de la caja)
  verEsperado: ["admin", "contador"], // ver el efectivo esperado antes de contar (recepción hace arqueo "ciego")
  convenios: ["admin", "contador"], // aseguradoras, planes, nomenclador y tarifas
  facturacion: ["admin", "contador"], // facturas a EPS, radicación, pagos y glosas, RIPS
  honorarios: ["admin", "contador"], // liquidación y pago de honorarios médicos
  exportar: ["admin", "contador"], // descargar reportes para Excel
  profesionales: ["admin"],
  usuarios: ["admin"],
  organizacion: ["admin"], // datos de la empresa, sedes y especialidades
} as const satisfies Record<string, readonly Rol[]>;

export type Permiso = keyof typeof MATRIZ;

export function puede(rol: Rol, permiso: Permiso) {
  return (MATRIZ[permiso] as readonly Rol[]).includes(rol);
}

/** El administrador trabaja en todas las sedes; el resto, sólo en las que tiene asignadas. */
export const veTodasLasSedes = (rol: Rol) => rol === "admin";
