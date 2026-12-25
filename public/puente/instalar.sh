#!/usr/bin/env bash
# Instala el servidor de WhatsApp de la clínica en un Ubuntu nuevo (Oracle Cloud u otro).
#   curl -fsSL https://software-clinica-rho.vercel.app/puente/instalar.sh | sudo bash
# Se puede repetir: conserva las claves y el celular vinculado. Con dominio propio: … | sudo PUENTE_DOMINIO=whatsapp.ejemplo.com bash
set -euo pipefail

agregar_respaldo() {
  if [ "$(df --output=avail -k / | tail -n 1)" -lt 6000000 ]; then
    echo "No hay espacio en disco para el respaldo; se sigue sin él."
    return 0
  fi
  if [ ! -f "$1" ]; then
    (umask 077 && dd if=/dev/zero of="$1" bs=1M count=2048 status=none)
    mkswap "$1" >/dev/null
  fi
  if swapon "$1"; then
    grep -q "^$1 " /etc/fstab || echo "$1 none swap sw 0 0" >>/etc/fstab
  else
    echo "No se pudo activar el respaldo; se sigue sin él."
  fi
}

instalar() {
  local app="${APP_URL:-https://software-clinica-rho.vercel.app}" carpeta="${CARPETA:-/opt/whatsapp-clinica}"
  app="${app%/}"
  decir() { printf '\n\033[1m%s\033[0m\n' "$*"; }
  salir() { printf '\n\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }

  [ "$(id -u)" = 0 ] || salir "Falta «sudo»: repite el comando completo, con sudo antes de bash."
  command -v apt-get >/dev/null || salir "Este servidor no es Ubuntu. Crea la instancia de nuevo y en «Image» elige Canonical Ubuntu 24.04."
  local version
  case "$(uname -m)" in
    aarch64 | arm64) version=gows-arm ;;
    x86_64) version=gows ;;
    *) salir "Este procesador no sirve: $(uname -m)." ;;
  esac

  # Los puertos de la web deben estar libres, o ser ya de este mismo servidor de WhatsApp.
  local puerto
  if [ ! -f "$carpeta/.env" ]; then
    for puerto in 80 443; do
      if (exec 3<>"/dev/tcp/127.0.0.1/$puerto") 2>/dev/null; then
        ss -ltnp "sport = :$puerto" 2>/dev/null || true
        salir "Otro programa de este servidor ya usa el puerto $puerto. No se cambió nada. Arriba sale cuál es: apágalo si no lo necesitas y repite el comando."
      fi
    done
  fi

  # Con 1 GB de memoria se agrega espacio de respaldo en disco: evita que el servidor se cierre cuando se llena.
  if [ "$(awk '/^MemTotal/{print $2}' /proc/meminfo)" -lt 1600000 ] && [ "$(awk '/^SwapTotal/{print $2}' /proc/meminfo)" -lt 1000000 ]; then
    decir "Este servidor tiene poca memoria: agregando 2 GB de respaldo en disco…"
    agregar_respaldo /respaldo.swap
  fi

  if ! docker compose version >/dev/null 2>&1; then
    decir "1 de 4. Instalando Docker (unos 2 minutos)…"
    export DEBIAN_FRONTEND=noninteractive
    # Un servidor recién creado puede estar actualizándose solo: se espera el turno.
    apt-get -o DPkg::Lock::Timeout=600 update -qq
    apt-get -o DPkg::Lock::Timeout=600 install -y -qq docker.io docker-compose-v2 >/dev/null
    systemctl enable --now docker >/dev/null 2>&1
  fi

  decir "2 de 4. Preparando la configuración…"
  umask 077
  mkdir -p "$carpeta"
  cd "$carpeta"
  local f
  for f in docker-compose.yml Caddyfile; do
    curl -fsSL --retry 3 -o "$f.nuevo" "$app/puente/$f" || salir "No se pudo descargar $f de $app."
    mv "$f.nuevo" "$f"
  done
  chmod 644 Caddyfile # lo lee otro contenedor
  valor() { [ -f .env ] && sed -n "s/^$1=//p" .env | tail -n 1 || true; }
  al_azar() { od -An -N32 -tx1 /dev/urandom | tr -d ' \n'; }
  local dominio clave tareas ip
  dominio="${PUENTE_DOMINIO:-$(valor PUENTE_DOMINIO)}"
  if [ -z "$dominio" ] || [[ "$dominio" == *.sslip.io ]]; then
    # Sin dominio propio: sslip.io da gratis un nombre que apunta a la IP del servidor.
    ip="$(curl -4 -fsS --retry 3 https://checkip.amazonaws.com | tr -d '[:space:]')"
    [[ "$ip" =~ ^[0-9]+(\.[0-9]+){3}$ ]] || salir "No se pudo averiguar la IP pública del servidor."
    dominio="${ip//./-}.sslip.io"
  fi
  clave="$(valor WHATSAPP_PUENTE_CLAVE)"
  tareas="$(valor CRON_SECRET)"
  clave="${clave:-$(al_azar)}"
  tareas="${tareas:-$(al_azar)}"
  printf '%s=%s\n' PUENTE_DOMINIO "$dominio" WHATSAPP_PUENTE_CLAVE "$clave" APP_URL "$app" CRON_SECRET "$tareas" WAHA_VERSION "$version" >.env
  unset PUENTE_DOMINIO WHATSAPP_PUENTE_CLAVE APP_URL CRON_SECRET WAHA_VERSION # manda el archivo

  decir "3 de 4. Descargando WhatsApp (de 2 a 5 minutos)…"
  docker compose pull --quiet
  docker compose up -d --quiet-pull --remove-orphans
  docker compose restart https >/dev/null 2>&1 # al repetir, pide el certificado ya, sin esperar su próximo intento

  decir "4 de 4. Esperando la conexión segura…"
  local intento codigo=000
  for intento in $(seq 1 "${INTENTOS:-36}"); do
    # La clave va por la entrada, no en el comando, para que no la vean otros programas.
    codigo="$(printf 'header = "X-Api-Key: %s"\n' "$clave" | curl -s -o /dev/null -m 10 -w '%{http_code}' -K - "https://$dominio/api/sessions" || true)"
    [ "$codigo" = 200 ] && break
    sleep 5
  done
  if [ "$codigo" != 200 ]; then
    docker compose ps
    salir "WhatsApp quedó instalado, pero https://$dominio todavía no abre.
Casi siempre faltan los puertos 80 y 443 en Oracle: Networking → Virtual cloud networks → tu red → Security → Default Security List → Add Ingress Rules.
Ábrelos, espera un minuto y repite este mismo comando: no se pierde nada."
  fi

  decir "Listo. El servidor de WhatsApp está funcionando."
  awk '/^MemTotal/{t=$2} /^MemAvailable/{d=$2} END{printf "Memoria en uso: %d %% de %.1f GB\n", (t-d)*100/t, t/1048576}' /proc/meminfo
  cat <<FIN

Copia estas tres líneas y pégalas en Vercel: Settings → Environment Variables → Production.
Son secretas: no las mandes por chat ni por correo. Si CRON_SECRET ya existe, cámbiala por esta.

WHATSAPP_PUENTE_URL=https://$dominio
WHATSAPP_PUENTE_CLAVE=$clave
CRON_SECRET=$tareas

Después publica de nuevo (Deployments → ⋯ → Redeploy) y escanea el código en el software: Chat → Conexión.
FIN
}

# Al final y dentro de una función: si la descarga se corta, no se ejecuta a medias.
instalar
