# Puesta en producción

Léela completa antes de cargar datos reales de pacientes.

## Publicar en Vercel

Proyecto **software-clinica**, conectado a GitHub: cada cambio en `main` publica la versión de producción; las demás ramas crean vistas previas, que no tienen base de datos.

1. En Vercel → *Settings → Environment Variables*, entorno **Production**: `DATABASE_URL` (Supabase → *Connect* → **Transaction pooler**, puerto 6543, que es la adecuada para Vercel) y `SEED_PASSWORD` (12 caracteres o más). `APP_URL` ya está puesta.
2. Publica. `scripts/vercel.ts` compila, aplica las migraciones y crea el usuario `admin`. Si algo falla, sigue en línea la versión anterior.
3. Entra, cambia la contraseña y borra `SEED_PASSWORD` de Vercel.
4. Tarea cada 5 minutos: `GET /api/recordatorios` con `CRON_SECRET`. El plan Hobby de Vercel sólo permite tareas diarias: el servidor de WhatsApp ya la hace.

## Base actual: Supabase

La base de la consulta es el proyecto **dra-angelica-gnecco** de Supabase (us-east-1, PostgreSQL 17). Las secciones de Neon y Netlify que siguen describen el sitio anterior (*clinica-mas*) y se conservan como referencia.

1. En Supabase → *Connect* copia la cadena **Session pooler** y ponla como `DATABASE_URL` en el hosting. Contiene la contraseña: no la pegues en chats ni la subas al repositorio.
2. `npm run db:migrate`: aplica lo que falte. Hazlo **antes** de publicar cada versión con migraciones.
3. `SEED_PASSWORD=… npm run db:init`: crea el administrador y los festivos. Cambia esa contraseña al entrar.
4. Variables: las de `.env.example`, con `INTEGRACIONES_MODO` vacío. AWS Amplify: `amplify.yml` ya las pasa al servidor.
5. **Tarea programada**, cada 5 minutos: `GET APP_URL/api/recordatorios` con `Authorization: Bearer CRON_SECRET`. De ella dependen recordatorios, reintentos de envíos, cuestionarios previos, calidad y resúmenes. Docker Compose ya la incluye; en Amplify usa EventBridge Scheduler o el programador que prefieras.
6. Todas las tablas tienen RLS sin políticas: la API pública de Supabase no entrega datos. La aplicación entra con el usuario dueño de la base.

### Activar cada servicio

| Servicio | Variables | Interruptor |
|---|---|---|
| WhatsApp por QR (elegido) | `WHATSAPP_PUENTE_URL`, `WHATSAPP_PUENTE_CLAVE`; pasos en [puente/LEEME.md](../puente/LEEME.md) | escanear en *Chat → Conexión* |
| WhatsApp oficial de Meta (alternativa) | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` y plantillas | `WHATSAPP_MODO=real` |
| Factus | `FACTUS_CLIENT_ID`, `FACTUS_CLIENT_SECRET`, `FACTUS_USERNAME`, `FACTUS_PASSWORD` | `FACTUS_MODO=real` y, para validez fiscal, `FACTUS_ENTORNO=production` |
| IA | `OPENAI_API_KEY`, `IA_TOPE_USD` | basta la clave |
| Agente de IA (chat del equipo) | `AYUDANTE_IA_CLAVE` (Groq por defecto; otro con `AYUDANTE_IA_URL` y `AYUDANTE_IA_MODELO`) | funciona sin clave con reglas propias; con clave entiende frases libres |
| Voz natural del resumen (ElevenLabs) | `ELEVENLABS_API_KEY`, opcional `ELEVENLABS_VOZ` | basta la clave; sin ella se usa la voz del equipo |
| Correo | `RESEND_API_KEY`, `CORREO_REMITENTE` | bastan las dos |

### Notas de voz y archivos del paciente

- **Nota de voz**: se guarda en el chat, se transcribe con la IA y el asistente la atiende como un mensaje escrito. Sin IA configurada, le pide al paciente que escriba.
- **Foto o PDF**: se guarda en el chat y pasa a una asesora. Nunca se interpreta automáticamente. Sólo lo abre quien tiene permiso de chat, y queda auditado.
- Máximo 4 MB. Los videos no se guardan. El audio va al proveedor de IA: inclúyelo en la autorización de datos que revise el asesor jurídico.

### ¿Y n8n?

El asistente de WhatsApp **vive dentro de la aplicación**: consulta la agenda real, aplica las reglas clínicas y deja auditoría sin copiar datos de salud a otro sistema. n8n es opcional para tareas de alrededor, por ejemplo llamar a `/api/recordatorios` cada 5 minutos o avisar al equipo por correo.

## 0. Antes de empezar: lo legal (Colombia)

- **Ley 1581 de 2012 / Decreto 1377 de 2013**: la clínica es *responsable* del tratamiento; Netlify y Neon son *encargados*. Hay que tener la **política de tratamiento de datos** publicada, el aviso de privacidad (el texto del portal ya pide la autorización) y, si aplica, inscribir las bases en el **RNBD** de la SIC.
- **Transferencia internacional**: Netlify y Neon guardan los datos en Estados Unidos. Revisa con tu asesor que quede cubierta (país con nivel adecuado según la SIC, o cláusula en el contrato con el encargado).
- **Historia clínica (Res. 1995 de 1999 y Res. 866 de 2021)**: el sistema conserva la historia 20 años desde la última atención. Por eso las copias de seguridad (punto 6) no son opcionales.

## 1. Lo que ya está creado

| Pieza | Dónde | Detalle |
|---|---|---|
| Base de datos | Neon, proyecto **clinica-mas** (`flat-grass-25465361`), rama `produccion`, base `clinica` | AWS US East 2 (Ohio), la misma región de las funciones de Netlify. Migraciones aplicadas, administrador creado, festivos cargados, **sin datos de prueba**. |
| Sitio | Netlify, proyecto **clinica-mas-12jy** → https://clinica-mas-12jy.netlify.app | Next.js con el runtime oficial (`@netlify/plugin-nextjs`), funciones en `cmh` (Ohio). |
| Credenciales | Archivo local **`.env.produccion.local`** (ignorado por git, no se sube) | Cadena de Neon, usuario y contraseña inicial del administrador y `CRON_SECRET`. No lo compartas ni lo subas. |

El sitio principal está **abierto**: la propia aplicación protege todo con usuario y contraseña, y sólo son públicos el ingreso y los enlaces secretos de firma y encuesta. Los pacientes agendan por WhatsApp; el portal `/reservar` está apagado salvo con `PORTAL_WEB=si`. Las vistas previas (despliegues que no son producción) siguen protegidas con el inicio de sesión del equipo de Netlify, porque usan la misma base de datos. Se cambia en Netlify → proyecto → *Project configuration → Access & security → Visitor access*.

## 2. Variables de entorno (Netlify → Project configuration → Environment variables)

| Variable | Valor | Para qué |
|---|---|---|
| `DATABASE_URL` | Cadena *pooled* de Neon | Base de datos. Sin ella, el sistema se niega a arrancar en la nube. |
| `APP_URL` | `https://clinica-mas-12jy.netlify.app` (o tu dominio) | Enlaces de los mensajes a pacientes. |
| `CRON_SECRET` | 40 caracteres al azar | Protege `/api/recordatorios`; la tarea programada lo envía. |

En el plan gratuito de Netlify no se pueden marcar como *secretas* ni limitar su alcance: las ve quien sea miembro de tu equipo en Netlify. **Todo cambio de variables necesita volver a publicar.**

`SEED_PASSWORD` y `ADMIN_USUARIO` **no** van en Netlify: se usan una vez, desde tu equipo, en el punto 3.

## 3. Tablas y administrador (desde tu equipo)

Ya se hizo una vez. Para repetirlo (p. ej. en una base nueva), con las variables de `.env.produccion.local` cargadas en la consola:

```powershell
npm run db:migrate
```

```powershell
npm run db:init
```

`db:init` crea **sólo** el administrador (usuario `ADMIN_USUARIO`, contraseña inicial `SEED_PASSWORD`, mínimo 12 caracteres) y los festivos de Colombia. Después:

- entra con ese usuario y **cambia la contraseña** en *Editar perfil*; luego borra la línea `SEED_PASSWORD` del archivo;
- carga desde la aplicación: organización (NIT, código de prestador), sedes, profesionales, horarios, convenios y tarifas, usuarios del personal.

`npm run db:seed` (datos ficticios) **se niega a correr contra Neon**. Para una rama de capacitación en Neon: `npm run db:seed -- --demo`.

Cada versión nueva del sistema que traiga migraciones: `npm run db:migrate` contra Neon **antes** de publicar el código.

## 4. Publicar cambios en Netlify

Este equipo no tiene git, así que se publica subiendo el código (sin `node_modules`, `.next`, `.data` ni archivos `.env`): desde Claude, pide *"publica en Netlify"*. Cuando el proyecto esté en GitHub, conéctalo en Netlify y cada `git push` a `main` publicará solo.

Ya configurado en el código:

- **`netlify.toml`**: comando de build, Node 22 y el runtime de Next.js.
- **Tarea programada** (`netlify/functions/recordatorios.mts`): cada 15 minutos llama a `/api/recordatorios` con `CRON_SECRET`. Sólo corre en el despliegue publicado. Para probarla: Netlify → *Logs → Functions → recordatorios → Run now*.
- **Cabeceras de seguridad**: HTTPS obligatorio (HSTS), sin iframes de otros sitios, sin rastreo de origen.
- **Cookies de sesión** `Secure` + `HttpOnly`; los enlaces de los mensajes nunca se arman con datos del pedido.
## 5. Mensajes reales (WhatsApp y correo)

Ver *Activar cada servicio*, arriba. Sin credenciales, cada envío queda marcado como fallido con el motivo; en `sandbox`, como simulado.

## 6. Copias de seguridad

1. **Restauración a un momento (Neon)**: Neon guarda el historial de cambios y permite restaurar la base (o crear una rama) a cualquier minuto dentro de la ventana de retención de tu plan. Súbela a **7 días o más** en la configuración del proyecto en Neon (según el plan contratado). Es la primera defensa ante un borrado por error.
2. **Copia lógica fuera de Neon** (mensual, y antes de cada migración grande), con las herramientas de PostgreSQL:

   ```powershell
   pg_dump --format=custom --no-owner --file "clinica-$(Get-Date -Format yyyy-MM-dd).dump" "$env:DATABASE_URL_DIRECTA"
   ```

   Usa la cadena **directa** (sin `-pooler`). Guarda el archivo **cifrado** (p. ej. un ZIP con AES-256 o una unidad cifrada) en un lugar distinto a Neon, con acceso restringido. Contiene historias clínicas.
3. **Prueba de restauración** cada 3 meses: restaura la copia en una rama nueva de Neon (`pg_restore`) y entra con un usuario de prueba. Una copia que nunca se ha restaurado no es una copia.

La **auditoría** y las **consultas firmadas** están protegidas en la base (no se pueden editar ni borrar); también viajan en las copias.

## 7. Lista de chequeo antes de abrir

- [x] `DATABASE_URL`, `APP_URL` y `CRON_SECRET` en Netlify.
- [ ] `CRON_SECRET` definido: sin él no salen los recordatorios ni el informe mensual (`vercel.json` llama la tarea una vez al día).
- [ ] Correo de la doctora guardado en «Informe mensual» y `RESEND_API_KEY` + `CORREO_REMITENTE` cargados.
- [ ] `npm run db:migrate` y `npm run db:init` corridos; contraseña del administrador cambiada.
- [x] Sitio principal abierto (sin inicio de sesión de Netlify); vistas previas protegidas.
- [ ] Retención de historial en Neon ≥ 7 días y primera copia lógica hecha y restaurada.
- [ ] Política de tratamiento de datos publicada; portal probado con un paciente de prueba.
- [ ] *Auditoría* revisada: integridad de consultas en verde.
- [ ] Recordatorios revisados en `sandbox`; `WHATSAPP_MODO=real` sólo tras conectar el número.

## Probar todo en un computador con Docker

Con Docker Desktop abierto, levanta la aplicación, PostgreSQL, el servidor de WhatsApp y las tareas. En PowerShell, dentro de la carpeta del proyecto, con el celular que va a hacer de paciente (el bot sólo le contesta a ese):

```powershell
$env:CELULAR_DE_PRUEBA="3001234567"; docker compose -f docker-compose.local.yml up -d --build
```

Entra a http://localhost:3000 (usuario `admin`, contraseña `PruebaLocal2026`), abre *Chat → Conexión* y escanea el código. WhatsApp es real; Factus, IA y correo son simulados. Para apagarlo, `docker compose -p clinica-prueba down`; con `-v` además se borran los datos y la vinculación.
