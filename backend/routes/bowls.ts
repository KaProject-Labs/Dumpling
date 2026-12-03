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
import { existsSync, readFileSync } from "node:fs";
import { connect } from "node:net";
import { getClientIp, requireAuth } from "../auth";
import { db, logAudit } from "../db";
import type {
  BowlConfig,
  BowlDto,
  BowlRecord,
  BowlType,
  JwtPayload,
  LogStreamerConfig,
  ScriptWebhookConfig,
} from "../types";

function toDto(row: BowlRecord): BowlDto {
  let config: BowlConfig;
  try {
    config = JSON.parse(row.config_json) as BowlConfig;
  } catch {
    config = { logPath: "" };
  }
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    type: row.type,
    icon: row.icon,
    config,
    enabled: row.enabled === 1,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Minimal Source/Minecraft RCON TCP packet sender.
 */
async function sendRconCommand(
  host: string,
  port: number,
  password: string,
  command: string
): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = connect({ host, port });
    const timeout = setTimeout(() => {
      socket.destroy();
      reject(new Error("RCON connection timed out"));
    }, 5000);

    const buildPacket = (id: number, type: number, body: string): Buffer => {
      const bodyBuf = Buffer.from(body, "utf8");
      const len = 4 + 4 + bodyBuf.length + 2;
      const buf = Buffer.alloc(4 + len);
      buf.writeInt32LE(len, 0);
      buf.writeInt32LE(id, 4);
      buf.writeInt32LE(type, 8);
      bodyBuf.copy(buf, 12);
      buf.writeUInt16LE(0, 12 + bodyBuf.length);
      return buf;
    };

    let authed = false;
    socket.on("connect", () => {
      socket.write(buildPacket(1, 3, password));
    });

    socket.on("data", (chunk) => {
      if (chunk.length < 12) return;
      const reqId = chunk.readInt32LE(4);
      if (!authed) {
        if (reqId === -1) {
          clearTimeout(timeout);
          socket.destroy();
          reject(new Error("RCON authentication failed"));
          return;
        }
        authed = true;
        socket.write(buildPacket(2, 2, command));
      } else {
        const resp = chunk.subarray(12, Math.max(12, chunk.length - 2)).toString("utf8");
        clearTimeout(timeout);
        socket.end();
        resolve(resp);
      }
    });

    socket.on("error", (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

export const bowlsRoutes = new Hono<{ Variables: { user: JwtPayload } }>();
bowlsRoutes.use("*", requireAuth);

bowlsRoutes.get("/", (c) => {
  const rows = db
    .query<BowlRecord, []>("SELECT * FROM bowls ORDER BY sort_order ASC, id ASC")
    .all();
  return c.json({ bowls: rows.map(toDto) });
});

bowlsRoutes.get("/:slug", (c) => {
  const slug = c.req.param("slug");
  const row = db
    .query<BowlRecord, [string]>("SELECT * FROM bowls WHERE slug = ?")
    .get(slug);
  if (!row) {
    return c.json({ error: "Bowl not found" }, 404);
  }
  return c.json({ bowl: toDto(row) });
});

bowlsRoutes.post("/", async (c) => {
  const user = c.get("user");
  const body = await c.req
    .json<{
      name?: string;
      slug?: string;
      description?: string;
      type?: BowlType;
      icon?: string;
      config?: BowlConfig;
      enabled?: boolean;
      sortOrder?: number;
    }>()
    .catch(() => ({}));

  const name = body.name?.trim() ?? "";
  const slug = sanitizeSlug(body.slug?.trim() || name);
  const type = body.type;

  if (!name || !slug || !type) {
    return c.json({ error: "name, slug, and type are required" }, 400);
  }

  if (!["log_streamer", "script_webhook", "iframe_embed"].includes(type)) {
    return c.json({ error: "Invalid bowl type" }, 400);
  }

  const existing = db
    .query<{ id: number }, [string]>("SELECT id FROM bowls WHERE slug = ?")
    .get(slug);
  if (existing) {
    return c.json({ error: "Bowl slug already exists" }, 409);
  }

  const configJson = JSON.stringify(body.config ?? {});
  const result = db
    .query(
      `INSERT INTO bowls (slug, name, description, type, icon, config_json, enabled, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      slug,
      name,
      body.description?.trim() ?? "",
      type,
      body.icon?.trim() || "terminal",
      configJson,
      body.enabled === false ? 0 : 1,
      body.sortOrder ?? 0
    );

  const created = db
    .query<BowlRecord, [number]>("SELECT * FROM bowls WHERE id = ?")
    .get(Number(result.lastInsertRowid));

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "BOWL_CREATE",
    target: slug,
    details: `Created ${type} bowl "${name}"`,
    ipAddress: getClientIp(c),
  });

  return c.json({ bowl: created ? toDto(created) : null }, 201);
});

bowlsRoutes.put("/:id", async (c) => {
  const user = c.get("user");
  const id = Number(c.req.param("id"));
  const existing = db
    .query<BowlRecord, [number]>("SELECT * FROM bowls WHERE id = ?")
    .get(id);
  if (!existing) {
    return c.json({ error: "Bowl not found" }, 404);
  }

  const body = await c.req
    .json<{
      name?: string;
      description?: string;
      type?: BowlType;
      icon?: string;
      config?: BowlConfig;
      enabled?: boolean;
      sortOrder?: number;
    }>()
    .catch(() => ({}));

  const nextName = body.name?.trim() ?? existing.name;
  const nextDesc = body.description?.trim() ?? existing.description;
  const nextType = body.type ?? existing.type;
  const nextIcon = body.icon?.trim() ?? existing.icon;
  const nextConfig = body.config ? JSON.stringify(body.config) : existing.config_json;
  const nextEnabled =
    typeof body.enabled === "boolean" ? (body.enabled ? 1 : 0) : existing.enabled;
  const nextOrder =
    typeof body.sortOrder === "number" ? body.sortOrder : existing.sort_order;

  db.query(
    `UPDATE bowls
     SET name = ?, description = ?, type = ?, icon = ?, config_json = ?,
         enabled = ?, sort_order = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(nextName, nextDesc, nextType, nextIcon, nextConfig, nextEnabled, nextOrder, id);

  const updated = db
    .query<BowlRecord, [number]>("SELECT * FROM bowls WHERE id = ?")
    .get(id);

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "BOWL_UPDATE",
    target: existing.slug,
    details: `Updated bowl "${nextName}"`,
    ipAddress: getClientIp(c),
  });

  return c.json({ bowl: updated ? toDto(updated) : null });
});

bowlsRoutes.delete("/:id", (c) => {
  const user = c.get("user");
  const id = Number(c.req.param("id"));
  const existing = db
    .query<BowlRecord, [number]>("SELECT * FROM bowls WHERE id = ?")
    .get(id);
  if (!existing) {
    return c.json({ error: "Bowl not found" }, 404);
  }

  db.query("DELETE FROM bowls WHERE id = ?").run(id);
  logAudit({
    userId: user.sub,
    username: user.username,
    action: "BOWL_DELETE",
    target: existing.slug,
    details: `Deleted bowl "${existing.name}"`,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true });
});

bowlsRoutes.get("/:id/logs/tail", (c) => {
  const id = Number(c.req.param("id"));
  const linesCount = Math.min(Number(c.req.query("lines") ?? 200), 1000);
  const row = db
    .query<BowlRecord, [number]>("SELECT * FROM bowls WHERE id = ?")
    .get(id);
  if (!row || row.type !== "log_streamer") {
    return c.json({ error: "Log streamer bowl not found" }, 404);
  }

  const config = JSON.parse(row.config_json) as LogStreamerConfig;
  if (!config.logPath || !existsSync(config.logPath)) {
    return c.json({ lines: [], missing: true, logPath: config.logPath ?? "" });
  }

  const content = readFileSync(config.logPath, "utf8");
  const allLines = content.split(/\r?\n/);
  const tail = allLines.slice(-linesCount);
  return c.json({ lines: tail, missing: false, logPath: config.logPath });
});

bowlsRoutes.post("/:id/command", async (c) => {
  const user = c.get("user");
  const id = Number(c.req.param("id"));
  const row = db
    .query<BowlRecord, [number]>("SELECT * FROM bowls WHERE id = ?")
    .get(id);
  if (!row || row.type !== "log_streamer") {
    return c.json({ error: "Log streamer bowl not found" }, 404);
  }

  const body = await c.req.json<{ command?: string }>().catch(() => ({}));
  const command = body.command?.trim() ?? "";
  if (!command) {
    return c.json({ error: "Command is required" }, 400);
  }

  const config = JSON.parse(row.config_json) as LogStreamerConfig;
  let output = "";

  if (config.rconHost && config.rconPort && config.rconPassword) {
    try {
      output = await sendRconCommand(
        config.rconHost,
        Number(config.rconPort),
        config.rconPassword,
        command
      );
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : "RCON failed" },
        502
      );
    }
  } else if (config.stdinTargetPm2) {
    const proc = Bun.spawn(["pm2", "send", config.stdinTargetPm2, command], {
      stdout: "pipe",
      stderr: "pipe",
    });
    const stdoutText = await new Response(proc.stdout).text();
    const stderrText = await new Response(proc.stderr).text();
    await proc.exited;
    output = stdoutText || stderrText || "Sent to PM2 stdin";
  } else {
    return c.json(
      { error: "Neither RCON nor PM2 stdin target is configured on this bowl" },
      400
    );
  }

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "BOWL_COMMAND",
    target: row.slug,
    details: command,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true, output });
});

bowlsRoutes.post("/:id/execute", async (c) => {
  const user = c.get("user");
  const id = Number(c.req.param("id"));
  const row = db
    .query<BowlRecord, [number]>("SELECT * FROM bowls WHERE id = ?")
    .get(id);
  if (!row || row.type !== "script_webhook") {
    return c.json({ error: "Script/Webhook bowl not found" }, 404);
  }

  const body = await c.req.json<{ actionId?: string }>().catch(() => ({}));
  const config = JSON.parse(row.config_json) as ScriptWebhookConfig;
  const action = config.actions?.find((a) => a.id === body.actionId);
  if (!action) {
    return c.json({ error: "Action not found" }, 404);
  }

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "BOWL_EXECUTE",
    target: `${row.slug}:${action.id}`,
    details: `${action.kind}: ${action.commandOrUrl}`,
    ipAddress: getClientIp(c),
  });

  if (action.kind === "webhook") {
    try {
      const resp = await fetch(action.commandOrUrl, {
        method: action.method ?? "POST",
      });
      const text = await resp.text();
      return c.json({
        ok: resp.ok,
        status: resp.status,
        output: text.slice(0, 4000),
      });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : "Webhook failed" },
        502
      );
    }
  }

  const shell = process.platform === "win32" ? ["cmd", "/c", action.commandOrUrl] : ["bash", "-c", action.commandOrUrl];
  const proc = Bun.spawn(shell, { stdout: "pipe", stderr: "pipe" });
  const stdoutText = await new Response(proc.stdout).text();
  const stderrText = await new Response(proc.stderr).text();
  const exitCode = await proc.exited;

  return c.json({
    ok: exitCode === 0,
    exitCode,
    output: [stdoutText, stderrText].filter(Boolean).join("\n").slice(0, 8000),
  });
});
