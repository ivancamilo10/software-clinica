# Capacitación: cómo funciona un software de gestión para clínicas

Esta guía explica **el negocio** (cómo trabaja una clínica o consultorio) y **cómo lo resuelve este software**, módulo por módulo. Léela en orden: cada paso se apoya en el anterior.

---

## 1. El problema que resuelve el software

Un consultorio sin sistema suele trabajar con agendas de papel, fichas en carpetas, cobros en una libreta y recordatorios por WhatsApp a mano. Esto genera:

- **Turnos superpuestos** o huecos en la agenda.
- **Pacientes que no vienen** (*ausentismo* o *no-show*): entre el 10 % y el 30 % de los turnos se pierden.
- **Historias clínicas incompletas o ilegibles**, que son un riesgo legal y clínico.
- **Plata que no se cobra**: consultas atendidas que nunca se registraron.
- **Cero datos** para decidir: ¿qué médico tiene más demanda?, ¿a qué hora se llena la sala?

El software ordena todo alrededor de un ciclo muy simple:

```
 Paciente pide turno → se confirma → llega (sala de espera) → el médico lo atiende
       → registra la consulta en la historia clínica → se cobra → se analiza
```

Cada módulo del sistema es un paso de ese ciclo.

---

## 2. Los actores (roles)

| Rol | Qué hace en el sistema |
|---|---|
| **Recepción / secretaría** | Registra pacientes, da y confirma turnos, marca llegadas, cobra. |
| **Profesional (médico)** | Ve su agenda, atiende, escribe la evolución, receta. |
| **Administrador / dueño** | Gestiona profesionales, revisa caja y estadísticas. |
| **Paciente** | (Fase futura) pide turnos online y recibe recordatorios. |

> Regla de oro: **la recepción no lee la historia clínica** y el médico no toca la caja. El sistema lo aplica con usuarios y roles (ver secciones 8.9 y 8.13).

---

## 3. Módulo Pacientes (admisión)

Es la **ficha administrativa** del paciente. Se carga una sola vez y se reutiliza siempre.

Datos clave y por qué importan:

- **Tipo y número de documento** → identifican al paciente de forma única (en la base hay una restricción `unique`, así no se duplican fichas).
- **Fecha de nacimiento** → la edad cambia la interpretación clínica (dosis pediátricas, valores normales).
- **Aseguradora / EPS / prepagada y N.º de afiliado** → define quién paga y cuánto (cuota moderadora vs. consulta particular).
- **Alergias** → dato de seguridad del paciente: en el sistema se muestran **en rojo** en la ficha y al escribir una consulta.
- **Antecedentes personales y familiares** → contexto permanente (HTA, diabetes en la familia, cirugías).
- **Grupo sanguíneo**.

En el código: `src/db/schema.ts` → tabla `pacientes`; pantallas en `src/app/(app)/pacientes/`.

---

## 4. Módulo Agenda (turnos / citas)

Es el corazón operativo. Conceptos que tienes que dominar:

### 4.1 Turno
Un bloque de tiempo de **un profesional** reservado para **un paciente**: inicio + duración + motivo.

### 4.2 Duración del turno
Cada profesional tiene una duración típica (20 min medicina general, 30 min especialista). En el sistema está en `profesionales.duracion_turno`.

### 4.3 Regla de no-superposición
**Un profesional no puede tener dos turnos que se pisen.** El sistema lo valida en el servidor antes de guardar (`crearTurno` en `src/lib/actions.ts`):

```
existe otro turno del mismo profesional, no cancelado, tal que
  turno.inicio < nuevo.fin  Y  turno.fin > nuevo.inicio   → rechazar
```

Esta es la fórmula clásica de "intervalos que se solapan"; apréndela, se usa en cualquier sistema de reservas.

### 4.4 Estados del turno (máquina de estados)

```
 pendiente ──► confirmado ──► en_sala ──► atendido
     │              │
     ├──► cancelado ◄┤
     └──► ausente  ◄─┘
```

| Estado | Significado | Quién lo cambia |
|---|---|---|
| `pendiente` | Reservado, sin confirmar | Recepción al crear |
| `confirmado` | El paciente confirmó (llamada/WhatsApp) | Recepción |
| `en_sala` | Llegó y espera | Recepción ("Llegó") |
| `atendido` | Se registró la consulta | Automático al guardar la consulta |
| `ausente` | No vino (*no-show*) | Recepción |
| `cancelado` | Se liberó el horario | Recepción |

¿Por qué tanto detalle? Porque con estos estados se miden **indicadores**: tasa de asistencia, tiempo de espera, ocupación. El Panel muestra la **asistencia de los últimos 30 días** = atendidos / (atendidos + ausentes).

### 4.5 Sala de espera
La lista de turnos `en_sala` del día. El médico ve quién está esperando y pulsa **Atender**.

---

## 5. Módulo Historia clínica

La historia clínica es **el documento médico-legal** del paciente. Características que la ley exige en casi todos los países (en Colombia: Resolución 1995 de 1999; en Argentina: Ley 26.529; en México: NOM-004-SSA3-2012):

1. **Integral**: incluye todo lo relevante del paciente.
2. **Secuencial**: las anotaciones van en orden cronológico.
3. **Inalterable**: una evolución guardada **no se edita ni se borra**; si hay un error se agrega una nota aclaratoria. (Por eso el sistema no tiene botón "editar consulta").
4. **Identificada**: cada registro dice quién lo escribió y cuándo.
5. **Confidencial**: sólo personal autorizado puede leerla.
6. **Conservación**: se guarda muchos años (el sistema calcula 20 años desde la última atención).

### 5.1 Evolución en formato SOAP
Cada consulta se escribe con la estructura SOAP, estándar en medicina:

| Letra | Qué es | Ejemplo |
|---|---|---|
| **S** – Subjetivo | Lo que cuenta el paciente (anamnesis) | "Dolor de cabeza hace 3 días" |
| **O** – Objetivo | Lo que mide/observa el médico: examen físico y **signos vitales** | PA 145/92, FC 80 |
| **A** – Análisis | Diagnóstico, codificado con **CIE-10** | I10 Hipertensión esencial |
| **P** – Plan | Tratamiento, indicaciones, exámenes, receta | Losartán 50 mg c/12 h |

### 5.2 Signos vitales
Presión arterial (sistólica/diastólica, mmHg), frecuencia cardíaca (lpm), temperatura (°C), saturación de oxígeno (SpO₂ %), peso (kg), talla (cm) → con peso y talla se calcula el **IMC = peso / talla²**. La ficha del paciente grafica su evolución en el tiempo (las tarjetas con ondas, inspiradas en el diseño "My Heart").

### 5.3 CIE-10
La *Clasificación Internacional de Enfermedades* de la OMS: cada diagnóstico tiene un código (letra + 2 dígitos + decimal opcional, ej. `J06.9`). Sirve para estadísticas, para facturar a las aseguradoras y para reportes obligatorios (RIPS en Colombia). El sistema valida el formato.

---

## 6. Módulo Caja (facturación y cobros)

- **Consulta particular**: el paciente paga el valor completo.
- **Con aseguradora**: el paciente paga una **cuota moderadora / copago** y el resto se factura a la EPS u obra social.
- **Estados del pago**: `pendiente` (atendido pero no cobrado) → `pagado`. La pantalla Caja muestra lo cobrado del mes, lo pendiente y el desglose por método (efectivo, tarjeta, transferencia, aseguradora).
- Indicador clave: **pendiente de cobro**. Una clínica sana lo mantiene cerca de cero.

> Facturación electrónica oficial (DIAN en Colombia, AFIP/ARCA en Argentina, SAT en México) es un módulo aparte que se integra con un proveedor autorizado. Está en el roadmap.

---

## 7. Módulo Profesionales

Alta de médicos con especialidad, registro médico (matrícula) y duración de turno. Se pueden **desactivar** (no se borran, porque sus consultas pasadas deben seguir identificadas — principio de la historia clínica).

---

## 8. Cómo está construido el software

### 8.1 Tecnologías

| Capa | Tecnología | Por qué |
|---|---|---|
| Framework | **Next.js 16** (App Router) + React 19 + TypeScript | Front y back en un solo proyecto; se publica en Netlify con su runtime oficial de Next.js. |
| Estilos | **Tailwind CSS 4** | El sistema de diseño (colores, sombras, radios) vive en `src/app/globals.css`. |
| Base de datos | **PostgreSQL en Neon** | Postgres serverless, plan gratis, misma región (Ohio) que las funciones de Netlify. |
| ORM | **Drizzle ORM** | Esquema en TypeScript, migraciones SQL versionadas. |
| BD local | **PGlite** | Postgres que corre dentro de Node: desarrollas sin instalar nada. |
| Validación | **Zod** | Valida cada formulario en el servidor. |
| Íconos | **lucide-react** | Íconos de trazo fino como los del diseño. |

### 8.2 Estructura de carpetas

```
src/
  app/
    (app)/              ← todas las pantallas con la barra lateral
      page.tsx          ← Panel
      agenda/           ← agenda del día y nuevo turno
      pacientes/        ← lista, ficha, editar, nueva consulta
      historias/        ← buscador de evoluciones
      profesionales/
      caja/
    globals.css         ← sistema de diseño
  components/           ← UI reutilizable (tarjetas, gráficos, formularios)
  db/
    schema.ts           ← tablas (la "verdad" del modelo de datos)
    index.ts            ← conexión: Neon o PGlite
  lib/
    queries.ts          ← LECTURAS a la base (solo servidor)
    actions.ts          ← ESCRITURAS (Server Actions) + validaciones
    fechas.ts           ← zona horaria, formatos de fecha y moneda
drizzle/                ← migraciones SQL generadas
scripts/                ← migrate.ts y seed.ts (datos de ejemplo)
```

### 8.3 Flujo de una petición
1. El usuario abre `/agenda` → el **Server Component** `agenda/page.tsx` llama a `getAgenda()` en `queries.ts`.
2. `getAgenda()` consulta Postgres con Drizzle y devuelve los turnos.
3. La página se renderiza en el servidor y llega como HTML al navegador.
4. Al pulsar "Llegó", el formulario llama a la **Server Action** `cambiarEstadoTurno` → actualiza la fila → `revalidatePath` refresca la pantalla.

No hay API REST separada: las Server Actions cumplen ese rol de forma segura y tipada.

### 8.4 Modelo de datos (relaciones)

```
organizacion (1 fila)
sedes 1 ──< turnos, pagos                       ← lo operativo pertenece a una sede
especialidades 1 ──< profesionales
profesionales >──< sedes   (profesional_sedes)   ← un médico atiende en varias sedes
usuarios      >──< sedes   (usuario_sedes)       ← a qué sedes puede entrar cada usuario
profesionales 1 ──< turnos >── 1 pacientes       ← pacientes compartidos por toda la organización
                      └──< consultas (opcional: una consulta puede venir de un turno)
pacientes 1 ──< pagos (opcional: ligado a un turno)
```

### 8.5 Multiclínica: organización y sedes (Paso 3)

Una **organización** (la empresa) puede tener varias **sedes** (clínicas físicas). La pregunta de diseño es: ¿qué se comparte y qué es de cada sede?

| Se comparte en toda la organización | Pertenece a una sede |
|---|---|
| Pacientes y su historia clínica (continuidad de atención: el paciente que va a otra sede no "empieza de cero") | Turnos (agenda) |
| Profesionales y especialidades (un médico puede atender en varias sedes) | Caja (cobros) |
| Usuarios | Indicadores del panel |

**Sede activa.** Cada usuario trabaja "dentro" de una sede, elegida en la píldora del encabezado. Agenda, caja y panel muestran sólo esa sede, y lo que se crea (un turno, un cobro) queda en esa sede. La elección se guarda en una cookie, pero es sólo una preferencia: el servidor vuelve a comprobar en cada página y acción que el usuario tenga acceso a esa sede (`src/lib/sede.ts`).

**Quién ve qué sedes.** El administrador ve todas. Médicos, recepción y contador sólo las que tienen asignadas en **Usuarios**. Un usuario sin sedes ve un aviso en lugar de la agenda.

**Reglas que aplica el sistema:**
- Sólo se puede dar un turno con un profesional que **atiende en esa sede** (se asigna en Profesionales → Sedes).
- Un profesional **no puede tener dos turnos superpuestos, aunque sean en sedes distintas**: no puede estar en dos lugares a la vez.
- No se puede desactivar la última sede activa.
- Las especialidades salen de un **catálogo** (Organización y sedes), no se escriben a mano: así no hay "Cardiologia" y "Cardiología" como dos distintas, y los reportes por especialidad cuadran.

**Rol Contador.** Ve el panel y la caja de sus sedes. No ve la agenda, los pacientes ni la historia clínica (principio de mínimo privilegio).

**Migración de datos existentes.** Al actualizar, todo lo que ya existía pasó a una "Sede principal", y el texto de especialidad de cada profesional se convirtió en el catálogo (`drizzle/0003_multiclinica.sql`). Es el patrón típico: columna nueva opcional → rellenar → volverla obligatoria.

### 8.6 Disponibilidad: horarios, bloqueos y sobreturnos (Paso 4)

Una agenda real no acepta "cualquier hora": los turnos salen de la **disponibilidad** del profesional.

**Horario de atención** (pantalla *Disponibilidad*): bloques semanales por profesional y sede, p. ej. *Dra. Salem, Sede Centro, lunes 08:00–12:00 y 14:00–17:00*. Un día puede tener varios bloques (el hueco del almuerzo queda fuera). El sistema **no deja cruzar** bloques del mismo profesional el mismo día, ni siquiera en sedes distintas.

**Huecos (slots).** Cada bloque se parte en turnos de la duración del profesional (20, 30, 45 min…). Al dar un turno, recepción elige profesional y día y ve los huecos: libres, ocupados (tachados) y pasados. Esto es *agenda por huecos*, el modelo más usado en consulta externa; la alternativa, *agenda por orden de llegada*, sólo reparte números.

**Bloqueos** (días sin atención):
| Tipo | Afecta a | Ejemplo |
|---|---|---|
| Feriado | Toda la organización | Festivos nacionales (botón "Cargar festivos de Colombia") |
| Cierre de sede | Una sede | Fumigación, inventario, obras |
| Licencia | Un profesional | Vacaciones, incapacidad, congreso |

Al crear un bloqueo, el sistema **no cancela solo** los turnos ya dados: avisa cuántos hay para que recepción llame a cada paciente y los reprograme. Cancelar automáticamente sin avisar es un error clásico que genera pacientes que llegan a una clínica cerrada.

**Festivos de Colombia** (`src/lib/festivos.ts`): se calculan para cualquier año con la Ley Emiliani: fijos (1 ene, 1 may, 20 jul, 7 ago, 8 dic, 25 dic), trasladables al lunes (Reyes, San José, San Pedro, Asunción, Raza, Todos los Santos, Cartagena) y móviles según la Pascua (Jueves y Viernes Santo, Ascensión, Corpus, Sagrado Corazón).

**Sobreturno.** Turno extra encima de uno ocupado (una urgencia, un control rápido). Debe ser excepcional: cada profesional tiene un **cupo diario** (por defecto 2). Se marca en la agenda como SOBRETURNO, porque desordena los tiempos del médico.

**Reglas al reservar** (`validarTurno` en `src/lib/disponibilidad.ts`), en orden:
1. El día no está bloqueado.
2. El turno cae completo dentro de un bloque del profesional **en esa sede**.
3. No se superpone con otro turno del profesional en ninguna sede…
4. …salvo que sea sobreturno y quede cupo.

**Calendario semanal** (Agenda → Semana): franjas blancas = horario de atención; turnos coloreados por estado; días bloqueados rayados. Sirve para ver de un vistazo huecos libres y cuellos de botella.

### 8.7 Convenios, planes y tarifas (Paso 5)

En Colombia casi ningún paciente paga la consulta completa: la paga en parte su **EPS** (o prepagada, o póliza) y el paciente sólo aporta una **cuota moderadora** o un **copago**. La clínica necesita saber, para cada atención, cuánto cobra en caja y cuánto le factura a la aseguradora.

**Las piezas** (pantalla *Convenios y tarifas*, roles administrador y contador):

| Pieza | Qué es | Ejemplo |
|---|---|---|
| Aseguradora | Quien paga parte de la atención (la "obra social" del video) | Sura EPS, Colsanitas Prepagada |
| Plan | Variante del convenio, con su regla de copago | Sura EPS · Subsidiado: paciente paga 10 % |
| Servicio (nomenclador) | Catálogo de lo que se cobra, con código | 890201 Consulta de primera vez por medicina general |
| Tarifa | Precio de un servicio para un plan (o particular) **desde una fecha** | 890202 para Sanitas: $84.000 desde el 1 de enero |

En Colombia los códigos de servicios siguen la **CUPS** (Clasificación Única de Procedimientos en Salud). Los códigos de la semilla son de consultas comunes, y **los precios y cuotas son de ejemplo**: cada clínica carga los suyos y los de sus contratos.

**Cuánto paga cada uno** (`repartir` en `src/lib/copago.ts`):
`paciente = cuota fija + precio × copago %` (nunca más que el precio). El resto lo paga la aseguradora.
Ejemplo: Sura Subsidiado, consulta de $36.000, copago 10 % → paciente $3.600, EPS $32.400.

**Si el plan no cubre un servicio**, no tiene tarifa en ese plan: se cobra como **particular**, y la caja lo avisa ("Particular (Sura EPS · Subsidiado no lo cubre)").

**Vigencias: los precios nunca se sobrescriben.** Un aumento crea una tarifa nueva *desde* una fecha y cierra la anterior el día previo. Así se puede programar hoy el aumento de enero, y una atención de marzo siempre se liquida con el precio de marzo. El botón **Aumento general** sube un % todos los precios de un plan (el ajuste anual) y redondea a $100.

**El cobro en caja** (sección *Por cobrar*):
1. Al dar el turno se elige el **servicio** (viene sugerida la consulta de la especialidad).
2. En caja aparecen los turnos sin cobrar, ya liquidados con el plan del paciente y la tarifa vigente **el día del turno**.
3. Un clic registra dos movimientos: lo que pagó el paciente (*Pagado*) y la parte de la EPS como **cuenta por cobrar** (*Pendiente*, método *Aseguradora*).
4. Esa cuenta por cobrar es la base de la **facturación mensual a cada EPS** (Paso 8), que en Colombia va con factura electrónica y RIPS.

### 8.8 Caja diaria: apertura, arqueo, cierre y egresos (Paso 6)

La caja es donde más se pierde dinero sin que nadie lo note. El ciclo de cada día:

1. **Apertura.** Recepción abre la caja con una **base** en efectivo (p. ej. $200.000 para dar cambio). Hay **una sola caja abierta por sede**: la base de datos lo garantiza con un índice único parcial, incluso si dos personas pulsan a la vez.
2. **Durante el día.** Cada cobro queda ligado a la caja abierta. **Sin caja abierta no se recibe ni se paga en efectivo**; tarjeta y transferencia sí se pueden registrar. Lo que paga una EPS nunca pasa por la caja: llega por banco.
3. **Egresos.** Gastos con categoría (insumos, servicios, arriendo, nómina, honorarios…). Si se pagan **en efectivo**, salen de la caja y el sistema no deja sacar más de lo que debería haber. Un egreso no se borra: se **anula**, y si su caja ya se cerró no se puede tocar.
4. **Arqueo y cierre.** Se cuentan billetes y monedas por denominación. El sistema calcula:
   `efectivo esperado = base + cobros en efectivo − egresos en efectivo`
   y lo compara con lo contado: **cuadra**, **sobrante** o **faltante**. Si no cuadra, hay que escribir qué pasó antes de cerrar.
5. **Reporte de cierre.** Queda guardado tal como se contó (esperado, contado, conteo por denominación, cobros, egresos, quién abrió y quién cerró). Se consulta en *Caja → Cierres anteriores*.

**Arqueo ciego.** Recepción **no ve** el efectivo esperado antes de contar; administrador y contador sí. Quien no sabe cuánto "debería" haber cuenta lo que realmente hay, sin ajustar el número. La diferencia aparece al cerrar.

**Tarjeta y transferencia no se cuentan**: se concilian con el reporte del datáfono y el extracto del banco.

**Resultado del mes** (en la pantalla de Caja): cobrado − egresos. Es una vista de caja (lo que entró y salió), no contabilidad: falta lo que deben las EPS y los honorarios, que llegan en el Paso 8.

### 8.9 Seguridad de la historia clínica (Paso 7)

La HC es un documento **privado, obligatorio y con valor legal** (en Colombia, Resolución 1995 de 1999 y Ley 1581 de 2012 de datos personales). El software tiene que demostrar tres cosas: quién la vio, que nadie la cambió y que sólo la vio quien debía.

**1. Sólo el médico tratante.** Un médico ve la HC de los pacientes que tiene o tuvo en su agenda o que ya atendió. Recepción y contabilidad nunca la ven: ni signos vitales ni antecedentes (las alergias sí, porque son un dato de seguridad). La lista *Historias clínicas* muestra sólo tus pacientes.

**2. "Romper el vidrio" (acceso de emergencia).** Si un médico necesita la HC de un paciente ajeno (urgencia, interconsulta), no se le bloquea la atención: declara el tipo y el motivo, y obtiene acceso por **4 horas**. Queda registrado con nombre, hora y motivo, y la dirección lo revisa en *Auditoría*. Así no se frena la atención, pero se puede revisar después.

**3. Firma e inalterabilidad.** Al guardar una consulta, **la base de datos** la firma: fecha de firma y una **huella SHA-256** de todo su contenido. Desde ese momento:
- La base **rechaza cualquier modificación** (un trigger), venga del sistema o de alguien con acceso directo.
- Si alguien igual la altera desactivando protecciones, la huella deja de coincidir y la consulta aparece marcada **"¡Alterada!"** y en el contador de integridad de *Auditoría*.

**4. Enmiendas.** Si el médico se equivocó (una dosis mal digitada), no se edita la consulta: se agrega una **enmienda** con motivo, fecha y autor, que se muestra debajo del original. Sólo puede enmendar quien firmó. Esta es la práctica legal: el error queda visible junto a su corrección.

**5. Registro de auditoría.** Guarda inicios de sesión (también los fallidos), cada HC abierta (una vez cada 10 min por usuario y paciente, para no llenarlo), consultas firmadas, enmiendas, accesos de emergencia y accesos denegados, con IP. Es **de sólo agregar**: la base no permite UPDATE ni DELETE en esa tabla.

> **Ahora sí es viable poner datos reales**, siempre que además: uses HTTPS (Netlify lo trae), cambies todas las contraseñas de demostración, hagas copias de seguridad (Neon las tiene) y firmes con tu proveedor el acuerdo de tratamiento de datos.

### 8.10 Facturación a EPS, RIPS y honorarios (Paso 8)

**El ciclo de la plata de las EPS.** Cuando un paciente con EPS se atiende, la clínica cobra en caja sólo su parte (cuota moderadora o copago). El resto queda como **cuenta por cobrar** a la EPS y se cobra así:

1. **Facturar.** En *Facturación a EPS → Por facturar* aparece lo que cada aseguradora debe. Eliges el periodo (normalmente el mes) y emites la factura (FEV-000001…). Cada atención entra en **una sola factura**: la base de datos lo garantiza aunque dos personas facturen a la vez.
2. **RIPS.** Con cada factura se entrega el RIPS: el detalle por paciente de cada consulta y procedimiento (CUPS, diagnóstico CIE-10, valor y cuota moderadora). El sistema lo genera en el **JSON de la Resolución 2275 de 2023**. Antes de enviarlo, pásalo por el validador del Ministerio: algunos campos (tipo de usuario, municipio) hay que ajustarlos a cada paciente.
3. **Radicar.** Se entrega a la EPS y ella devuelve un **número de radicado**. Desde ese día corre el plazo de pago, y el sistema cuenta los días en cartera (en rojo después de 60).
4. **Pago y glosa.** Cuando la EPS paga, registras el valor. Si paga menos, la diferencia es una **glosa** (una objeción: falta una autorización, un código mal puesto). Hay que escribir el motivo, porque las glosas se responden y muchas se recuperan.
5. **Anular.** Una factura no pagada se puede anular y sus atenciones vuelven a *Por facturar*.

> **Factura electrónica DIAN.** El número FEV es el consecutivo interno. Para que sea factura electrónica válida hay que enviarla a la DIAN por medio de un proveedor tecnológico autorizado, que devuelve el CUFE. Esa integración es un paso posterior, con el proveedor que elija la clínica.

**Honorarios médicos.** Cada profesional cobra un **porcentaje** de lo facturado por sus atenciones del mes (la parte del paciente más la de la EPS). En *Honorarios*:
- El mes en curso es **provisional**; los meses cerrados se **liquidan**. La liquidación es una foto (base, %, monto): si después cambias el porcentaje, lo liquidado no cambia.
- **Pagar** registra el egreso de honorarios por transferencia, así el resultado de *Caja* refleja el costo real.
- Algunas clínicas liquidan sólo sobre lo efectivamente **cobrado** (descontando glosas). Es una decisión del contrato con cada médico.

**Exportar a Excel.** Cobros, egresos, facturas y honorarios del mes se descargan en CSV, que Excel abre en columnas. Descargar cobros (que tienen datos de pacientes) y RIPS queda registrado en *Auditoría*.

### 8.11 Portal de reservas, consentimiento y recordatorios (Paso 9)

**Portal público (`/reservar`).** Apagado por defecto: los pacientes agendan por WhatsApp; se abre con `PORTAL_WEB=si`. El paciente reserva solo, sin llamar: elige sede → profesional → día y hora libre (sale de los mismos horarios, bloqueos y festivos del Paso 4) → sus datos. La cita llega a la agenda marcada **WEB** y en estado *pendiente*. Compártelo en la web, redes y WhatsApp Business.

Reglas que protegen la agenda:
- Se reserva con al menos **2 horas** de antelación y hasta **21 días** adelante; nunca sobreturnos.
- Si el documento ya existe, la **fecha de nacimiento debe coincidir**: así nadie reserva a nombre de otro, y desde internet **nunca se modifican** los datos de un paciente existente (sólo se completan contacto vacío).
- Máximo **2 citas web activas** por paciente y **5 reservas por hora** por conexión, y un campo trampa invisible para frenar bots.
- Tensión conocida: el mensaje «los datos no coinciden» deja ver que ese documento existe. El límite por conexión hace muy lento probar documentos; si la clínica lo considera sensible, se puede exigir verificación por código al celular.

**Enlace de la cita.** Cada turno tiene un **código secreto** aleatorio (no el documento ni el nombre). Con él, el paciente ve su cita, la **confirma** o la **cancela** (hasta 2 horas antes) sin iniciar sesión. La cancelación libera el hueco al instante.

**Consentimiento (Ley 1581 de 2012).** Para reservar hay que autorizar el tratamiento de datos, y los recordatorios son una autorización **aparte y opcional**. Cada aceptación o retiro queda como una fila nueva (fecha, versión del texto, canal, IP): nunca se sobrescribe, para poder demostrar qué aceptó el paciente y cuándo. En recepción se registra desde la ficha del paciente marcando la casilla de autorización.

**Recordatorios.** Al dar un turno (en recepción o por la web) a un paciente que autorizó, se programan dos mensajes: **confirmación** inmediata y **recordatorio 24 h antes**, con el enlace para confirmar o cancelar. Bajan el ausentismo, que en consulta externa suele estar entre 15 % y 30 %.
- Es una **cola**: una tarea programada llama a `/api/recordatorios` (con `CRON_SECRET`) cada 15 minutos y envía lo que toca. Si dos ejecuciones coinciden, no se duplican mensajes; tras 3 intentos fallidos el mensaje queda *fallido*. Si el turno se cancela, sus recordatorios se cancelan.
- **Modo de prueba** (`INTEGRACIONES_MODO=sandbox`): no sale nada; el mensaje queda guardado y marcado como simulado. Sin credenciales y sin modo de prueba, el envío queda como fallido y dice qué falta. Para enviar de verdad, ver *Activar cada servicio* en [DESPLIEGUE.md](DESPLIEGUE.md).

### 8.12 Paquetes de sesiones (Paso 10)

Las terapias (fisioterapia, kinesiología, fonoaudiología, psicología) se venden por **paquetes prepagados**: "10 sesiones por $420.000". Es el módulo de "packs" del video.

- **Catálogo** (*Paquetes de sesiones*): nombre, servicio CUPS de cada sesión, número de sesiones, precio y **vigencia** en días. Administración y contabilidad lo editan; un paquete se retira de la venta sin borrarlo.
- **Venta** (desde la ficha del paciente): se cobra **todo por adelantado** y entra a la caja como cualquier cobro (el efectivo exige caja abierta). El paquete guarda una foto de sesiones y precio: si mañana sube el catálogo, lo vendido no cambia.
- **Agenda en serie**: eliges terapeuta, días (p. ej. lunes, miércoles y viernes), hora y cuántas sesiones. Cada fecha pasa por las reglas de la agenda; las que caen en festivo, bloqueo u horario ocupado **se saltan** y se sigue con la siguiente, sin pasar del vencimiento. En la agenda aparecen con la etiqueta **PAQUETE** y no salen en *Por cobrar*.
- **Cómo se descuentan** (la política más común; se explica al vender):
  - *Atendida* → se consume.
  - *No vino sin avisar* (ausente) → **se pierde** la sesión.
  - *Canceló* → la sesión **vuelve** al paquete y se puede reagendar.
  - Lo no usado al **vencer** se pierde.
- **Honorarios**: a la terapeuta le cuenta cada sesión atendida por su valor proporcional (precio ÷ sesiones), aunque el dinero entró el día de la venta.
- **Anular**: sólo si no hay sesiones atendidas. Anula el pago (devolución) y cancela las sesiones agendadas. Si se pagó en efectivo y esa caja ya se cerró, la devolución se registra como egreso.

> **Contable**: el dinero de un paquete es un **anticipo**: se recibió, pero las sesiones aún se deben. Para un estado de resultados estricto, el ingreso se reconoce a medida que se atienden las sesiones (es lo que hace el cálculo de honorarios). El contador decide cómo reflejarlo.

### 8.13 Seguridad y control de acceso (Paso 2)

**Autenticación** (¿quién eres?):
- Login con **usuario** y contraseña en `/login`. El correo es opcional: cada persona lo configura en **Editar perfil**.
- Las contraseñas se guardan con **scrypt** + sal aleatoria (`src/lib/password.ts`). Nunca se guarda la contraseña en texto plano: ni el administrador puede verla.
- Al ingresar se crea una **sesión en la base de datos** (tabla `sesiones`) y el navegador recibe una cookie `httpOnly` (JavaScript no puede leerla), `secure` en producción y `sameSite=lax` (mitiga CSRF). En la base sólo se guarda el **SHA-256 del token**, así una filtración de la base no permite usar sesiones.
- La sesión dura 12 h (una jornada). Desactivar un usuario o restablecer su contraseña **cierra sus sesiones al instante** (por eso se eligieron sesiones en base de datos y no tokens JWT, que no se pueden revocar).
- Mensaje de error genérico ("usuario o contraseña incorrectos") y tiempo de respuesta parejo, para no revelar qué usuarios existen.

**Autorización** (¿qué puedes hacer?) — control de acceso basado en roles (RBAC), definido en `src/lib/permisos.ts`:

| Módulo | Administrador | Médico | Recepción |
|---|---|---|---|
| Panel y agenda | ✔ | ✔ (por defecto su agenda) | ✔ |
| Dar turnos | ✔ | — | ✔ |
| Datos administrativos del paciente | ✔ | ✔ | ✔ |
| Historia clínica y signos vitales (leer) | ✔ | ✔ | — |
| Escribir consultas | ✔ si su usuario tiene ficha de profesional | ✔ firmadas con su nombre | — |
| Caja | ✔ | — | ✔ |
| Profesionales y usuarios | ✔ | — | — |

**Administrar y atender con una sola cuenta.** La Dra. es administradora y médica: su usuario tiene rol Administrador y, en *Usuarios → Editar → Ficha de profesional*, su propia ficha. Así ve los ingresos y la configuración, y además atiende y firma con su registro. Un administrador sin ficha no puede escribir en la historia (`atiende()` en `permisos.ts`).

**Dónde se verifica** — en tres capas:
1. `src/proxy.ts`: si no hay cookie, redirige a `/login` (chequeo rápido, no es la seguridad real).
2. Cada **página** llama `requerir("permiso")` (`src/lib/auth.ts`): sin sesión → login; sin permiso → página 403.
3. Cada **Server Action** vuelve a llamar `requerir(...)`. Esto es lo importante: las Server Actions son endpoints POST que cualquiera puede invocar, así que **ocultar un botón no protege nada**.

**Integridad de la historia**: el autor de una consulta sale de la sesión (`usuarios.profesional_id`), nunca del formulario. Un médico no puede escribir una evolución a nombre de otro.

**Usuarios de prueba**: los crea `npm run db:seed` (usuarios y contraseña de demostración en `scripts/seed.ts`). En Neon hay que definir `SEED_PASSWORD`. Cada usuario cambia su contraseña y su correo en **Editar perfil**.

---

### 8.14 Quién ve el dinero, informe mensual y ayuda

- **Ingresos sólo para la administración** (`verIngresos` en `src/lib/permisos.ts`). Recepción y asesoras registran pagos y ven los cobros de hoy, pero no totales, meses anteriores, cierres ni descargas de dinero. Médico, contador y auditor tampoco ven los totales de la clínica.
- **Informe mensual** (`/informe-mensual`). Correo de la doctora, día de envío y botón «Enviar ahora». Lo envía la tarea de `/api/recordatorios`, una sola vez por mes. Lleva totales, nunca datos de pacientes.
- **Gráficos** con Recharts (licencia MIT), en el inicio de la administración y en Indicadores.
- **Ayuda y soporte** (`/ayuda`). Preguntas frecuentes según el perfil, la guía de cada pantalla, pedidos de ayuda con respuesta y el WhatsApp de soporte.
- **Pacientes que deben** (`/deudas`). Reúne cobros pendientes, atenciones sin cobrar y saldos de presupuestos aceptados. Admite abonos; lo recibido cuenta en el mes en que entra. El total sólo lo ve la administración.
- **Ficha por pestañas**: Resumen, Citas, Resumen financiero, Planes y presupuestos, Galería, Mapa facial, Ficha dermatológica, Tareas y alertas. Cada rol ve sólo las suyas.
- **Saldo a favor y tarjetas de regalo**. El dinero se cuenta como ingreso una sola vez, cuando entra (anticipo o venta de la tarjeta). Lo pagado con «Saldo a favor» no se vuelve a sumar en caja, indicadores ni informe mensual. `movimientos_saldo` no se puede editar ni borrar.
- **Compartir antes y después**. En la galería del paciente se crea un video o una imagen con el logo, sin nombre ni datos del archivo. Se arma en el propio equipo. Publicar o mostrar a otros exige el consentimiento «Mostrar y publicar resultados», distinto del registro fotográfico; cada creación queda en auditoría.
- **Vitrina de resultados** (`/vitrina`). Presentación a pantalla completa de los casos autorizados. Si se revoca la autorización, el caso deja de salir.
- **Pacientes por recuperar** (`/recuperar`). Con atenciones previas, sin volver hace 3, 6 o 12 meses y sin cita. No ofrece WhatsApp a quien no autorizó mensajes o pidió no recibirlos.
- **Mapa facial** (`/pacientes/ID/mapa-facial`; `/mapa-facial` para practicar sin guardar). Registra toxina, rellenos y bioestimuladores: punto, cantidad, zona y lote. Lo firma quien atiende y tiene registro médico; la base no deja editarlo ni borrarlo (`aplicaciones_faciales`), un error se anula con motivo. Sale en la historia impresa y en su PDF. No propone dosis ni descuenta inventario.
- **Retoques**. La fecha la fija la doctora. Siete días antes, entre 8 a. m. y 6 p. m., la tarea programada escribe por WhatsApp a quien aceptó recordatorios y no tiene cita; el mensaje no nombra el tratamiento. Los demás aparecen en Tareas.
- **Rostro 3D**. Derivado de [ICT-FaceKit](https://github.com/USC-ICT/ICT-FaceKit) (licencia MIT, copia en `public/modelos/LICENCIA.txt`), 200 KB, dibujado con three.js sólo al abrir el mapa. Si el equipo no soporta 3D, los puntos se agregan por zona.
- **Práctica de fotos** (`/fotos/practica`). Misma cámara que la real; guarda en `fotos_practica`, que no pertenece a ningún paciente, cada quien ve sólo lo suyo y se borra a los 7 días o con un botón. «Usar mi celular» muestra un QR y el computador consulta cada 3 s si llegó la foto; también sirve con pacientes reales.
- **Historia de ejemplo**: `npm run db:ejemplo` crea la paciente ficticia con documento `000000`; también se crea desde «Pacientes». Está marcada como de prueba (`pacientes.es_prueba`): sólo en esas la base permite editar y borrar lo firmado. La marca se decide al crear al paciente y no se puede cambiar después.
- **Importar de Excel** (`/pacientes/importar`, sólo administración). Lee .xlsx y CSV en el navegador, reconoce las columnas y valida antes de guardar. A quien ya existe sólo le llena datos vacíos. El saldo entra como «Saldo a favor importado» y la deuda como cobro pendiente; ninguno cuenta como ingreso al importarlo.

## 9. Hoja de ruta: construcción paso a paso

> La hoja de ruta completa, comparada módulo por módulo con el sistema del video, está en [MODULOS.md](MODULOS.md). La tabla de abajo es la versión corta.

| Paso | Qué | Estado |
|---|---|---|
| 1 | Pacientes, agenda con estados, historia clínica SOAP, profesionales, caja, panel | ✅ Hecho |
| 2 | **Autenticación y roles** (recepción / médico / admin), gestión de usuarios, pantalla completa | ✅ Hecho |
| 3 | **Multiclínica**: organización, sedes, especialidades, rol contador | ✅ Hecho |
| 4 | **Disponibilidad**: horarios por médico y sede, bloqueos y feriados, sobreturnos, calendario semanal | ✅ Hecho |
| 5 | **Convenios y tarifas**: aseguradoras, planes con copago, nomenclador, precios con vigencia, cobro en caja | ✅ Hecho |
| 6 | **Caja diaria**: apertura, arqueo ciego por denominaciones, cierre con reporte, egresos | ✅ Hecho |
| 7 | **Seguridad de la HC**: sólo médico tratante, acceso de emergencia, firma con huella, enmiendas, auditoría inamovible | ✅ Hecho |
| 8 | **Facturación a EPS**: facturas, radicación, pagos y glosas, RIPS JSON, honorarios por %, exportar a Excel | ✅ Hecho |
| 9 | **Portal de turnos online**: reserva pública, enlace para confirmar/cancelar, consentimiento Ley 1581, cola de recordatorios (simulada) | ✅ Hecho |
| 10 | **Paquetes de sesiones**: catálogo, venta prepagada, agenda en serie, consumo por sesión, honorarios proporcionales | ✅ Hecho |
| 11 | Puesta en producción: arranque limpio, tarea programada, cabeceras de seguridad, guía de despliegue y copias ([DESPLIEGUE.md](DESPLIEGUE.md)) | ✅ Código listo · falta publicar y conectar WhatsApp/correo |
| 12 | Odontología: odontograma y presupuestos | Siguiente |
| 10+ | Packs de sesiones, odontología, estética, recetas, IA (ver MODULOS.md) | Pendiente |

> ⚠️ **Antes de usar datos reales**: cambia las contraseñas de prueba, completa el Paso 3 (auditoría) y revisa la normativa local de protección de datos de salud (en Colombia, Ley 1581 de 2012 y Resolución 866 de 2021).

---

## 10. Glosario rápido

- **Anamnesis**: interrogatorio al paciente sobre sus síntomas e historia.
- **Ausentismo / no-show**: paciente que no asiste ni cancela.
- **CIE-10**: códigos internacionales de diagnóstico.
- **Copago / cuota moderadora**: parte que paga el paciente asegurado.
- **EPS / obra social / prepagada**: entidad que cubre la salud del paciente.
- **Evolución**: cada nota de consulta dentro de la historia clínica.
- **RIPS**: Registro Individual de Prestación de Servicios (reporte obligatorio en Colombia).
- **SOAP**: Subjetivo, Objetivo, Análisis, Plan.
- **Triage**: clasificación de urgencia (aplica a urgencias, no a consultorio programado).
