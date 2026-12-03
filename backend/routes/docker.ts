/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */

import { Hono } from "hono";
import { getClientIp, requireAuth } from "../auth";
import { logAudit } from "../db";
import type { JwtPayload } from "../types";

export const dockerRoutes = new Hono<{ Variables: { user: JwtPayload } }>();
dockerRoutes.use("*", requireAuth);

dockerRoutes.get("/containers", async (c) => {
  try {
    const proc = Bun.spawn(
      ["docker", "ps", "-a", "--format", "{{json .}}"],
      { stdout: "pipe", stderr: "ignore" }
    );
    const stdout = await new Response(proc.stdout).text();
    const exitCode = await proc.exited;
    if (exitCode !== 0) {
      return c.json({ available: false, containers: [] });
    }
    const containers = stdout
      .split(/\r?\n/)
      .filter((l) => l.trim().startsWith("{"))
      .map((l) => JSON.parse(l) as Record<string, string>);
    return c.json({ available: true, containers });
  } catch {
    return c.json({ available: false, containers: [] });
  }
});

dockerRoutes.get("/images", async (c) => {
  try {
    const proc = Bun.spawn(
      ["docker", "images", "--format", "{{json .}}"],
      { stdout: "pipe", stderr: "ignore" }
    );
    const stdout = await new Response(proc.stdout).text();
    const exitCode = await proc.exited;
    if (exitCode !== 0) {
      return c.json({ available: false, images: [] });
    }
    const images = stdout
      .split(/\r?\n/)
      .filter((l) => l.trim().startsWith("{"))
      .map((l) => JSON.parse(l) as Record<string, string>);
    return c.json({ available: true, images });
  } catch {
    return c.json({ available: false, images: [] });
  }
});

dockerRoutes.post("/containers/:id/:action", async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");
  const action = c.req.param("action");

  if (!["start", "stop", "restart", "rm"].includes(action)) {
    return c.json({ error: "Invalid container action" }, 400);
  }
  if (!/^[a-zA-Z0-9_.-]+$/.test(id)) {
    return c.json({ error: "Invalid container ID" }, 400);
  }

  const args = action === "rm" ? ["docker", "rm", "-f", id] : ["docker", action, id];
  const proc = Bun.spawn(args, { stdout: "pipe", stderr: "pipe" });
  const stderr = await new Response(proc.stderr).text();
  const exitCode = await proc.exited;

  logAudit({
    userId: user.sub,
    username: user.username,
    action: `DOCKER_${action.toUpperCase()}`,
    target: id,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: exitCode === 0, error: stderr || undefined });
});

dockerRoutes.get("/containers/:id/logs", async (c) => {
  const id = c.req.param("id");
  if (!/^[a-zA-Z0-9_.-]+$/.test(id)) {
    return c.json({ error: "Invalid container ID" }, 400);
  }
  const proc = Bun.spawn(["docker", "logs", "--tail", "150", id], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const stdout = await new Response(proc.stdout).text();
  const stderr = await new Response(proc.stderr).text();
  await proc.exited;
  return c.json({ logs: [stdout, stderr].filter(Boolean).join("\n") });
});
