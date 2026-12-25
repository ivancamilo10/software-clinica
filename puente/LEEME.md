# WhatsApp por código QR

Mantiene vinculado el WhatsApp de las citas, como WhatsApp Web, y le pasa los mensajes a la aplicación. Usa [WAHA](https://waha.devlike.pro), que es gratuito.

**Antes de usarlo.** No es la API oficial de WhatsApp y va contra sus condiciones: el número puede ser bloqueado sin aviso. Usa una línea sólo para citas, no envíes mensajes masivos y avisa sólo a pacientes que lo autorizaron. Por este servidor pasan conversaciones de pacientes: inclúyelo en la política de datos (Ley 1581) que revise el asesor jurídico.

## Qué necesitas

- Un servidor con Ubuntu 24.04 encendido siempre: 1 procesador y 2 GB de memoria. Abajo, cómo crearlo gratis en Oracle Cloud.
- Un celular con una línea dedicada a citas. Debe conectarse a internet al menos cada dos semanas.
- No hace falta dominio: el instalador usa un nombre gratuito de [sslip.io](https://sslip.io) que apunta a la IP del servidor.

## 1. Crear el servidor en Oracle Cloud

1. **Compute → Instances → Create instance.** En *Image and shape*:
   - *Image*: **Canonical Ubuntu 24.04**.
   - *Shape*: **Ampere → VM.Standard.A1.Flex**, con **1 OCPU y 2 GB**. No pidas más: Oracle puede apagar los servidores gratuitos que usan menos del 20 % del procesador, la red y la memoria, y uno grande parecería abandonado.
2. En *Networking* deja que cree una red nueva y que asigne una dirección IPv4 pública. En *SSH keys* descarga la llave privada y guárdala.
3. Si sale «Out of capacity», prueba otro *Availability domain*, inténtalo más tarde o usa **Specialty and previous generation → VM.Standard.E2.1.Micro** (1 GB, también gratis): el instalador le agrega 2 GB de respaldo en disco. Queda más justo, y Oracle lo puede considerar inactivo con más facilidad.
4. **Networking → Virtual cloud networks → tu red → Security → Default Security List → Add Ingress Rules.** Origen `0.0.0.0/0`, protocolo TCP, puertos de destino `80,443`. No abras ninguno más.

## 2. Instalar

Entra al servidor con el usuario `ubuntu` y la llave descargada. Con Cloud Shell, el icono `>_` de la consola, no hay que instalar nada en tu computador: sube la llave desde su menú y escribe, con el nombre de tu archivo y la IP de tu servidor:

```bash
chmod 600 ssh-key.key && ssh -i ssh-key.key ubuntu@IP_DEL_SERVIDOR
```

Ya dentro del servidor:

```bash
curl -fsSL https://software-clinica-rho.vercel.app/puente/instalar.sh | sudo bash
```

Al final muestra tres líneas con las claves. Si dice que la dirección no abre, revisa los puertos y repite el comando: conserva las claves y el celular vinculado. Con dominio propio: `… | sudo PUENTE_DOMINIO=whatsapp.ejemplo.com bash`.

## 3. Conectar el software

1. Pega las tres líneas en Vercel → *Settings → Environment Variables → Production* y publica de nuevo.
2. Entra como administrador a **Chat → Conexión**, pulsa *Mostrar código QR* y escanéalo con la línea de citas.
3. Envía la prueba a tu celular, responde «hola» y agenda una cita.

## En el día a día

- Si alguien contesta **desde el celular**, el asistente deja de responder en esa conversación. Vuelve al asistente desde el chat del software.
- Si se desconecta, el chat muestra un aviso rojo. Los recordatorios esperan y salen al reconectar, siempre que la cita no haya pasado.
- Para actualizar, repite el comando de instalar. No borres el volumen `sesion`: obliga a escanear otra vez.
- Si Oracle avisa por correo que va a apagar el servidor por poco uso, pasa la cuenta a *Pay As You Go*: lo gratuito sigue sin costo. Pon antes una alerta de presupuesto. Si ya lo apagó, préndelo en *Instances → Start*; todo arranca solo.
- Si bloquean el número, vincula otro. La agenda y el historial no se pierden.
