# Plataforma clínica — Dra. Angélica Gnecco

Dermatología, estética y láser · Barranquilla. Desarrollada por LAOS Consultores S.A.S.

Next.js 16 · React 19 · Tailwind 4 · Drizzle ORM · PostgreSQL. Español (Colombia), hora de Bogotá, pesos colombianos.

## Módulos

| | Módulo | Dónde | Plan |
|---|---|---|---|
| 1 | Pacientes: ficha, fototipo, alergias, línea de tiempo | `/pacientes` | Esencial |
| 2 | Agenda por profesional y sala, sin cruces | `/agenda`, `/salas` | Esencial |
| 3 | Historia clínica inmutable, notas aclaratorias, PDF y FHIR | `/pacientes/[id]` | Esencial |
| 4 | Consentimientos con firma presencial o por enlace | `/consentimientos`, `/firmar/…` | Esencial |
| 5 | Productos, inventario y kardex | `/inventario` | Esencial |
| 6 | Factura electrónica DIAN (Factus) | `/factura-electronica` | Esencial |
| 7 | Indicadores con descarga CSV y PDF | `/indicadores` | Esencial |
| 8 | IA: dictado, anamnesis previa y resumen | consulta y ficha | Avanzado |
| 9 | Asistente de WhatsApp 24/7, simulador y paso a asesora | `/chat` | Avanzado |
| 10 | Consumo de servicios externos | `/consumo` | Avanzado |
| 11 | Supervisión de calidad de la atención | `/supervision` | Avanzado |

`PLAN_ACTIVO` elige el plan: **AVANZADO** ($490.000/mes o $4.900.000/año, por defecto) o **ESENCIAL** ($299.000/mes o $2.990.000/año).

## Probarlo en tu equipo

Requiere Node 22. No hace falta instalar PostgreSQL.

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
npm run db:setup
```

```bash
npm run dev
```

Abre http://localhost:3000. Usuarios de demostración: `admin`, `recepcion`, `asesora`, `agnecco` (la Dra.: administra y atiende), `contador`, `auditor`. La contraseña está en `scripts/seed.ts` (`CLAVE_DEMO`).

`.env.example` trae `INTEGRACIONES_MODO=sandbox`: WhatsApp, Factus, la IA y el correo se simulan y todo queda marcado como prueba. Para conversar con el asistente entra a **Chat de WhatsApp → Simulador**.

Detén `npm run dev` antes de correr otros comandos de base de datos (el Postgres local admite un solo proceso). Para empezar de cero, borra `.data` y repite `npm run db:setup`.

Todo lo anterior en un solo paso, para ver el sistema con datos de ejemplo y sin Docker: `npm run demo`.

## Con Docker

Copia `.env.example` como `.env` y completa `POSTGRES_PASSWORD`, `CRON_SECRET`, `SEED_PASSWORD` y `APP_URL`. Luego:

```bash
docker compose up -d --build
```

Levanta PostgreSQL, aplica las migraciones, crea el administrador, publica la aplicación en `127.0.0.1:3000` y corre las tareas programadas cada 5 minutos. Ponle delante un proxy con HTTPS: las cookies de sesión lo exigen.

## Producción

El paso a paso está en [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md). En resumen:

1. Pon las variables de entorno en el hosting, con `INTEGRACIONES_MODO` **vacío**.
2. `npm run db:migrate` y después `npm run db:init` contra la base real.
3. Programa cada 5 minutos una llamada a `/api/recordatorios` con `Authorization: Bearer CRON_SECRET`.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run db:migrate` | Aplica las migraciones |
| `npm run db:seed` | Datos de demostración (se niega a correr en una base real) |
| `npm run db:ejemplo` | Historia clínica de ejemplo, con fotos ilustradas (sólo bases de prueba) |
| `npm run db:init` | Producción: administrador, festivos y datos de la consulta |
| `npm run cie10:importar archivo.csv` | Carga el catálogo CIE-10 completo. Viene con 108 códigos frecuentes |
| `npm run usuario` | Crea o restablece un usuario desde la consola |
| `npm run test:logica` | Reglas y garantías de la base, en segundos y sin navegador |
| `npm test` | Todas las pruebas: compila, levanta la app y la recorre |

## Pruebas

| Exigencia | Archivo |
|---|---|
| Historia inmutable, nota aclaratoria, retención de 20 años | `e2e/base.spec.ts`, `e2e/plataforma.spec.ts` |
| Auditoría de acceso y descarga | `e2e/plataforma.spec.ts` |
| Cruce de agenda por profesional y sala | `e2e/base.spec.ts` |
| Consentimiento por enlace hasta el PDF | `e2e/plataforma.spec.ts` |
| Factus en sandbox: rechazo, corrección, aceptación | `e2e/plataforma.spec.ts` |
| WhatsApp: pregunta → cita → recordatorio → asesora con contexto | `e2e/bot.spec.ts` |
| Guardarraíl: la IA no diagnostica ni firma | `e2e/plataforma-logica.spec.ts`, `e2e/base.spec.ts` |
| Consumo y métricas de supervisión | `e2e/plataforma-logica.spec.ts` |

Las pruebas usan una base nueva en `.data/`; nunca tocan la real. Para repartirlas, corre cada parte con su propio `PW_PUERTO` y `PW_DIR`, y `PW_COMPILADO=1` si ya compilaste.

## Reglas que garantiza la base de datos

Se cumplen aunque falle el código de la aplicación:

- Una consulta, una nota aclaratoria, un consentimiento o una línea de la bitácora no se edita ni se borra.
- Con un borrador de IA sin revisar, la consulta no se puede firmar.
- Dos citas no comparten profesional ni sala a la misma hora.
- Una factura aceptada por la DIAN no cambia: se corrige con nota crédito.

## Lo que hay que saber antes de producción

- **Factus, WhatsApp, OpenAI y Resend no se han probado contra los servicios reales**: hacen falta las credenciales. Emite primero en el sandbox de Factus y compara los totales.
- La nota crédito se emite hoy desde el portal de Factus.
- Los textos de consentimiento, las preguntas frecuentes y los servicios son ejemplos para revisar.
- El PDF firmado es firma electrónica con huella e identificación, no firma digital certificada. Que lo valide el asesor jurídico.

## Checklist de puesta en marcha con la consulta

**Persona y accesos**
- [ ] Persona interlocutora de la consulta, con celular y horario para resolver dudas.
- [ ] Usuario propio para cada integrante del equipo; contraseña inicial cambiada.
- [ ] Registro médico y firma digitalizada de la Dra. cargados en *Profesionales*. Sin registro no se puede firmar.

**Contenido de la consulta**
- [ ] Formatos clínicos actuales (historia, consentimientos, recomendaciones).
- [ ] Lista de servicios con duración, precio, IVA, sala y preparación.
- [ ] Preguntas frecuentes reales, revisadas y validadas en *Chat → Preguntas frecuentes*.
- [ ] Horarios, festivos y salas revisados.

**Revisión jurídica y clínica**
- [ ] Asesor jurídico: consentimientos, política de datos (Ley 1581), autorización para IA y WhatsApp, proveedores fuera del país.
- [ ] Dra. Gnecco: campos de la historia, mensajes del asistente y casos que pasan a una persona.
- [ ] Habilitación (REPS) y código de prestador en *Organización*.

**WhatsApp**
- [ ] Celular con una línea sólo para citas (la conexión por QR puede terminar en bloqueo del número).
- [ ] Servidor de `puente/` instalado y variables cargadas.
- [ ] Código escaneado en *Chat → Conexión* y prueba con tres celulares del equipo.

**DIAN y Factus**
- [ ] Habilitación como facturador electrónico y resolución de numeración vigente.
- [ ] Cuenta de Factus y datos fiscales en *Factura electrónica → Configuración*.
- [ ] Contador: responsabilidad de IVA y qué servicios están excluidos.
- [ ] Factura de prueba en el sandbox de Factus con totales correctos; después `FACTUS_ENTORNO=production`.

**Migración, si aplica**
- [ ] Acceso al software actual o exportación de pacientes, citas e historias.
- [ ] Definir qué se importa y qué se conserva como archivo de consulta. La importación no está incluida: depende del formato.

**Salida en vivo**
- [ ] `INTEGRACIONES_MODO` vacío y sin la franja «Modo de prueba».
- [ ] Copia de seguridad hecha **y restaurada** una vez.
- [ ] Tarea programada funcionando (*Recordatorios* muestra envíos).
- [ ] Capacitación por perfil con la pantalla *Guía*.
