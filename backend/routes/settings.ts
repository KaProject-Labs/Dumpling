/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */

import { Hono } from "hono";
import { resolve } from "node:path";
import { getClientIp, requireAuth } from "../auth";
import { db, getSetting, logAudit, setSetting } from "../db";
import type { JwtPayload, UserRecord } from "../types";

export const settingsRoutes = new Hono<{ Variables: { user: JwtPayload } }>();
settingsRoutes.use("*", requireAuth);

settingsRoutes.get("/", (c) => {
  const users = db
    .query<Pick<UserRecord, "id" | "username" | "role" | "created_at">, []>(
      "SELECT id, username, role, created_at FROM users ORDER BY id ASC"
    )
    .all();

  return c.json({
    settings: {
      panelTitle: getSetting("panel_title", "DumplingPanel"),
      defaultLocale: getSetting("default_locale", "en"),
      telemetryIntervalSec: Number(getSetting("telemetry_interval_sec", "2")),
      allowRegistration: getSetting("allow_registration", "false") === "true",
    },
    users,
  });
});

settingsRoutes.put("/", async (c) => {
  const user = c.get("user");
  const body = await c.req
    .json<{
      panelTitle?: string;
      defaultLocale?: string;
      telemetryIntervalSec?: number;
    }>()
    .catch(() => ({}));

  if (body.panelTitle !== undefined) {
    setSetting("panel_title", body.panelTitle.trim() || "DumplingPanel");
  }
  if (body.defaultLocale === "en" || body.defaultLocale === "id") {
    setSetting("default_locale", body.defaultLocale);
  }
  if (typeof body.telemetryIntervalSec === "number") {
    const clamped = Math.max(1, Math.min(30, Math.round(body.telemetryIntervalSec)));
    setSetting("telemetry_interval_sec", String(clamped));
  }

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "SETTINGS_UPDATE",
    target: "panel",
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true });
});

settingsRoutes.post("/password", async (c) => {
  const user = c.get("user");
  const body = await c.req
    .json<{ currentPassword?: string; newPassword?: string }>()
    .catch(() => ({}));

  const currentPassword = body.currentPassword ?? "";
  const newPassword = body.newPassword ?? "";

  if (newPassword.length < 8) {
    return c.json({ error: "New password must be at least 8 characters" }, 400);
  }

  const record = db
    .query<UserRecord, [number]>("SELECT * FROM users WHERE id = ?")
    .get(user.sub);
  if (!record) {
    return c.json({ error: "User not found" }, 404);
  }

  const valid = await Bun.password.verify(currentPassword, record.password_hash);
  if (!valid) {
    return c.json({ error: "Current password is incorrect" }, 401);
  }

  const nextHash = await Bun.password.hash(newPassword, { algorithm: "argon2id" });
  db.query("UPDATE users SET password_hash = ? WHERE id = ?").run(nextHash, user.sub);

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "PASSWORD_CHANGE",
    target: user.username,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true });
});

settingsRoutes.post("/users", async (c) => {
  const currentUser = c.get("user");
  if (currentUser.role !== "admin") {
    return c.json({ error: "Only admins can create users" }, 403);
  }

  const body = await c.req
    .json<{ username?: string; password?: string; role?: "admin" | "operator" }>()
    .catch(() => ({}));

  const username = body.username?.trim() ?? "";
  const password = body.password ?? "";
  const role = body.role === "operator" ? "operator" : "admin";

  if (username.length < 3 || password.length < 8) {
    return c.json({ error: "Username >= 3 chars and password >= 8 chars required" }, 400);
  }

  const existing = db
    .query<{ id: number }, [string]>("SELECT id FROM users WHERE username = ?")
    .get(username);
  if (existing) {
    return c.json({ error: "Username already exists" }, 409);
  }

  const hash = await Bun.password.hash(password, { algorithm: "argon2id" });
  db.query("INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)").run(
    username,
    hash,
    role
  );

  logAudit({
    userId: currentUser.sub,
    username: currentUser.username,
    action: "USER_CREATE",
    target: username,
    details: `Role: ${role}`,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true }, 201);
});

settingsRoutes.delete("/users/:id", (c) => {
  const currentUser = c.get("user");
  if (currentUser.role !== "admin") {
    return c.json({ error: "Only admins can delete users" }, 403);
  }
  const id = Number(c.req.param("id"));
  if (id === currentUser.sub) {
    return c.json({ error: "Cannot delete your own active account" }, 400);
  }

  db.query("DELETE FROM users WHERE id = ?").run(id);
  logAudit({
    userId: currentUser.sub,
    username: currentUser.username,
    action: "USER_DELETE",
    target: String(id),
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true });
});

settingsRoutes.get("/db-backup", (c) => {
  const dbPath = resolve(process.env.DUMPLING_DB_PATH ?? "./data/dumpling.db");
  const file = Bun.file(dbPath);
  return new Response(file, {
    headers: {
      "Content-Disposition": `attachment; filename="dumpling-backup-${Date.now()}.db"`,
    },
  });
});
