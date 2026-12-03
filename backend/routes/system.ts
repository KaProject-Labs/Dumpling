/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import { Hono } from "hono";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import { requireAuth } from "../auth";
import { db } from "../db";
import type { AuditLogRecord, JwtPayload } from "../types";

export interface SystemMetricsSnapshot {
  timestamp: number;
  hostname: string;
  platform: string;
  release: string;
  arch: string;
  uptimeSeconds: number;
  cpuModel: string;
  cpuCores: number;
  cpuUsagePercent: number;
  loadAverage: [number, number, number];
  memoryTotalBytes: number;
  memoryUsedBytes: number;
  memoryUsagePercent: number;
  diskTotalBytes: number;
  diskUsedBytes: number;
  diskUsagePercent: number;
  networkRxBytesPerSec: number;
  networkTxBytesPerSec: number;
  temperatureCelsius: number | null;
}

let prevCpuTimes = os.cpus().map((c) => c.times);
let prevNetSample: { rx: number; tx: number; ts: number } | null = null;

function sampleCpuUsage(): number {
  const current = os.cpus().map((c) => c.times);
  let idleDelta = 0;
  let totalDelta = 0;
  for (let i = 0; i < current.length; i++) {
    const cur = current[i];
    const prev = prevCpuTimes[i];
    if (!cur || !prev) continue;
    const curTotal = cur.user + cur.nice + cur.sys + cur.idle + cur.irq;
    const prevTotal = prev.user + prev.nice + prev.sys + prev.idle + prev.irq;
    idleDelta += cur.idle - prev.idle;
    totalDelta += curTotal - prevTotal;
  }
  prevCpuTimes = current;
  if (totalDelta <= 0) return 0;
  return Math.round(((totalDelta - idleDelta) / totalDelta) * 1000) / 10;
}

function readLinuxTemperature(): number | null {
  try {
    const thermalPath = "/sys/class/thermal/thermal_zone0/temp";
    if (!existsSync(thermalPath)) return null;
    const raw = Number(readFileSync(thermalPath, "utf8").trim());
    if (Number.isNaN(raw)) return null;
    return Math.round((raw > 1000 ? raw / 1000 : raw) * 10) / 10;
  } catch {
    return null;
  }
}

function readLinuxNetBytes(): { rx: number; tx: number } | null {
  try {
    if (!existsSync("/proc/net/dev")) return null;
    const lines = readFileSync("/proc/net/dev", "utf8").split("\n").slice(2);
    let rx = 0;
    let tx = 0;
    for (const line of lines) {
      const parts = line.trim().split(/[:\s]+/);
      if (parts.length < 10) continue;
      const iface = parts[0];
      if (!iface || iface === "lo") continue;
      rx += Number(parts[1] ?? 0);
      tx += Number(parts[9] ?? 0);
    }
    return { rx, tx };
  } catch {
    return null;
  }
}

async function readDiskUsage(): Promise<{ total: number; used: number; percent: number }> {
  if (process.platform === "win32") {
    return { total: 0, used: 0, percent: 0 };
  }
  try {
    const proc = Bun.spawn(["df", "-B1", "/"], { stdout: "pipe", stderr: "ignore" });
    const text = await new Response(proc.stdout).text();
    await proc.exited;
    const lines = text.trim().split("\n");
    const row = lines[1]?.trim().split(/\s+/);
    if (row && row.length >= 4) {
      const total = Number(row[1] ?? 0);
      const used = Number(row[2] ?? 0);
      const percent = total > 0 ? Math.round((used / total) * 1000) / 10 : 0;
      return { total, used, percent };
    }
  } catch {
    // ignore
  }
  return { total: 0, used: 0, percent: 0 };
}

export async function collectSystemMetrics(): Promise<SystemMetricsSnapshot> {
  const cpus = os.cpus();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const disk = await readDiskUsage();

  let rxPerSec = 0;
  let txPerSec = 0;
  const netNow = readLinuxNetBytes();
  const now = Date.now();
  if (netNow) {
    if (prevNetSample) {
      const dt = Math.max(0.5, (now - prevNetSample.ts) / 1000);
      rxPerSec = Math.max(0, Math.round((netNow.rx - prevNetSample.rx) / dt));
      txPerSec = Math.max(0, Math.round((netNow.tx - prevNetSample.tx) / dt));
    }
    prevNetSample = { rx: netNow.rx, tx: netNow.tx, ts: now };
  }

  const load = os.loadavg();
  return {
    timestamp: now,
    hostname: os.hostname(),
    platform: os.platform(),
    release: os.release(),
    arch: os.arch(),
    uptimeSeconds: Math.floor(os.uptime()),
    cpuModel: cpus[0]?.model ?? "Unknown CPU",
    cpuCores: cpus.length,
    cpuUsagePercent: sampleCpuUsage(),
    loadAverage: [
      Math.round((load[0] ?? 0) * 100) / 100,
      Math.round((load[1] ?? 0) * 100) / 100,
      Math.round((load[2] ?? 0) * 100) / 100,
    ],
    memoryTotalBytes: totalMem,
    memoryUsedBytes: usedMem,
    memoryUsagePercent: totalMem > 0 ? Math.round((usedMem / totalMem) * 1000) / 10 : 0,
    diskTotalBytes: disk.total,
    diskUsedBytes: disk.used,
    diskUsagePercent: disk.percent,
    networkRxBytesPerSec: rxPerSec,
    networkTxBytesPerSec: txPerSec,
    temperatureCelsius: readLinuxTemperature(),
  };
}

export interface ListeningPort {
  protocol: string;
  localAddress: string;
  port: string;
  process: string;
  state: string;
}

export const systemRoutes = new Hono<{ Variables: { user: JwtPayload } }>();
systemRoutes.use("*", requireAuth);

systemRoutes.get("/overview", async (c) => {
  const metrics = await collectSystemMetrics();
  return c.json(metrics);
});

systemRoutes.get("/ports", async (c) => {
  const ports: ListeningPort[] = [];
  try {
    if (process.platform === "win32") {
      const proc = Bun.spawn(["netstat", "-ano"], { stdout: "pipe", stderr: "ignore" });
      const text = await new Response(proc.stdout).text();
      await proc.exited;
      for (const line of text.split(/\r?\n/)) {
        const parts = line.trim().split(/\s+/);
        if (parts.length >= 4 && parts[3] === "LISTENING") {
          const addr = parts[1] ?? "";
          const lastColon = addr.lastIndexOf(":");
          ports.push({
            protocol: (parts[0] ?? "tcp").toLowerCase(),
            localAddress: addr.slice(0, lastColon),
            port: addr.slice(lastColon + 1),
            process: `PID ${parts[4] ?? "-"}`,
            state: "LISTEN",
          });
        }
      }
    } else {
      const proc = Bun.spawn(["ss", "-tulpnH"], { stdout: "pipe", stderr: "ignore" });
      const text = await new Response(proc.stdout).text();
      await proc.exited;
      for (const line of text.split(/\r?\n/)) {
        if (!line.trim()) continue;
        const parts = line.trim().split(/\s+/);
        const proto = parts[0] ?? "tcp";
        const state = parts[1] ?? "LISTEN";
        const local = parts[4] ?? "";
        const procInfo = parts.slice(6).join(" ") || "-";
        const lastColon = local.lastIndexOf(":");
        ports.push({
          protocol: proto,
          localAddress: lastColon > -1 ? local.slice(0, lastColon) : local,
          port: lastColon > -1 ? local.slice(lastColon + 1) : "",
          process: procInfo,
          state,
        });
      }
    }
  } catch {
    // ignore
  }
  return c.json({ ports });
});

systemRoutes.get("/audit-logs", (c) => {
  const limit = Math.min(Number(c.req.query("limit") ?? 100), 500);
  const logs = db
    .query<AuditLogRecord, [number]>(
      "SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?"
    )
    .all(limit);
  return c.json({ logs });
});

systemRoutes.get("/desktop-env", (c) => {
  let osName = process.platform === "win32" ? "Windows" : os.type();
  let osSlug = process.platform === "win32" ? "windows" : "linux";

  if (process.platform === "linux" && existsSync("/etc/os-release")) {
    try {
      const osRel = readFileSync("/etc/os-release", "utf8");
      const pretty = /^PRETTY_NAME="?([^"\n]+)"?/m.exec(osRel)?.[1];
      const id = /^ID="?([^"\n]+)"?/m.exec(osRel)?.[1]?.toLowerCase();
      if (pretty) osName = pretty;
      if (id) osSlug = id;
    } catch {
      // ignore
    }
  }

  const deCandidates = [
    { name: "KDE Plasma", bin: "plasmashell" },
    { name: "XFCE", bin: "xfce4-session" },
    { name: "GNOME", bin: "gnome-shell" },
    { name: "LXDE", bin: "lxsession" },
    { name: "MATE", bin: "mate-session" },
    { name: "i3", bin: "i3" },
    { name: "Openbox", bin: "openbox" },
  ];
  const detectedEnvs = deCandidates
    .filter((d) => Boolean(Bun.which(d.bin)))
    .map((d) => d.name);

  const displayTools = ["x11vnc", "vncserver", "websockify", "novnc_proxy", "xrdp", "Xorg"]
    .map((bin) => ({ name: bin, installed: Boolean(Bun.which(bin)) }));

  const appBins = [
    { name: "System Monitor (htop)", bin: "htop", category: "Monitor", interactive: true },
    { name: "Resource Monitor (btop)", bin: "btop", category: "Monitor", interactive: true },
    { name: "System Info (neofetch)", bin: "neofetch", category: "System", interactive: true },
    { name: "Fastfetch", bin: "fastfetch", category: "System", interactive: true },
    { name: "Midnight Commander", bin: "mc", category: "Files", interactive: true },
    { name: "Nano Editor", bin: "nano", category: "Editor", interactive: true },
    { name: "Vim Editor", bin: "vim", category: "Editor", interactive: true },
    { name: "Python REPL", bin: "python3", category: "Runtime", interactive: true },
    { name: "Node.js REPL", bin: "node", category: "Runtime", interactive: true },
    { name: "Bun Runtime", bin: "bun", category: "Runtime", interactive: true },
    { name: "Git", bin: "git", category: "Dev", interactive: false },
    { name: "Firefox", bin: "firefox", category: "Browser", interactive: false },
    { name: "Chromium", bin: "chromium", category: "Browser", interactive: false },
    { name: "VS Code", bin: "code", category: "Editor", interactive: false },
    { name: "GIMP", bin: "gimp", category: "Graphics", interactive: false },
    { name: "VLC", bin: "vlc", category: "Media", interactive: false },
  ];

  const installedApps: Array<{
    name: string;
    exec: string;
    category: string;
    interactive: boolean;
  }> = [];

  for (const app of appBins) {
    if (Bun.which(app.bin)) {
      installedApps.push({
        name: app.name,
        exec: app.bin,
        category: app.category,
        interactive: app.interactive,
      });
    }
  }

  const desktopDir = "/usr/share/applications";
  if (process.platform === "linux" && existsSync(desktopDir)) {
    try {
      const files = readdirSync(desktopDir).filter((f) => f.endsWith(".desktop")).slice(0, 60);
      for (const file of files) {
        const raw = readFileSync(`${desktopDir}/${file}`, "utf8");
        if (/NoDisplay=true/i.test(raw)) continue;
        const nameMatch = /^Name=(.+)$/m.exec(raw);
        const execMatch = /^Exec=(.+)$/m.exec(raw);
        const catMatch = /^Categories=([^;\n]+)/m.exec(raw);
        const termMatch = /^Terminal=true/im.test(raw);
        if (nameMatch?.[1] && execMatch?.[1]) {
          const appName = nameMatch[1].trim();
          if (!installedApps.some((a) => a.name === appName)) {
            installedApps.push({
              name: appName,
              exec: execMatch[1].trim().split(" ")[0] ?? file,
              category: catMatch?.[1]?.trim() || "Desktop",
              interactive: termMatch,
            });
          }
        }
        if (installedApps.length >= 40) break;
      }
    } catch {
      // ignore permission errors
    }
  }

  // Pre-warm virtual display & x11vnc in the background so GUI apps open instantly via noVNC
  if (process.platform === "linux" && Bun.which("Xvfb") && Bun.which("x11vnc")) {
    void ensureVncDisplayReady();
  }

  return c.json({
    platform: process.platform,
    hostname: os.hostname(),
    osName,
    osSlug,
    detectedEnvs,
    displayTools,
    installedApps,
  });
});

function isTcpPortOpen(host: string, port: number, timeoutMs = 200): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      resolve(false);
    }, timeoutMs);
    socket.once("connect", () => {
      clearTimeout(timer);
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => {
      clearTimeout(timer);
      resolve(false);
    });
  });
}

async function waitForTcpPort(host: string, port: number, maxWaitMs = 2000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    if (await isTcpPortOpen(host, port, 150)) return true;
    await Bun.sleep(80);
  }
  return false;
}

function getDisplayBridgeInstallHint(): string {
  if (process.platform !== "linux") {
    return "Server GUI streaming requires Linux with Xvfb + x11vnc (or Xpra)";
  }
  if (Bun.which("apt-get")) return "sudo apt update && sudo apt install -y xvfb x11vnc openbox";
  if (Bun.which("dnf")) return "sudo dnf install -y xorg-x11-server-Xvfb x11vnc openbox";
  if (Bun.which("pacman")) return "sudo pacman -Sy --noconfirm xorg-server-xvfb x11vnc openbox";
  if (Bun.which("zypper")) return "sudo zypper install -y xorg-x11-server-Xvfb x11vnc openbox";
  if (Bun.which("apk")) return "sudo apk add xvfb x11vnc openbox";
  return "Install xvfb, x11vnc, and openbox using your distribution's package manager";
}

function buildAppLaunchArgs(execCmd: string, binPath: string): string[] {
  const base = execCmd.split("/").pop()?.toLowerCase() ?? "";
  const isRoot = typeof process.getuid === "function" && process.getuid() === 0;
  if (base === "code" || base === "code-insiders") {
    const args = [binPath, "--disable-gpu"];
    if (isRoot) {
      args.push("--no-sandbox", "--user-data-dir=/root/.vscode-dumpling");
    }
    return args;
  }
  if (isRoot && (base.includes("chromium") || base.includes("chrome") || base.includes("brave"))) {
    return [binPath, "--no-sandbox", "--disable-gpu"];
  }
  return [binPath];
}

async function ensureVncDisplayReady(): Promise<boolean> {
  if (process.platform !== "linux" || !Bun.which("Xvfb") || !Bun.which("x11vnc")) {
    return false;
  }
  if (await isTcpPortOpen("127.0.0.1", 5900, 120)) {
    return true;
  }
  if (!existsSync("/tmp/.X99-lock")) {
    Bun.spawn(["Xvfb", ":99", "-screen", "0", "1280x800x24", "-ac"], {
      stdout: "ignore",
      stderr: "ignore",
    });
    await Bun.sleep(120);
  }
  const wm = Bun.which("openbox") || Bun.which("fluxbox");
  if (wm) {
    Bun.spawn([wm], {
      env: { ...process.env, DISPLAY: ":99" },
      stdout: "ignore",
      stderr: "ignore",
    });
  }
  Bun.spawn(
    [
      "x11vnc",
      "-display",
      ":99",
      "-rfbport",
      "5900",
      "-forever",
      "-nopw",
      "-shared",
      "-quiet",
      "-noxdamage",
      "-wait",
      "5",
      "-defer",
      "5",
    ],
    { stdout: "ignore", stderr: "ignore" }
  );
  return waitForTcpPort("127.0.0.1", 5900, 2000);
}

systemRoutes.post("/desktop-env/launch", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    exec?: string;
    name?: string;
  };
  const execCmd = body.exec?.trim() ?? "";
  if (!execCmd || !/^[a-zA-Z0-9._/-]+$/.test(execCmd)) {
    return c.json({ ok: false, error: "Invalid application executable" }, 400);
  }

  const binPath = Bun.which(execCmd);
  if (!binPath) {
    return c.json({ ok: false, error: `Executable '${execCmd}' not found on server` }, 404);
  }

  // Prefer built-in noVNC via Xvfb + x11vnc on Linux for instant display streaming
  if (process.platform === "linux" && Bun.which("Xvfb") && Bun.which("x11vnc")) {
    try {
      await ensureVncDisplayReady();

      const appArgs = buildAppLaunchArgs(execCmd, binPath);
      Bun.spawn(appArgs, {
        env: { ...process.env, DISPLAY: ":99" },
        stdout: "ignore",
        stderr: "ignore",
      });

      return c.json({
        ok: true,
        mode: "novnc",
        vncPort: 5900,
        message: `Launched ${body.name || execCmd} on virtual display :99 (noVNC ready)`,
      });
    } catch (err) {
      return c.json({
        ok: false,
        error: err instanceof Error ? err.message : "Failed to start Xvfb/noVNC app",
      });
    }
  }

  // Fallback: Xpra HTML5 virtual display on :100 (port 14500)
  if (process.platform === "linux" && Bun.which("xpra")) {
    try {
      Bun.spawn(
        [
          "xpra",
          "start",
          ":100",
          "--bind-tcp=0.0.0.0:14500",
          "--html=on",
          "--daemon=yes",
          `--start-child=${binPath}`,
        ],
        { stdout: "ignore", stderr: "ignore" }
      );
      return c.json({
        ok: true,
        mode: "xpra",
        streamPort: 14500,
        message: `Launched ${body.name || execCmd} on Xpra virtual display :100`,
      });
    } catch (err) {
      return c.json({
        ok: false,
        error: err instanceof Error ? err.message : "Failed to start Xpra session",
      });
    }
  }

  return c.json({
    ok: false,
    needsDisplayBridge: true,
    installHint: getDisplayBridgeInstallHint(),
  });
});
