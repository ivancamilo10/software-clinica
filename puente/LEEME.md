# WhatsApp por código QR

Mantiene vinculado el WhatsApp de las citas, como WhatsApp Web, y le pasa los mensajes a la aplicación. Usa [WAHA](https://waha.devlike.pro), que es gratuito.

**Antes de usarlo.** No es la API oficial de WhatsApp y va contra sus condiciones: el número puede ser bloqueado sin aviso. Usa una línea sólo para citas, no envíes mensajes masivos y avisa sólo a pacientes que lo autorizaron. Por este servidor pasan conversaciones de pacientes: inclúyelo en la política de datos (Ley 1581) que revise el asesor jurídico.

## Qué necesitas

- Un VPS con Docker, encendido siempre (2 GB de memoria).
- Un dominio que apunte al VPS. Los de Hostinger ya traen uno.
- Un celular con una línea dedicada a citas. Debe conectarse a internet al menos cada dos semanas.

## Instalarlo

1. Copia esta carpeta al servidor y entra en ella.
2. Copia `.env.example` como `.env` y complétalo. Genera cada clave con `openssl rand -hex 32`.
3. Abre sólo los puertos 22, 80 y 443, y arranca:

```bash
docker compose up -d
```

4. En la aplicación (Vercel → *Settings → Environment Variables → Production*) agrega `WHATSAPP_PUENTE_URL` (`https://` y el dominio), `WHATSAPP_PUENTE_CLAVE` y `CRON_SECRET`, con los mismos valores. Publica de nuevo.
5. Entra como administrador a **Chat → Conexión**, pulsa *Mostrar código QR* y escanéalo.
6. Envía la prueba a tu celular, responde «hola» y agenda una cita.

## En el día a día

- Si alguien contesta **desde el celular**, el asistente deja de responder en esa conversación. Vuelve al asistente desde el chat del software.
- Si se desconecta, el chat muestra un aviso rojo. Los recordatorios esperan y salen al reconectar, siempre que la cita no haya pasado.
- Para actualizar: `docker compose pull && docker compose up -d`. No borres el volumen `sesion`: obliga a escanear otra vez.
- Si bloquean el número, vincula otro. La agenda y el historial no se pierden.
