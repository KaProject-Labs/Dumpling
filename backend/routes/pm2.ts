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
import { getClientIp, requireAuth } from "../auth";
import { logAudit } from "../db";
import type { JwtPayload } from "../types";

export const pm2Routes = new Hono<{ Variables: { user: JwtPayload } }>();
pm2Routes.use("*", requireAuth);

pm2Routes.get("/list", async (c) => {
  try {
    const proc = Bun.spawn(["pm2", "jlist"], { stdout: "pipe", stderr: "pipe" });
    const stdout = await new Response(proc.stdout).text();
    const exitCode = await proc.exited;
    if (exitCode !== 0) {
      return c.json({ available: false, processes: [] });
    }
    const raw = JSON.parse(stdout || "[]") as Array<{
      pm_id: number;
      name: string;
      monit?: { memory?: number; cpu?: number };
      pm2_env?: {
        status?: string;
        pm_uptime?: number;
        restart_time?: number;
        exec_interpreter?: string;
      };
    }>;
    const processes = raw.map((p) => ({
      id: p.pm_id,
      name: p.name,
      status: p.pm2_env?.status ?? "unknown",
      cpu: p.monit?.cpu ?? 0,
      memoryBytes: p.monit?.memory ?? 0,
      restarts: p.pm2_env?.restart_time ?? 0,
      uptimeMs: p.pm2_env?.pm_uptime ? Date.now() - p.pm2_env.pm_uptime : 0,
      interpreter: p.pm2_env?.exec_interpreter ?? "node",
    }));
    return c.json({ available: true, processes });
  } catch {
    return c.json({ available: false, processes: [] });
  }
});

pm2Routes.post("/:name/:action", async (c) => {
  const user = c.get("user");
  const name = c.req.param("name");
  const action = c.req.param("action");

  if (!["start", "restart", "stop", "delete"].includes(action)) {
    return c.json({ error: "Invalid PM2 action" }, 400);
  }

  const proc = Bun.spawn(["pm2", action, name], { stdout: "pipe", stderr: "pipe" });
  const stdout = await new Response(proc.stdout).text();
  const stderr = await new Response(proc.stderr).text();
  const exitCode = await proc.exited;

  logAudit({
    userId: user.sub,
    username: user.username,
    action: `PM2_${action.toUpperCase()}`,
    target: name,
    ipAddress: getClientIp(c),
  });

  return c.json({
    ok: exitCode === 0,
    output: stdout || stderr,
  });
});

pm2Routes.get("/logs/:name", async (c) => {
  const name = c.req.param("name");
  const lines = Math.min(Number(c.req.query("lines") ?? 100), 500);
  try {
    const proc = Bun.spawn(["pm2", "logs", name, "--nostream", "--lines", String(lines)], {
      stdout: "pipe",
      stderr: "pipe",
    });
    const stdout = await new Response(proc.stdout).text();
    const stderr = await new Response(proc.stderr).text();
    await proc.exited;
    return c.json({ logs: [stdout, stderr].filter(Boolean).join("\n") });
  } catch {
    return c.json({ logs: "" });
  }
});

pm2Routes.get("/systemd", async (c) => {
  if (process.platform !== "linux") {
    return c.json({ available: false, services: [] });
  }
  try {
    const proc = Bun.spawn(
      ["systemctl", "list-units", "--type=service", "--all", "--no-pager", "--plain", "--output=json"],
      { stdout: "pipe", stderr: "ignore" }
    );
    const stdout = await new Response(proc.stdout).text();
    const exitCode = await proc.exited;
    if (exitCode !== 0) {
      return c.json({ available: false, services: [] });
    }
    const parsed = JSON.parse(stdout || "[]") as Array<{
      unit: string;
      load: string;
      active: string;
      sub: string;
      description: string;
    }>;
    return c.json({ available: true, services: parsed.slice(0, 120) });
  } catch {
    return c.json({ available: false, services: [] });
  }
});

pm2Routes.post("/systemd/:service/:action", async (c) => {
  const user = c.get("user");
  const service = c.req.param("service");
  const action = c.req.param("action");

  if (!["start", "restart", "stop"].includes(action)) {
    return c.json({ error: "Invalid systemd action" }, 400);
  }
  if (!/^[a-zA-Z0-9._@-]+$/.test(service)) {
    return c.json({ error: "Invalid service name" }, 400);
  }

  const proc = Bun.spawn(["systemctl", action, service], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const stderr = await new Response(proc.stderr).text();
  const exitCode = await proc.exited;

  logAudit({
    userId: user.sub,
    username: user.username,
    action: `SYSTEMD_${action.toUpperCase()}`,
    target: service,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: exitCode === 0, error: stderr || undefined });
});
