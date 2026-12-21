# Propuesta de mejoras — Software Dra. Angélica Gnecco
Centro de medicina estética, dermatología y láser

## 1. Punto de partida
Ya funcionan: agenda por profesional (cuadrícula), portal de citas, recordatorios, historia clínica estructurada y firmada, consentimientos informados con firma, fotos antes y después con cámara, chat de WhatsApp con revisión de asesoras, caja, egresos, honorarios, convenios, paquetes y multisede.

Objetivo: igualar las funciones de Medilink (plan Titanium) y superarlas con herramientas propias de **dermatología**.

## 2. Fases propuestas

### Fase 1 — Ficha dermatológica (prioridad máxima)
- **Mapa corporal**: marcar cada lesión sobre una silueta (frente, espalda, rostro, manos, pies).
- **Registro por lesión**: morfología, color, bordes, tamaño en mm, localización, tiempo de evolución, síntomas.
- **Dermatoscopia**: adjuntar imágenes por lesión con fecha.
- **Seguimiento de lesiones**: comparar la misma lesión en el tiempo (fotos y medidas lado a lado), con alerta de control (por ejemplo, lunares en vigilancia).
- **Fotos antes y después vinculadas a la lesión o al tratamiento**.

### Fase 2 — Biopsias, procedimientos y tratamientos
- **Biopsias y patología**: orden, toma, envío al laboratorio, resultado y alerta cuando un resultado no ha llegado.
- **Procedimientos**: láser, crioterapia, toxina botulínica, rellenos, peelings, con parámetros del equipo, lote del producto y zona por sesión.
- **Consentimiento por procedimiento** con texto específico por tratamiento.
- **Cuidados posteriores** enviados al paciente por WhatsApp.
- **Fórmulas dermatológicas** con plantillas (cremas magistrales, esquemas frecuentes).

### Fase 3 — Presupuestos, paquetes e inventario
- **Presupuestos** de tratamiento con aceptación del paciente y cobro por sesiones.
- **Paquetes** con consumo por sesión (ya existen; se conectan al presupuesto).
- **Inventario y venta de productos** (cosmecéuticos, insumos), exentos de IVA donde aplique, separado de la historia clínica del paciente.
- **Descuento automático de insumos** por procedimiento realizado.

### Fase 4 — Gestión y reportes
- **Reportes descargables en Excel**: ingresos por servicio y profesional, pacientes nuevos, ausentismo, rendimiento de campañas, comisiones.
- **Encuestas de satisfacción** enviadas tras la cita.
- **Tareas automáticas**: seguimientos, cumpleaños, controles vencidos, pacientes sin volver.
- **Email marketing y promociones** segmentados.
- **Evaluación automática de cómo responden las asesoras** en WhatsApp (tiempo de respuesta, tono, cierre de cita).

### Fase 5 — Complementos
- **Telemedicina** (videollamada con enlace para el paciente).
- **Chat interno** del equipo.
- **Asistente de IA** para resumen de la historia, borrador de nota clínica y revisión de consistencia (siempre con revisión de la médica; no diagnostica).
- **Módulos de laboratorio y exámenes**.

## 3. Facturación electrónica (DIAN)
Requiere un proveedor tecnológico autorizado (por ejemplo Alegra, Siigo, Factus). Hay que definir cuál se usa antes de construir la vista de contador con facturación directa.

## 4. Antes de comenzar: decisiones y requisitos
1. **Proveedor de facturación electrónica** (ver punto 3).
2. **Cuenta de WhatsApp Business** (Meta): token y número para envíos reales.
3. **Revisión jurídica** de los textos de consentimiento y de tratamiento de datos.
4. **Lista de procedimientos y productos** de la clínica con precios, para cargar el catálogo.
5. **Datos de la clínica**: NIT, código de prestador y sedes.

## 5. Infraestructura (estado actual)
- Aplicación en AWS Amplify; base de datos PostgreSQL en Supabase (plan gratuito en pruebas).
- **Recomendación antes de operar con pacientes reales**: pasar a un plan de pago de la base de datos (el gratuito se pausa por inactividad y tiene 500 MB), activar copias de seguridad y mover las fotos a almacenamiento de archivos.

## 6. Orden sugerido y estimación
| Fase | Alcance | Esfuerzo estimado |
|---|---|---|
| 1 | Ficha dermatológica y seguimiento de lesiones | 2–3 semanas |
| 2 | Biopsias, procedimientos, fórmulas | 2 semanas |
| 3 | Presupuestos, paquetes, inventario | 2–3 semanas |
| 4 | Reportes, encuestas, tareas, marketing | 2 semanas |
| 5 | Telemedicina, chat interno, IA | 3–4 semanas |

Las estimaciones son aproximadas y se ajustan al validar con la Dra. Angélica el detalle de cada ficha.
