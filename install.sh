#!/usr/bin/env bash
# DumplingPanel Automated Installer (Multi-Distro: Debian/Ubuntu, RHEL/Rocky/Alma/Fedora, Arch, openSUSE, Alpine)
# Copyright (C) 2026 KaProject Labs
# License: GNU General Public License v3.0 (GPL-3.0-or-later)

set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

INSTALL_DIR="/opt/dumpling-panel"
SERVICE_NAME="dumpling-panel"
PORT="${DUMPLING_PORT:-8443}"
REPO_URL="${DUMPLING_REPO:-https://github.com/dumplingpanel/dumpling-panel.git}"

log_info()  { echo -e "${BLUE}[INFO]${NC} $1"; }
log_ok()    { echo -e "${GREEN}[OK]${NC} $1"; }
log_warn()  { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_err()   { echo -e "${RED}[ERROR]${NC} $1"; exit 1; }

if [[ "${EUID}" -ne 0 ]]; then
  log_err "Please run this installer as root (sudo bash install.sh)"
fi

OS_ID="unknown"
OS_PRETTY="Linux"
if [[ -f /etc/os-release ]]; then
  # shellcheck disable=SC1091
  source /etc/os-release
  OS_ID="${ID:-unknown}"
  OS_PRETTY="${PRETTY_NAME:-$OS_ID}"
fi

PKG_MGR=""
if command -v apt-get >/dev/null 2>&1; then
  PKG_MGR="apt"
elif command -v dnf >/dev/null 2>&1; then
  PKG_MGR="dnf"
elif command -v yum >/dev/null 2>&1; then
  PKG_MGR="yum"
elif command -v pacman >/dev/null 2>&1; then
  PKG_MGR="pacman"
elif command -v zypper >/dev/null 2>&1; then
  PKG_MGR="zypper"
elif command -v apk >/dev/null 2>&1; then
  PKG_MGR="apk"
else
  log_err "Unsupported package manager on ${OS_PRETTY}. Supported: apt, dnf, yum, pacman, zypper, apk."
fi

log_info "Detected OS: ${OS_PRETTY} (package manager: ${PKG_MGR})"
log_info "Installing base dependencies..."

case "${PKG_MGR}" in
  apt)
    apt-get update -qq
    apt-get install -y -qq curl git unzip tar ca-certificates gnupg lsb-release iproute2 openssl
    ;;
  dnf)
    dnf install -y -q curl git unzip tar ca-certificates gnupg2 iproute openssl
    ;;
  yum)
    yum install -y -q curl git unzip tar ca-certificates gnupg2 iproute openssl
    ;;
  pacman)
    pacman -Sy --noconfirm --needed curl git unzip tar ca-certificates gnupg iproute2 openssl
    ;;
  zypper)
    zypper --non-interactive install -y curl git unzip tar ca-certificates gpg2 iproute2 openssl
    ;;
  apk)
    apk add --no-cache bash curl git unzip tar ca-certificates iproute2 openssl libstdc++ libgcc
    ;;
esac

# 1. Install Bun Runtime
if ! command -v bun >/dev/null 2>&1; then
  log_info "Installing Bun runtime..."
  curl -fsSL https://bun.sh/install | bash
  export BUN_INSTALL="$HOME/.bun"
  export PATH="$BUN_INSTALL/bin:$PATH"
  ln -sf "$HOME/.bun/bin/bun" /usr/local/bin/bun
  ln -sf "$HOME/.bun/bin/bunx" /usr/local/bin/bunx
else
  log_ok "Bun is already installed: $(bun --version)"
fi

# 2. Optional: Install Caddy if not present
if ! command -v caddy >/dev/null 2>&1; then
  log_info "Installing Caddy web server..."
  case "${PKG_MGR}" in
    apt)
      apt-get install -y -qq debian-keyring debian-archive-keyring apt-transport-https
      curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
      curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
      apt-get update -qq
      apt-get install -y -qq caddy || log_warn "Caddy apt install failed; continuing without Caddy."
      ;;
    dnf)
      dnf install -y 'dnf-command(copr)' >/dev/null 2>&1 || true
      dnf copr enable -y @caddy/caddy >/dev/null 2>&1 || true
      dnf install -y caddy || log_warn "Caddy dnf install failed; continuing without Caddy."
      ;;
    yum)
      yum install -y yum-plugin-copr >/dev/null 2>&1 || true
      yum copr enable -y @caddy/caddy >/dev/null 2>&1 || true
      yum install -y caddy || log_warn "Caddy yum install failed; continuing without Caddy."
      ;;
    pacman)
      pacman -S --noconfirm --needed caddy || log_warn "Caddy pacman install failed; continuing without Caddy."
      ;;
    zypper)
      zypper --non-interactive install -y caddy || log_warn "Caddy zypper install failed; continuing without Caddy."
      ;;
    apk)
      apk add --no-cache caddy || log_warn "Caddy apk install failed; continuing without Caddy."
      ;;
  esac
  if command -v caddy >/dev/null 2>&1; then
    log_ok "Caddy installed."
  fi
else
  log_ok "Caddy is already installed."
fi

# 3. Clone or update repository
if [[ -d "${INSTALL_DIR}/.git" ]]; then
  log_info "Updating existing DumplingPanel installation in ${INSTALL_DIR}..."
  git -C "${INSTALL_DIR}" pull --ff-only
else
  log_info "Cloning DumplingPanel into ${INSTALL_DIR}..."
  rm -rf "${INSTALL_DIR}"
  git clone "${REPO_URL}" "${INSTALL_DIR}"
fi

cd "${INSTALL_DIR}"

# 4. Install dependencies & build frontend
log_info "Installing workspace dependencies with Bun..."
bun install --frozen-lockfile || bun install

log_info "Building Vue 3 frontend..."
bun run build:frontend

# 5. Generate secure JWT secret if not configured
DATA_DIR="/var/lib/dumpling-panel"
mkdir -p "${DATA_DIR}"
ENV_FILE="${INSTALL_DIR}/.env"
if [[ ! -f "${ENV_FILE}" ]]; then
  JWT_SECRET=$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')
  cat > "${ENV_FILE}" <<EOF
NODE_ENV=production
PORT=${PORT}
DUMPLING_DB_PATH=${DATA_DIR}/dumpling.db
DUMPLING_JWT_SECRET=${JWT_SECRET}
CADDYFILE_PATH=/etc/caddy/Caddyfile
EOF
  chmod 600 "${ENV_FILE}"
  log_ok "Generated ${ENV_FILE} with secure random JWT secret."
fi

# 6. Configure service (systemd or OpenRC on Alpine)
if command -v systemctl >/dev/null 2>&1 && [[ -d /run/systemd/system ]]; then
  log_info "Configuring systemd service (${SERVICE_NAME})..."
  cat > "/etc/systemd/system/${SERVICE_NAME}.service" <<EOF
[Unit]
Description=DumplingPanel Open-Source VPS Management Panel (KaProject Labs)
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=${INSTALL_DIR}
EnvironmentFile=${ENV_FILE}
ExecStart=/usr/local/bin/bun run backend/index.ts
Restart=always
RestartSec=3
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
EOF

  systemctl daemon-reload
  systemctl enable "${SERVICE_NAME}"
  systemctl restart "${SERVICE_NAME}"
elif command -v rc-service >/dev/null 2>&1; then
  log_info "Configuring OpenRC service (${SERVICE_NAME})..."
  cat > "/etc/init.d/${SERVICE_NAME}" <<EOF
#!/sbin/openrc-run
name="DumplingPanel"
description="DumplingPanel Open-Source VPS Management Panel (KaProject Labs)"
command="/usr/local/bin/bun"
command_args="run backend/index.ts"
directory="${INSTALL_DIR}"
command_background="yes"
pidfile="/run/${SERVICE_NAME}.pid"

depend() {
  need net
}

start_pre() {
  set -a
  [ -f "${ENV_FILE}" ] && . "${ENV_FILE}"
  set +a
}
EOF
  chmod +x "/etc/init.d/${SERVICE_NAME}"
  rc-update add "${SERVICE_NAME}" default || true
  rc-service "${SERVICE_NAME}" restart || rc-service "${SERVICE_NAME}" start
else
  log_warn "No systemd or OpenRC detected. Start manually with: cd ${INSTALL_DIR} && set -a && . ./.env && set +a && bun run backend/index.ts"
fi

SERVER_IP=$(hostname -I 2>/dev/null | awk '{print $1}' || echo "127.0.0.1")
echo ""
log_ok "DumplingPanel installed and running! (Copyright (C) 2026 KaProject Labs - GPL-3.0)"
echo -e "  URL     : ${GREEN}http://${SERVER_IP}:${PORT}/setup${NC}"
if command -v systemctl >/dev/null 2>&1 && [[ -d /run/systemd/system ]]; then
  echo -e "  Service : ${BLUE}systemctl status ${SERVICE_NAME}${NC}"
  echo -e "  Logs    : ${BLUE}journalctl -u ${SERVICE_NAME} -f${NC}"
fi
