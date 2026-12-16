# Clínica+ — Software de gestión para clínicas

Agenda de turnos, pacientes, historias clínicas (SOAP + CIE-10), profesionales y caja.
Next.js 16 · Tailwind 4 · Drizzle ORM · PostgreSQL (Neon).

📘 **Capacitación completa:** [docs/CAPACITACION.md](docs/CAPACITACION.md)

> 🔐 Tiene login con roles (administrador, médico, recepción). Los usuarios de prueba y su contraseña de demostración están en `scripts/seed.ts`; cámbiala en **Editar perfil** antes de usar datos reales.

## Correr en local (sin instalar Postgres)

```bash
npm install
npm run db:setup   # crea las tablas en ./.data/pglite y carga datos y usuarios de ejemplo
npm run dev        # http://localhost:3000
```

Sin `DATABASE_URL` el sistema usa **PGlite** (Postgres embebido). Detén `npm run dev` antes de correr `db:setup` (PGlite no admite dos procesos a la vez). Para reiniciar los datos: borra la carpeta `.data` y vuelve a correr `npm run db:setup`.

## Producción: Neon + Netlify

Ya está montado: base en Neon (proyecto *clinica-mas*) y sitio en Netlify (https://clinica-mas-12jy.netlify.app). Las credenciales están en `.env.produccion.local` (privado, fuera de git). Todo el procedimiento —migraciones, administrador inicial, publicar, recordatorios, copias de seguridad— está en [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md).

`npm run db:seed` se niega a sembrar datos ficticios en Neon; en producción se usa `npm run db:init`.
## Pruebas automáticas (Playwright)

```powershell
npm test
```

Compila la app, la levanta en `http://localhost:3200` sobre una base **nueva y aislada** (`.data/e2e`, con datos de demostración) y corre 53 pruebas. Nunca toca Neon ni producción. Detén `npm run dev` antes (PGlite admite un solo proceso a la vez).

| Archivo | Qué verifica |
|---|---|
| `e2e/logica.spec.ts` | Reglas puras: permisos por rol, copagos, festivos de Colombia, fechas en hora de Bogotá, arqueo, contraseñas y redirecciones seguras. `npm run test:logica` las corre en segundos, sin navegador. |
| `e2e/auth.spec.ts` | Ingreso, contraseña errada, regreso a la página pedida, redirección abierta, cookie de sesión, cierre de sesión y "Sin permiso" por rol. |
| `e2e/agenda.spec.ts` | Reserva de un hueco, rechazo del doble turno, sobreturno, festivos sin huecos y profesionales por sede. |
| `e2e/pacientes.spec.ts` | Documento duplicado, autorización de recordatorios, edición, y eliminar sólo sin historial. |
| `e2e/historia.spec.ts` | Evolución firmada por el médico tratante, validación CIE-10 en el servidor, acceso de otro médico sólo por emergencia, recepción sin acceso y auditoría. |
| `e2e/caja.spec.ts` | Cobro de un turno, arqueo ciego de recepción y efectivo sólo con caja abierta. |
| `e2e/portal.spec.ts` | Reserva pública, suplantación con documento ajeno, trampa para bots y códigos de cita inventados. |

Informe del último run: `npx playwright show-report`. Modo visual paso a paso: `npm run test:ui`.
## Scripts

| Script | Qué hace |
|---|---|
| `npm run db:generate` | Genera una migración SQL nueva tras cambiar `src/db/schema.ts` |
| `npm run db:migrate` | Aplica migraciones (Neon si hay `DATABASE_URL`, si no PGlite) |
| `npm run db:seed` | Carga datos de ejemplo (solo si la base está vacía) |
| `npm run db:studio` | Explorador visual de la base (requiere `DATABASE_URL`) |

## Zona horaria y moneda
Configuradas para Colombia (`America/Bogota`, COP) en `src/lib/fechas.ts`.
