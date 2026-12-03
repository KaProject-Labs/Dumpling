/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */

import { Hono } from "hono";
import { getClientIp, requireAuth } from "../auth";
import { logAudit } from "../db";
import type { JwtPayload } from "../types";

export interface CronJobItem {
  index: number;
  schedule: string;
  command: string;
  raw: string;
}

async function readCrontab(): Promise<{ available: boolean; lines: string[] }> {
  if (process.platform === "win32") {
    return { available: false, lines: [] };
  }
  try {
    const proc = Bun.spawn(["crontab", "-l"], { stdout: "pipe", stderr: "pipe" });
    const stdout = await new Response(proc.stdout).text();
    const stderr = await new Response(proc.stderr).text();
    const exitCode = await proc.exited;
    if (exitCode !== 0 && !stderr.includes("no crontab")) {
      return { available: false, lines: [] };
    }
    return {
      available: true,
      lines: stdout.split(/\r?\n/).filter((l) => l.trim().length > 0),
    };
  } catch {
    return { available: false, lines: [] };
  }
}

async function writeCrontab(lines: string[]): Promise<boolean> {
  const content = lines.join("\n") + (lines.length ? "\n" : "");
  const proc = Bun.spawn(["crontab", "-"], { stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  if (proc.stdin && typeof proc.stdin !== "number") {
    proc.stdin.write(content);
    proc.stdin.end();
  }
  return (await proc.exited) === 0;
}

export const cronRoutes = new Hono<{ Variables: { user: JwtPayload } }>();
cronRoutes.use("*", requireAuth);

cronRoutes.get("/", async (c) => {
  const { available, lines } = await readCrontab();
  const jobs: CronJobItem[] = [];
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const parts = trimmed.split(/\s+/);
    if (parts.length >= 6) {
      jobs.push({
        index: idx,
        schedule: parts.slice(0, 5).join(" "),
        command: parts.slice(5).join(" "),
        raw: trimmed,
      });
    }
  });
  return c.json({ available, jobs });
});

cronRoutes.post("/", async (c) => {
  const user = c.get("user");
  const body = await c.req
    .json<{ schedule?: string; command?: string }>()
    .catch(() => ({}));
  const schedule = body.schedule?.trim() ?? "";
  const command = body.command?.trim() ?? "";

  if (!schedule || !command) {
    return c.json({ error: "schedule and command are required" }, 400);
  }

  const { available, lines } = await readCrontab();
  if (!available) {
    return c.json({ error: "crontab is not available on this host" }, 400);
  }

  const entry = `${schedule} ${command}`;
  lines.push(entry);
  const ok = await writeCrontab(lines);

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "CRON_ADD",
    target: schedule,
    details: command,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok });
});

cronRoutes.delete("/:index", async (c) => {
  const user = c.get("user");
  const index = Number(c.req.param("index"));
  const { available, lines } = await readCrontab();
  if (!available || index < 0 || index >= lines.length) {
    return c.json({ error: "Cron job not found" }, 404);
  }

  const removed = lines.splice(index, 1);
  const ok = await writeCrontab(lines);

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "CRON_DELETE",
    target: removed[0] ?? "",
    ipAddress: getClientIp(c),
  });

  return c.json({ ok });
});
