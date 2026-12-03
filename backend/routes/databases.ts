/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */

import { Database } from "bun:sqlite";
import { Hono } from "hono";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { getClientIp, requireAuth } from "../auth";
import { logAudit } from "../db";
import type { JwtPayload } from "../types";

export const databasesRoutes = new Hono<{ Variables: { user: JwtPayload } }>();
databasesRoutes.use("*", requireAuth);

databasesRoutes.get("/services", async (c) => {
  const services = ["postgresql", "mysql", "mariadb", "redis-server", "mongod"];
  const results: Array<{ name: string; active: boolean }> = [];

  if (process.platform === "linux") {
    for (const svc of services) {
      try {
        const proc = Bun.spawn(["systemctl", "is-active", svc], {
          stdout: "pipe",
          stderr: "ignore",
        });
        const out = (await new Response(proc.stdout).text()).trim();
        await proc.exited;
        results.push({ name: svc, active: out === "active" });
      } catch {
        results.push({ name: svc, active: false });
      }
    }
  }
  return c.json({
    defaultDbPath: resolve(process.env.DUMPLING_DB_PATH ?? "./data/dumpling.db"),
    services: results,
  });
});

databasesRoutes.get("/sqlite/tables", (c) => {
  const dbPath = resolve(
    c.req.query("path") || process.env.DUMPLING_DB_PATH || "./data/dumpling.db"
  );
  if (!existsSync(dbPath)) {
    return c.json({ error: "SQLite file not found" }, 404);
  }
  const targetDb = new Database(dbPath, { readonly: true });
  try {
    const tables = targetDb
      .query<{ name: string; sql: string }, []>(
        "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
      )
      .all();
    return c.json({ dbPath, tables });
  } finally {
    targetDb.close();
  }
});

databasesRoutes.post("/sqlite/query", async (c) => {
  const user = c.get("user");
  const body = await c.req
    .json<{ path?: string; sql?: string }>()
    .catch(() => ({}));
  const dbPath = resolve(
    body.path || process.env.DUMPLING_DB_PATH || "./data/dumpling.db"
  );
  const sql = body.sql?.trim() ?? "";
  if (!sql) {
    return c.json({ error: "SQL query is required" }, 400);
  }
  if (!existsSync(dbPath)) {
    return c.json({ error: "SQLite file not found" }, 404);
  }

  const targetDb = new Database(dbPath);
  try {
    const isSelect = /^(select|pragma|with|explain)\b/i.test(sql);
    if (isSelect) {
      const rows = targetDb.query(sql).all();
      return c.json({ rows, count: rows.length });
    }
    const res = targetDb.query(sql).run();
    logAudit({
      userId: user.sub,
      username: user.username,
      action: "SQLITE_EXEC",
      target: dbPath,
      details: sql.slice(0, 200),
      ipAddress: getClientIp(c),
    });
    return c.json({ rows: [], changes: res.changes });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "SQL error" }, 400);
  } finally {
    targetDb.close();
  }
});
