# Puesta en producción (Paso 11)

Guía para publicar Clínica+ en **Netlify** con la base de datos en **Neon** (Postgres). Léela completa antes de cargar datos reales de pacientes.

## 0. Antes de empezar: lo legal (Colombia)

- **Ley 1581 de 2012 / Decreto 1377 de 2013**: la clínica es *responsable* del tratamiento; Netlify y Neon son *encargados*. Hay que tener la **política de tratamiento de datos** publicada, el aviso de privacidad (el texto del portal ya pide la autorización) y, si aplica, inscribir las bases en el **RNBD** de la SIC.
- **Transferencia internacional**: Netlify y Neon guardan los datos en Estados Unidos. Revisa con tu asesor que quede cubierta (país con nivel adecuado según la SIC, o cláusula en el contrato con el encargado).
- **Historia clínica (Res. 1995 de 1999 y Res. 866 de 2021)**: custodia por al menos 15 años desde la última atención. Por eso las copias de seguridad (punto 6) no son opcionales.

## 1. Lo que ya está creado

| Pieza | Dónde | Detalle |
|---|---|---|
| Base de datos | Neon, proyecto **clinica-mas** (`flat-grass-25465361`), rama `produccion`, base `clinica` | AWS US East 2 (Ohio), la misma región de las funciones de Netlify. Migraciones aplicadas, administrador creado, festivos cargados, **sin datos de prueba**. |
| Sitio | Netlify, proyecto **clinica-mas-12jy** → https://clinica-mas-12jy.netlify.app | Next.js con el runtime oficial (`@netlify/plugin-nextjs`), funciones en `cmh` (Ohio). |
| Credenciales | Archivo local **`.env.produccion.local`** (ignorado por git, no se sube) | Cadena de Neon, usuario y contraseña inicial del administrador y `CRON_SECRET`. No lo compartas ni lo subas. |

El sitio principal está **abierto**: la propia aplicación protege todo con usuario y contraseña, y sólo son públicos el ingreso y el portal `/reservar`. Las vistas previas (despliegues que no son producción) siguen protegidas con el inicio de sesión del equipo de Netlify, porque usan la misma base de datos. Se cambia en Netlify → proyecto → *Project configuration → Access & security → Visitor access*.

## 2. Variables de entorno (Netlify → Project configuration → Environment variables)

| Variable | Valor | Para qué |
|---|---|---|
| `DATABASE_URL` | Cadena *pooled* de Neon | Base de datos. Sin ella, el sistema se niega a arrancar en la nube. |
| `APP_URL` | `https://clinica-mas-12jy.netlify.app` (o tu dominio) | Enlaces de los mensajes a pacientes. |
| `CRON_SECRET` | 40 caracteres al azar | Protege `/api/recordatorios`; la tarea programada lo envía. |
| `RECORDATORIOS_MODO` | vacío (simulación) o `real` | `real` sólo cuando el proveedor de mensajes esté conectado (punto 5). |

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

Hasta conectarlos, el sistema funciona en **simulación**: guarda cada mensaje y lo muestra en *Recordatorios y portal*.

- **Correo**: un proveedor transaccional (sus llaves van como variables del sitio en Netlify). Requiere verificar el dominio del remitente (registros DNS SPF/DKIM).
- **WhatsApp**: **WhatsApp Business Platform (Cloud API) de Meta**. Requiere cuenta de Meta Business verificada, un número dedicado y **plantillas aprobadas** (los recordatorios son mensajes que inicia la clínica: Meta cobra por conversación de tipo *utilidad*).

Cuando estén, se conectan en `enviar()` de `src/lib/recordatorios.ts` y se pone `RECORDATORIOS_MODO=real`.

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
- [ ] `npm run db:migrate` y `npm run db:init` corridos; contraseña del administrador cambiada.
- [x] Sitio principal abierto (sin inicio de sesión de Netlify); vistas previas protegidas.
- [ ] Retención de historial en Neon ≥ 7 días y primera copia lógica hecha y restaurada.
- [ ] Política de tratamiento de datos publicada; portal probado con un paciente de prueba.
- [ ] *Auditoría* revisada: integridad de consultas en verde.
- [ ] Recordatorios en simulación revisados; `real` sólo tras conectar el proveedor.
