/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */

import { Hono } from "hono";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { connect as tlsConnect } from "node:tls";
import { getClientIp, requireAuth } from "../auth";
import { logAudit } from "../db";
import type { JwtPayload } from "../types";

export const opsRoutes = new Hono<{ Variables: { user: JwtPayload } }>();
opsRoutes.use("*", requireAuth);

// ─── 1. UFW FIREWALL MANAGER ────────────────────────────────────────────────────
opsRoutes.get("/firewall", async (c) => {
  if (process.platform !== "linux") {
    return c.json({ available: false, status: "unsupported", rules: [] });
  }
  try {
    const proc = Bun.spawn(["ufw", "status", "numbered"], {
      stdout: "pipe",
      stderr: "ignore",
    });
    const out = await new Response(proc.stdout).text();
    const code = await proc.exited;
    if (code !== 0) {
      return c.json({ available: false, status: "unavailable", rules: [] });
    }
    const active = /^Status:\s*active/m.test(out);
    const rules: Array<{ num: number; rule: string }> = [];
    for (const line of out.split(/\r?\n/)) {
      const m = /^\[\s*(\d+)\]\s+(.+)$/.exec(line.trim());
      if (m?.[1] && m[2]) {
        rules.push({ num: Number(m[1]), rule: m[2].trim() });
      }
    }
    return c.json({ available: true, status: active ? "active" : "inactive", rules, raw: out });
  } catch {
    return c.json({ available: false, status: "unavailable", rules: [] });
  }
});

opsRoutes.post("/firewall/rule", async (c) => {
  const user = c.get("user");
  const body = await c.req
    .json<{ action?: "allow" | "deny"; port?: string; proto?: "tcp" | "udp" | "any" }>()
    .catch(() => ({}));
  const action = body.action === "deny" ? "deny" : "allow";
  const port = body.port?.trim() ?? "";
  if (!/^\d+(?::\d+)?$/.test(port)) {
    return c.json({ error: "Invalid port format (e.g. 80 or 8000:8010)" }, 400);
  }
  const target = body.proto && body.proto !== "any" ? `${port}/${body.proto}` : port;
  const proc = Bun.spawn(["ufw", action, target], { stdout: "pipe", stderr: "pipe" });
  const stdout = await new Response(proc.stdout).text();
  const stderr = await new Response(proc.stderr).text();
  const code = await proc.exited;

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "UFW_RULE_ADD",
    target: `${action} ${target}`,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: code === 0, output: stdout || stderr });
});

opsRoutes.delete("/firewall/rule/:num", async (c) => {
  const user = c.get("user");
  const num = c.req.param("num");
  if (!/^\d+$/.test(num)) {
    return c.json({ error: "Invalid rule number" }, 400);
  }
  const proc = Bun.spawn(["ufw", "--force", "delete", num], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const out = await new Response(proc.stdout).text();
  const code = await proc.exited;

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "UFW_RULE_DELETE",
    target: `#${num}`,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: code === 0, output: out });
});

// ─── 2. SSH AUTHORIZED KEYS MANAGER ─────────────────────────────────────────────
const AUTH_KEYS_PATH = join(homedir(), ".ssh", "authorized_keys");

opsRoutes.get("/ssh-keys", (c) => {
  if (!existsSync(AUTH_KEYS_PATH)) {
    return c.json({ path: AUTH_KEYS_PATH, keys: [] });
  }
  const lines = readFileSync(AUTH_KEYS_PATH, "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));
  const keys = lines.map((raw, index) => {
    const parts = raw.split(/\s+/);
    return {
      index,
      type: parts[0] ?? "ssh-rsa",
      fingerprint: (parts[1] ?? "").slice(0, 28) + "...",
      comment: parts.slice(2).join(" ") || "no-comment",
      raw,
    };
  });
  return c.json({ path: AUTH_KEYS_PATH, keys });
});

opsRoutes.post("/ssh-keys", async (c) => {
  const user = c.get("user");
  const body = await c.req.json<{ publicKey?: string }>().catch(() => ({}));
  const key = body.publicKey?.trim() ?? "";
  if (!key.startsWith("ssh-") && !key.startsWith("ecdsa-")) {
    return c.json({ error: "Invalid SSH public key format" }, 400);
  }
  mkdirSync(join(homedir(), ".ssh"), { recursive: true, mode: 0o700 });
  const existing = existsSync(AUTH_KEYS_PATH) ? readFileSync(AUTH_KEYS_PATH, "utf8") : "";
  const next = existing.trimEnd() + (existing.trim().length ? "\n" : "") + key + "\n";
  writeFileSync(AUTH_KEYS_PATH, next, { mode: 0o600 });

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "SSH_KEY_ADD",
    target: key.split(/\s+/)[2] || "ssh-key",
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true });
});

opsRoutes.delete("/ssh-keys/:index", (c) => {
  const user = c.get("user");
  const idx = Number(c.req.param("index"));
  if (!existsSync(AUTH_KEYS_PATH)) {
    return c.json({ error: "authorized_keys not found" }, 404);
  }
  const lines = readFileSync(AUTH_KEYS_PATH, "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));
  if (idx < 0 || idx >= lines.length) {
    return c.json({ error: "Key index out of range" }, 404);
  }
  lines.splice(idx, 1);
  writeFileSync(AUTH_KEYS_PATH, lines.join("\n") + (lines.length ? "\n" : ""), {
    mode: 0o600,
  });

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "SSH_KEY_DELETE",
    target: `#${idx}`,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true });
});

// ─── 3. SYSTEM PACKAGES & RUNTIMES ──────────────────────────────────────────────
async function cmdVersion(cmd: string[]): Promise<string | null> {
  try {
    const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "ignore" });
    const out = (await new Response(proc.stdout).text()).trim();
    const code = await proc.exited;
    return code === 0 ? out.split(/\r?\n/)[0] ?? null : null;
  } catch {
    return null;
  }
}

type PackageManager = "apt" | "dnf" | "yum" | "pacman" | "zypper" | "apk" | "unknown";

function detectPackageManager(): PackageManager {
  if (process.platform !== "linux") return "unknown";
  if (Bun.which("apt-get")) return "apt";
  if (Bun.which("dnf")) return "dnf";
  if (Bun.which("yum")) return "yum";
  if (Bun.which("pacman")) return "pacman";
  if (Bun.which("zypper")) return "zypper";
  if (Bun.which("apk")) return "apk";
  return "unknown";
}

opsRoutes.get("/packages", async (c) => {
  const runtimes = {
    bun: await cmdVersion(["bun", "--version"]),
    node: await cmdVersion(["node", "--version"]),
    caddy: await cmdVersion(["caddy", "version"]),
    docker: await cmdVersion(["docker", "--version"]),
    git: await cmdVersion(["git", "--version"]),
    pm2: await cmdVersion(["pm2", "--version"]),
  };

  const packageManager = detectPackageManager();
  let upgradable: string[] = [];
  if (packageManager !== "unknown") {
    try {
      const cmdMap: Record<Exclude<PackageManager, "unknown">, string[]> = {
        apt: ["apt", "list", "--upgradable"],
        dnf: ["dnf", "check-update", "-q"],
        yum: ["yum", "check-update", "-q"],
        pacman: ["pacman", "-Qu"],
        zypper: ["zypper", "--quiet", "list-updates"],
        apk: ["apk", "version", "-l", "<"],
      };
      const proc = Bun.spawn(cmdMap[packageManager], {
        stdout: "pipe",
        stderr: "ignore",
      });
      const out = await new Response(proc.stdout).text();
      await proc.exited;
      upgradable = out
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !l.startsWith("Listing") && !l.startsWith("Installed"))
        .slice(0, 100);
    } catch {
      // ignore if package check returns non-zero or fails
    }
  }
  return c.json({ runtimes, upgradable, packageManager });
});

opsRoutes.post("/packages/update", async (c) => {
  const user = c.get("user");
  const packageManager = detectPackageManager();
  if (packageManager === "unknown") {
    return c.json({ ok: false, output: "No supported Linux package manager detected (apt, dnf, yum, pacman, zypper, apk)." });
  }
  const updateCmdMap: Record<Exclude<PackageManager, "unknown">, string[]> = {
    apt: ["apt-get", "update"],
    dnf: ["dnf", "makecache", "-q"],
    yum: ["yum", "makecache", "-q"],
    pacman: ["pacman", "-Sy", "--noconfirm"],
    zypper: ["zypper", "--non-interactive", "refresh"],
    apk: ["apk", "update"],
  };
  const cmd = updateCmdMap[packageManager];
  const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" });
  const stdout = await new Response(proc.stdout).text();
  const stderr = await new Response(proc.stderr).text();
  const code = await proc.exited;

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "PKG_UPDATE",
    target: cmd.join(" "),
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: code === 0, packageManager, output: [stdout, stderr].filter(Boolean).join("\n") });
});

// ─── 4. NETWORK DIAGNOSTICS ─────────────────────────────────────────────────────
opsRoutes.get("/network/public-ip", async (c) => {
  try {
    const resp = await fetch("https://ipinfo.io/json");
    const data = (await resp.json()) as Record<string, string>;
    return c.json({ ok: true, info: data });
  } catch {
    return c.json({ ok: false, info: {} });
  }
});

opsRoutes.post("/network/ping", async (c) => {
  const body = await c.req.json<{ host?: string }>().catch(() => ({}));
  const host = body.host?.trim() ?? "";
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) {
    return c.json({ error: "Invalid hostname or IP" }, 400);
  }
  const args =
    process.platform === "win32"
      ? ["ping", "-n", "4", host]
      : ["ping", "-c", "4", host];
  const proc = Bun.spawn(args, { stdout: "pipe", stderr: "pipe" });
  const stdout = await new Response(proc.stdout).text();
  const stderr = await new Response(proc.stderr).text();
  await proc.exited;
  return c.json({ output: stdout || stderr });
});

opsRoutes.post("/network/dns", async (c) => {
  const body = await c.req.json<{ domain?: string }>().catch(() => ({}));
  const domain = body.domain?.trim() ?? "";
  if (!/^[a-zA-Z0-9.-]+$/.test(domain)) {
    return c.json({ error: "Invalid domain" }, 400);
  }
  const proc = Bun.spawn(["nslookup", domain], { stdout: "pipe", stderr: "pipe" });
  const stdout = await new Response(proc.stdout).text();
  const stderr = await new Response(proc.stderr).text();
  await proc.exited;
  return c.json({ output: stdout || stderr });
});

opsRoutes.post("/network/http", async (c) => {
  const body = await c.req.json<{ url?: string }>().catch(() => ({}));
  const url = body.url?.trim() ?? "";
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    return c.json({ error: "URL must start with http:// or https://" }, 400);
  }
  const start = performance.now();
  try {
    const resp = await fetch(url, { method: "HEAD" });
    const ms = Math.round(performance.now() - start);
    return c.json({ ok: resp.ok, status: resp.status, latencyMs: ms });
  } catch (err) {
    return c.json({
      ok: false,
      status: 0,
      latencyMs: Math.round(performance.now() - start),
      error: err instanceof Error ? err.message : "Request failed",
    });
  }
});

// ─── 5. BACKUP & SNAPSHOT MANAGER ───────────────────────────────────────────────
const BACKUP_DIR = resolve(process.env.DUMPLING_BACKUP_DIR ?? "./data/backups");

opsRoutes.get("/backups", (c) => {
  mkdirSync(BACKUP_DIR, { recursive: true });
  const files = readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith(".tar.gz") || f.endsWith(".db"))
    .map((name) => {
      const st = statSync(join(BACKUP_DIR, name));
      return {
        name,
        size: st.size,
        createdAt: st.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return c.json({ backupDir: BACKUP_DIR, backups: files });
});

opsRoutes.post("/backups", async (c) => {
  const user = c.get("user");
  const body = await c.req
    .json<{ sourcePath?: string; label?: string }>()
    .catch(() => ({}));
  const sourcePath = resolve(body.sourcePath?.trim() || ".");
  if (!existsSync(sourcePath)) {
    return c.json({ error: "Source path not found" }, 404);
  }
  mkdirSync(BACKUP_DIR, { recursive: true });
  const safeLabel = (body.label?.trim() || basename(sourcePath) || "snapshot").replace(
    /[^a-zA-Z0-9_-]+/g,
    "-"
  );
  const fileName = `${safeLabel}-${Date.now()}.tar.gz`;
  const dest = join(BACKUP_DIR, fileName);

  const proc = Bun.spawn(["tar", "-czf", dest, "-C", sourcePath, "."], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const stderr = await new Response(proc.stderr).text();
  const code = await proc.exited;

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "BACKUP_CREATE",
    target: fileName,
    details: `Source: ${sourcePath}`,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: code === 0, fileName, error: stderr || undefined });
});

opsRoutes.get("/backups/download/:name", (c) => {
  const name = basename(c.req.param("name"));
  const filePath = join(BACKUP_DIR, name);
  if (!existsSync(filePath)) {
    return c.json({ error: "Backup not found" }, 404);
  }
  return new Response(Bun.file(filePath), {
    headers: { "Content-Disposition": `attachment; filename="${name}"` },
  });
});

opsRoutes.delete("/backups/:name", (c) => {
  const user = c.get("user");
  const name = basename(c.req.param("name"));
  const filePath = join(BACKUP_DIR, name);
  if (existsSync(filePath)) {
    rmSync(filePath);
    logAudit({
      userId: user.sub,
      username: user.username,
      action: "BACKUP_DELETE",
      target: name,
      ipAddress: getClientIp(c),
    });
  }
  return c.json({ ok: true });
});

// ─── 6. SSL CERTIFICATE CHECKER ─────────────────────────────────────────────────
opsRoutes.post("/ssl-check", async (c) => {
  const body = await c.req.json<{ domain?: string; port?: number }>().catch(() => ({}));
  const domain = body.domain?.trim() ?? "";
  const port = body.port ?? 443;
  if (!/^[a-zA-Z0-9.-]+$/.test(domain)) {
    return c.json({ error: "Invalid domain" }, 400);
  }

  return new Promise<Response>((resolveResp) => {
    const socket = tlsConnect(
      { host: domain, port, servername: domain, rejectUnauthorized: false },
      () => {
        const cert = socket.getPeerCertificate();
        socket.end();
        const validTo = cert.valid_to ? new Date(cert.valid_to) : null;
        const daysRemaining = validTo
          ? Math.floor((validTo.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
          : null;
        resolveResp(
          c.json({
            ok: true,
            subject: cert.subject?.CN ?? domain,
            issuer: cert.issuer?.O ?? cert.issuer?.CN ?? "Unknown",
            validFrom: cert.valid_from,
            validTo: cert.valid_to,
            daysRemaining,
          })
        );
      }
    );
    socket.setTimeout(5000, () => {
      socket.destroy();
      resolveResp(c.json({ ok: false, error: "TLS connection timed out" }, 504));
    });
    socket.on("error", (err) => {
      resolveResp(c.json({ ok: false, error: err.message }, 502));
    });
  });
});

// ─── 7. LIVE TOP OS PROCESSES & KILL SIGNAL ─────────────────────────────────────
opsRoutes.get("/top", async (c) => {
  if (process.platform === "win32") {
    const proc = Bun.spawn(
      ["powershell", "-Command", "Get-Process | Sort-Object CPU -Descending | Select-Object -First 40 Id,ProcessName,CPU,WorkingSet64 | ConvertTo-Json"],
      { stdout: "pipe", stderr: "ignore" }
    );
    const out = await new Response(proc.stdout).text();
    await proc.exited;
    const raw = JSON.parse(out || "[]") as Array<{
      Id: number;
      ProcessName: string;
      CPU: number | null;
      WorkingSet64: number;
    }>;
    const processes = raw.map((p) => ({
      pid: p.Id,
      user: "system",
      cpu: p.CPU ? p.CPU.toFixed(1) : "0.0",
      mem: (p.WorkingSet64 / 1024 / 1024).toFixed(1) + " MB",
      command: p.ProcessName,
    }));
    return c.json({ processes });
  }

  const proc = Bun.spawn(["ps", "aux", "--sort=-%cpu"], {
    stdout: "pipe",
    stderr: "ignore",
  });
  const out = await new Response(proc.stdout).text();
  await proc.exited;
  const processes = out
    .split(/\r?\n/)
    .slice(1, 51)
    .filter((l) => l.trim().length > 0)
    .map((line) => {
      const parts = line.trim().split(/\s+/);
      return {
        user: parts[0] ?? "",
        pid: Number(parts[1] ?? 0),
        cpu: `${parts[2] ?? "0"}%`,
        mem: `${parts[3] ?? "0"}%`,
        command: parts.slice(10).join(" "),
      };
    });
  return c.json({ processes });
});

opsRoutes.post("/top/kill", async (c) => {
  const user = c.get("user");
  const body = await c.req
    .json<{ pid?: number; signal?: "SIGTERM" | "SIGKILL" }>()
    .catch(() => ({}));
  const pid = Number(body.pid);
  if (!pid || pid <= 1) {
    return c.json({ error: "Invalid PID" }, 400);
  }
  const signal = body.signal === "SIGKILL" ? "SIGKILL" : "SIGTERM";
  try {
    process.kill(pid, signal);
    logAudit({
      userId: user.sub,
      username: user.username,
      action: `PROCESS_${signal}`,
      target: `PID ${pid}`,
      ipAddress: getClientIp(c),
    });
    return c.json({ ok: true });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Kill failed" }, 500);
  }
});
