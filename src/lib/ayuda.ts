import type { Permiso } from "./permisos";

export type Pregunta = { tema: string; p: string; r: string; href?: string; ver?: string; permiso?: Permiso };

/** Preguntas frecuentes del equipo. `permiso` la oculta a quien no usa esa parte. */
export const PREGUNTAS: Pregunta[] = [
  { tema: "Citas", p: "¿Cómo doy una cita?", r: "Entra a Agenda y pulsa «Nuevo turno». Elige servicio, profesional y día, toca una hora libre y busca al paciente.", href: "/agenda/nuevo", ver: "Dar una cita", permiso: "agendar" },
  { tema: "Citas", p: "¿Por qué no aparecen horas libres?", r: "El profesional no tiene horario ese día, hay un bloqueo o festivo, o la sala que pide el servicio está ocupada. Prueba otro día o revisa los horarios.", href: "/disponibilidad", ver: "Ver horarios", permiso: "disponibilidad" },
  { tema: "Citas", p: "¿Cómo muevo o cancelo una cita?", r: "En la agenda, abre la cita y elige «Reprogramar» o «Cancelar». La cita anterior queda en el historial y el paciente recibe el aviso si autorizó mensajes.", href: "/agenda?vista=lista", ver: "Ir a la agenda", permiso: "operarAgenda" },
  { tema: "Pacientes", p: "¿Qué datos exige la historia clínica?", r: "Documento, nacimiento, sexo, estado civil, ocupación, dirección, teléfono, aseguradora, tipo de vinculación y responsable. Al abrir la historia, un aviso dice cuáles faltan.", href: "/pacientes", ver: "Ir a pacientes", permiso: "editarPaciente" },
  { tema: "Pacientes", p: "¿Puedo borrar un paciente o una consulta?", r: "No. La ley obliga a conservar la historia clínica. Una consulta firmada se corrige con una nota aclaratoria, que queda debajo del original.", permiso: "pacientes" },
  { tema: "Fotos", p: "¿Por qué no me deja tomar fotos?", r: "Falta la autorización del registro fotográfico. La misma pantalla te lleva a firmarla y después abre la cámara.", href: "/fotos", ver: "Ir a fotos", permiso: "fotos" },
  { tema: "Acceso", p: "¿Cómo lo dejo como una app en el celular o el iPad?", r: "En iPhone o iPad, abre el software en Safari, toca Compartir y «Agregar a inicio». En Android, abre Chrome, toca los tres puntos y «Agregar a la pantalla principal». Entras con el mismo usuario." },
  { tema: "Pacientes", p: "¿Dónde anoto las unidades de toxina o los rellenos?", r: "En la ficha del paciente, «Mapa facial». Toca el rostro donde aplicaste, pon la fecha de retoque y firma. Una semana antes, el paciente recibe un WhatsApp para agendar si aceptó recordatorios.", href: "/mapa-facial", ver: "Ver el mapa", permiso: "consultar" },
  { tema: "Fotos", p: "¿Puedo tomar la foto con el celular y verla en el computador?", r: "Sí. Elige al paciente en el computador, pulsa «Usar mi celular» y apunta al código. La foto aparece sola en la pantalla.", href: "/fotos/practica", ver: "Practicar", permiso: "fotos" },
  { tema: "Pacientes", p: "¿Cómo paso los pacientes que tengo en Excel?", r: "En Pacientes, «Importar de Excel». Trae nombre, documento, celular, saldo a favor, deuda y más. Ves todo antes de guardar.", href: "/pacientes/importar", ver: "Importar", permiso: "configuracion" },
  { tema: "Pacientes", p: "¿Dónde practico sin dañar nada?", r: "En la historia de ejemplo, marcada como «Prueba» en Pacientes. Se edita y se borra completa. Si la borras, puedes crearla de nuevo desde esa misma pantalla.", href: "/historias?q=000000", ver: "Abrir el ejemplo", permiso: "historia" },
  { tema: "Fotos", p: "¿Cómo le mando al paciente su antes y después?", r: "En la ficha del paciente, «Galería», pulsa «Compartir». Crea un video o una imagen con el logo y sin su nombre, y envíalo por WhatsApp. Para publicarlo en redes, el paciente firma antes una autorización aparte.", href: "/pacientes", ver: "Buscar al paciente", permiso: "fotos" },
  { tema: "Pacientes", p: "¿Cómo sé quién dejó de venir?", r: "En «Por recuperar» están los que llevan meses sin volver y no tienen cita, con el mensaje de WhatsApp ya escrito.", href: "/recuperar", ver: "Ver la lista", permiso: "tareas" },
  { tema: "Fotos", p: "¿Cómo mido cuánto aclaró una mancha?", r: "En la ficha del paciente, «Galería», pulsa «Igualar y medir el cambio». El sistema empareja encuadre y luz; rodea la mancha en la foto de antes y verás cuánto se nota ahora. Es una medida de apoyo: la interpretas tú y, si te sirve, la guardas en la historia.", href: "/fotos/practica", ver: "Practicar", permiso: "clinico" },
  { tema: "Fotos", p: "¿Dónde veo el antes y el después?", r: "En la ficha del paciente y dentro del consentimiento del procedimiento. Si hay varias zonas, elige cuál se trató. También sale en «PDF con fotos».", permiso: "fotos" },
  { tema: "Consentimientos", p: "¿Cómo hago un consentimiento?", r: "Abre la ficha del paciente y crea el consentimiento desde ahí: eliges el texto, el paciente lo lee y firma en la pantalla. Si no está en la clínica, le envías el enlace.", href: "/pacientes", ver: "Buscar al paciente", permiso: "consentimientos" },
  { tema: "Consentimientos", p: "El paciente no puede firmar en la clínica, ¿qué hago?", r: "Desde su ficha, envíale el enlace de firma por WhatsApp. Lo firma en su celular y el documento llega solo a la ficha.", permiso: "consentimientos" },
  { tema: "Caja", p: "¿Cómo registro un pago?", r: "En Caja, cobra la atención que aparece en «Por cobrar» o usa «Registrar cobro». Para recibir efectivo la caja debe estar abierta.", href: "/caja", ver: "Ir a caja", permiso: "caja" },
  { tema: "Caja", p: "¿Cómo vendo o recibo una tarjeta de regalo?", r: "En la ficha del paciente, «Resumen financiero». Ahí vendes la tarjeta y la mandas por WhatsApp. Quien la trae: escribe el código en su propia ficha y el valor pasa a su saldo a favor.", href: "/pacientes", ver: "Buscar al paciente", permiso: "caja" },
  { tema: "Caja", p: "Un paciente quedó debiendo, ¿dónde lo anoto?", r: "En Caja, registra el cobro con estado «Pendiente». Lo verás en «Pacientes que deben», donde también recibes abonos.", href: "/deudas", ver: "Ver quién debe", permiso: "caja" },
  { tema: "Caja", p: "¿Por qué no veo cuánto se ha vendido en el mes?", r: "Los totales de la clínica son sólo para la administración. Puedes registrar pagos y ver los cobros de hoy.", permiso: "caja" },
  { tema: "Caja", p: "El cierre no cuadra, ¿qué hago?", r: "Vuelve a contar y revisa que cada pago tenga el medio correcto. Si sigue sin cuadrar, escribe el motivo en observaciones y cierra: la diferencia queda registrada.", permiso: "caja" },
  { tema: "Caja", p: "¿Cómo agrego los servicios y sus precios?", r: "Pega la lista de precios tal como la tengas: la IA arma los servicios y tú revisas antes de guardar. Desde ese momento salen al dar una cita.", href: "/convenios/servicios", ver: "Agregar servicios", permiso: "convenios" },
  { tema: "Facturación", p: "La DIAN rechazó una factura", r: "Abre la factura: arriba está el motivo. Corrige los datos del cliente y vuelve a emitirla.", href: "/factura-electronica?estado=rechazada", ver: "Ver rechazadas", permiso: "emitirFactura" },
  { tema: "WhatsApp", p: "El asistente dejó de responder", r: "Revisa la conexión. Si dice «Desconectado», vuelve a escanear el código QR con el celular del número de la clínica.", href: "/chat/conexion", ver: "Ver conexión", permiso: "configuracion" },
  { tema: "WhatsApp", p: "¿Cómo atiendo yo una conversación?", r: "Ábrela en Chat y pulsa «Tomar». El asistente se calla hasta que se la devuelvas.", href: "/chat", ver: "Ir al chat", permiso: "chat" },
  { tema: "Agente de IA", p: "¿Qué puedo pedirle al Agente de IA?", r: "Citas, horas libres, confirmar o cancelar, saber quién debe, crear tareas y preparar mensajes de WhatsApp. Escríbele como a una persona: «agenda a Laura para el viernes a las 3». Antes de guardar algo te lo muestra para que lo confirmes. No da consejos médicos." },
  { tema: "Consulta", p: "¿Puedo usar la IA para escribir la historia?", r: "Sí, como borrador. Ordena lo que dictas, pero no diagnostica: tú revisas, corriges y firmas.", permiso: "consultar" },
  { tema: "Consulta", p: "Necesito ver la historia de alguien que no es mi paciente", r: "Puedes abrirla por emergencia. Te pide un motivo y queda en la auditoría.", permiso: "historia" },
  { tema: "Mi cuenta", p: "¿Cómo cambio mi contraseña?", r: "Toca tu nombre, arriba a la derecha, y elige «Editar perfil».", href: "/cuenta", ver: "Editar perfil" },
  { tema: "Mi cuenta", p: "Una compañera olvidó su contraseña", r: "En Usuarios, abre el suyo y escribe una nueva. Sus sesiones abiertas se cierran.", href: "/usuarios", ver: "Ir a usuarios", permiso: "usuarios" },
  { tema: "Informes", p: "¿Cómo le llega a la doctora el informe del mes?", r: "En Informe mensual escribe su correo y el día de envío. Lleva cuánto se generó y cuántos pacientes se atendieron, sin nombres de pacientes.", href: "/informe-mensual", ver: "Ir a informe mensual", permiso: "verIngresos" },
];

export const TIPOS_SOPORTE = [
  { v: "error", l: "Algo no funciona" },
  { v: "duda", l: "No sé cómo hacer algo" },
  { v: "idea", l: "Tengo una idea" },
] as const;
