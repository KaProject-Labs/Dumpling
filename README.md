<div align="center">

# 🥟 DumplingPanel

**Modern, Lightweight, 100% TypeScript Open-Source VPS Management Panel**

Developed by **KaProject Labs** &bull; Built with **Bun**, **Hono**, **Vue 3**, **Tabler.io**, **Xterm.js**, **noVNC**, and **SQLite**

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](./LICENSE)
[![Copyright: KaProject Labs](https://img.shields.io/badge/Copyright-KaProject%20Labs-0ea5e9.svg)](#%EF%B8%8F-copyright--license)
[![Runtime: Bun](https://img.shields.io/badge/Runtime-Bun%201.x-f9f1e1?logo=bun&logoColor=000)](https://bun.sh)
[![Backend: Hono](https://img.shields.io/badge/Backend-Hono-E36002?logo=hono&logoColor=fff)](https://hono.dev)
[![Frontend: Vue 3](https://img.shields.io/badge/Frontend-Vue%203%20%2B%20Tabler.io-42b883?logo=vuedotjs&logoColor=fff)](https://vuejs.org)
[![Multi-Distro](https://img.shields.io/badge/Linux-Debian%20%7C%20RHEL%20%7C%20Arch%20%7C%20Alpine-1793d1?logo=linux&logoColor=fff)](#-supported-linux-distributions)
[![i18n: EN | ID](https://img.shields.io/badge/i18n-EN%20%7C%20ID-blueviolet)](#)

[English Documentation](#-english-documentation) &bull; [Dokumentasi Bahasa Indonesia](#-dokumentasi-bahasa-indonesia) &bull; [Installation](#-1-line-installation) &bull; [Architecture](#-architecture--project-structure)

</div>

---

## 🇬🇧 English Documentation

### 📖 What is DumplingPanel?
**DumplingPanel** is an all-in-one, self-hosted VPS control panel designed to feel as fast and intuitive as a desktop OS while staying lightweight enough to run on a tiny 512MB–1GB VPS. Everything runs from a single **Bun** process serving the **Hono** REST/WebSocket API, **SQLite** storage, and the compiled **Vue 3** web interface.

### ✨ Key Features & How They Work

| Module | What It Does |
| :--- | :--- |
| **🧭 Main Menu & Smooth Login** | After signing in, a brief loading screen prepares your session and lands on a searchable **Main Menu** organizing all server modules by category. |
| **🌐 Multi-VPS Manager** | Maintain a centralized inventory of your remote VPS nodes. Run live TCP health probes with millisecond latency tracking, copy `ssh user@host -p port` commands in one click, and jump straight to remote panels. |
| **🖥️ Desktop UI & Instant noVNC** | Switch between the classic sidebar panel and a windowed **Desktop UI** (`KStyle` or `macOS` theme). Built-in **noVNC** streams Linux GUI apps (like **VS Code**, **Firefox**, **Chromium**) via a pre-warmed `Xvfb :99` + `openbox` + `x11vnc` display bridge over `/ws/vnc`. |
| **🐧 Multi-Distro Support** | Works on both **Debian/Ubuntu** and **Non-Debian/Ubuntu** systems! Automatically detects `apt`, `dnf`, `yum`, `pacman`, `zypper`, and `apk` for package checks, index updates, and automated installation (supporting `systemd` & `OpenRC`). |
| **📊 Real-Time Dashboard** | Streams CPU, RAM, Disk, Network I/O, Load Average/Temperature, and Uptime every 2 seconds over WebSocket (`/ws/metrics`). |
| **💻 Interactive Web Terminal** | Multi-tab **Xterm.js** shell connected to the server via `Bun.spawn` + WebSocket (`/ws/terminal`) with full ANSI color support. |
| **⚙️ Process, Docker & Cron** | Control **PM2** processes and `systemd` services, inspect **Docker** containers/images/logs, and manage **Cron** schedules. |
| **📁 File Manager & Code Editor** | Browse directories, upload/download files, extract `.zip`/`.tar.gz`, and edit configuration files (`.env`, `Caddyfile`, etc.) directly in the browser. |
| **🗄️ Databases & Backups** | Explore SQLite, MySQL, and PostgreSQL databases, and create/download compressed server snapshots. |
| **🔒 Caddy SSL, Firewall & SSH Keys** | Manage Caddy reverse proxy domains with automatic HTTPS, inspect active `LISTEN` ports, run Ping/DNS diagnostics, and manage `~/.ssh/authorized_keys`. |
| **🧩 "New Bowls" Extensions** | Add custom sidebar modules without editing core code: **Live Log Streamer** (game servers & bots), **Script/Webhook Trigger**, or **Iframe Embed**. |
| **🔐 Security & Bilingual UI** | First-run `/setup` wizard (`Bun.password.hash`), `HttpOnly` JWT cookies, full Audit Logs, Dark/Light mode, and instant **EN / ID** language switching. |

---

### 🐧 Supported Linux Distributions

DumplingPanel automatically detects your OS and package manager during installation and inside the **Updates & Runtimes** module:

| Distribution Family | Package Manager | Init System |
| :--- | :--- | :--- |
| **Debian / Ubuntu / Pop!_OS / Linux Mint** | `apt` | `systemd` |
| **RHEL / Rocky Linux / AlmaLinux / Fedora / CentOS** | `dnf` / `yum` | `systemd` |
| **Arch Linux / Manjaro** | `pacman` | `systemd` |
| **openSUSE / SLES** | `zypper` | `systemd` |
| **Alpine Linux** | `apk` | `OpenRC` |

---

### 🚀 1-Line Installation

Run as `root` on any supported Linux VPS:

```bash
curl -fsSL https://raw.githubusercontent.com/dumplingpanel/dumpling-panel/main/install.sh | sudo bash
```

#### Optional: Enable Instant noVNC GUI Streaming (VS Code, Firefox, etc.)
If you want to launch native Linux GUI applications inside DumplingPanel's built-in **noVNC** viewer:

```bash
# Debian / Ubuntu
sudo apt update && sudo apt install -y xvfb x11vnc openbox

# RHEL / Rocky / AlmaLinux / Fedora
sudo dnf install -y xorg-x11-server-Xvfb x11vnc openbox

# Arch Linux / Manjaro
sudo pacman -Sy --noconfirm xorg-server-xvfb x11vnc openbox

# Alpine Linux
sudo apk add xvfb x11vnc openbox
```

---

### ⚙️ Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `8443` | HTTP & WebSocket listening port |
| `DUMPLING_DB_PATH` | `./data/dumpling.db` | Path to SQLite database file |
| `DUMPLING_JWT_SECRET` | *(auto-generated)* | Secret key for signing `HttpOnly` JWT session cookies |
| `CADDYFILE_PATH` | `/etc/caddy/Caddyfile` | Path to Caddy configuration file |
| `NODE_ENV` | `development` | Set to `production` when serving built `frontend/dist` |

---

### 🏗️ Architecture & Project Structure

```text
dumpling/
├── backend/
│   ├── index.ts              # Hono HTTP server, static dist server & Bun WebSocket upgrade
│   ├── auth.ts               # /setup, /login, JWT cookie middleware & password hashing
│   ├── db.ts                 # bun:sqlite schema (users, bowls, vps_nodes, audit_logs, settings)
│   ├── ws-terminal.ts        # WebSocket channels: terminal, metrics, bowl-logs, vnc proxy
│   └── routes/
│       ├── system.ts         # Telemetry, desktop-env detection & instant noVNC app launcher
│       ├── vps.ts            # Multi-VPS CRUD & TCP latency health probes
│       ├── ops.ts            # Multi-distro packages, SSH keys, firewall, backups, network tools
│       ├── bowls.ts          # Custom "New Bowls" modular extension API
│       ├── files.ts          # File manager & archive extraction
│       ├── docker.ts         # Docker container & log management
│       ├── pm2.ts            # PM2 & systemd service control
│       ├── caddy.ts          # Caddyfile visual manager & reload
│       ├── cron.ts           # Crontab scheduler
│       ├── databases.ts      # SQLite / MySQL / PostgreSQL explorer
│       └── settings.ts       # Panel settings & user management
├── frontend/
│   └── src/
│       ├── views/            # Vue 3 pages (MainMenu, MultiVps, Dashboard, Desktop, SshKeys, etc.)
│       ├── components/       # AppLayout, DesktopWindow, Taskbar, Dock, CommandPalette
│       ├── stores/           # Pinia stores (auth, desktop, bowls, theme, toast)
│       ├── desktop/          # Desktop app registry
│       └── i18n/             # English (en.json) & Bahasa Indonesia (id.json)
├── install.sh                # Multi-distro automated installer (systemd & OpenRC)
├── package.json              # Workspace scripts
└── LICENSE                   # GNU General Public License v3.0
```

### 🛠️ Local Development & Production Build

```bash
# 1. Install dependencies
bun install

# 2. Run in development (Backend :8443 + Vite HMR :5173)
bun run dev

# 3. Build frontend & start production server
bun run build:frontend
bun run start
```

---

## 🇮🇩 Dokumentasi Bahasa Indonesia

### 📖 Apa itu DumplingPanel?
**DumplingPanel** adalah panel manajemen VPS open-source yang ringan, cepat, dan 100% TypeScript, dikembangkan oleh **KaProject Labs**. Cukup dengan satu proses **Bun**, Anda mendapatkan API **Hono**, database **SQLite**, WebSocket real-time, terminal browser, serta **Desktop UI** lengkap dengan streaming **noVNC**.

### ✨ Fitur Utama & Cara Kerjanya
- **🧭 Menu Utama & Transisi Login Cepat:** Setelah login berhasil, layar loading singkat muncul lalu langsung membuka **Menu Utama** berisi kartu modul yang bisa dicari dengan cepat.
- **🌐 Manajer Multi-VPS:** Kelola banyak server VPS dari satu dasbor—lengkap dengan cek koneksi TCP & latensi (`ms`), salin perintah SSH sekali klik, dan tautan buka panel remote.
- **🖥️ Desktop UI + noVNC Instan:** Gunakan mode **Desktop UI** berjendela (tema *KStyle* atau *macOS*) dan jalankan aplikasi GUI Linux (seperti **VS Code**, **Firefox**, **Chromium**) langsung via **noVNC** (`Xvfb :99` + `openbox` + `x11vnc`).
- **🐧 Dukungan Debian/Ubuntu & Non-Debian/Ubuntu:** Mendukung `apt` (Debian/Ubuntu), `dnf`/`yum` (RHEL/Rocky/Alma/Fedora/CentOS), `pacman` (Arch/Manjaro), `zypper` (openSUSE), dan `apk` (Alpine Linux + OpenRC).
- **🧩 Sistem Ekstensi "New Bowls":** Tambahkan modul kustom ke sidebar tanpa mengubah kode inti (*Live Log Streamer*, *Script/Webhook Trigger*, *Iframe Embed*).
- **📊 Dasbor, Terminal, File, Docker, Caddy, SSH Keys & Audit:** Semua kebutuhan administrasi VPS tersedia dalam satu antarmuka dwibahasa (**EN / ID**).

### 🚀 Instalasi 1-Baris (Semua Distro Linux yang Didukung)
```bash
curl -fsSL https://raw.githubusercontent.com/dumplingpanel/dumpling-panel/main/install.sh | sudo bash
```

---

## ©️ Copyright & License

**Copyright (C) 2026 KaProject Labs**

This program is free software: you can redistribute it and/or modify it under the terms of the **GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version (GPL-3.0-or-later)**.

See the [LICENSE](./LICENSE) file for the full license text.
