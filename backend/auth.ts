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

import { Hono, type Context, type MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { sign, verify } from "hono/jwt";
import { db, getOrCreateJwtSecret, logAudit } from "./db";
import type { JwtPayload, UserRecord } from "./types";

export const COOKIE_NAME = "dumpling_token";
const JWT_SECRET = getOrCreateJwtSecret();

export function getClientIp(c: Context): string {
  return (
    c.req.header("cf-connecting-ip") ??
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
    c.req.header("x-real-ip") ??
    "127.0.0.1"
  );
}

export async function verifySessionToken(token: string | undefined): Promise<JwtPayload | null> {
  if (!token) return null;
  try {
    const payload = (await verify(token, JWT_SECRET, "HS256")) as unknown as JwtPayload;
    if (!payload || typeof payload.sub !== "number" || !payload.username) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export const requireAuth: MiddlewareHandler<{
  Variables: { user: JwtPayload };
}> = async (c, next) => {
  const token = getCookie(c, COOKIE_NAME);
  const payload = await verifySessionToken(token);
  if (!payload) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  c.set("user", payload);
  await next();
};

export const authRoutes = new Hono();

authRoutes.get("/status", (c) => {
  const row = db.query<{ count: number }, []>("SELECT COUNT(*) as count FROM users").get();
  const needsSetup = !row || row.count === 0;
  return c.json({ needsSetup });
});

authRoutes.post("/setup", async (c) => {
  const countRow = db.query<{ count: number }, []>("SELECT COUNT(*) as count FROM users").get();
  if (countRow && countRow.count > 0) {
    return c.json({ error: "Initial setup already completed" }, 403);
  }

  const body = await c.req.json<{ username?: string; password?: string }>().catch(() => ({}));
  const username = body.username?.trim() ?? "";
  const password = body.password ?? "";

  if (username.length < 3 || password.length < 8) {
    return c.json(
      { error: "Username must be at least 3 chars and password at least 8 chars" },
      400
    );
  }

  const passwordHash = await Bun.password.hash(password, {
    algorithm: "argon2id",
  });

  const result = db
    .query("INSERT INTO users (username, password_hash, role) VALUES (?, ?, 'admin')")
    .run(username, passwordHash);

  const userId = Number(result.lastInsertRowid);
  const ip = getClientIp(c);
  logAudit({
    userId,
    username,
    action: "SETUP_ADMIN",
    target: username,
    details: "Created initial administrator account",
    ipAddress: ip,
  });

  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7;
  const token = await sign({ sub: userId, username, role: "admin", exp }, JWT_SECRET, "HS256");

  setCookie(c, COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
    secure: process.env.NODE_ENV === "production" && c.req.url.startsWith("https://"),
  });

  return c.json({ user: { id: userId, username, role: "admin" } }, 201);
});

authRoutes.post("/login", async (c) => {
  const body = await c.req.json<{ username?: string; password?: string }>().catch(() => ({}));
  const username = body.username?.trim() ?? "";
  const password = body.password ?? "";
  const ip = getClientIp(c);

  const user = db
    .query<UserRecord, [string]>("SELECT * FROM users WHERE username = ?")
    .get(username);

  if (!user) {
    logAudit({
      username: username || "anonymous",
      action: "LOGIN_FAILED",
      target: username,
      details: "Unknown username",
      ipAddress: ip,
    });
    return c.json({ error: "Invalid credentials" }, 401);
  }

  const valid = await Bun.password.verify(password, user.password_hash);
  if (!valid) {
    logAudit({
      userId: user.id,
      username: user.username,
      action: "LOGIN_FAILED",
      target: user.username,
      details: "Invalid password",
      ipAddress: ip,
    });
    return c.json({ error: "Invalid credentials" }, 401);
  }

  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7;
  const token = await sign(
    { sub: user.id, username: user.username, role: user.role, exp },
    JWT_SECRET,
    "HS256"
  );

  setCookie(c, COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
    secure: process.env.NODE_ENV === "production" && c.req.url.startsWith("https://"),
  });

  logAudit({
    userId: user.id,
    username: user.username,
    action: "LOGIN_SUCCESS",
    target: user.username,
    details: "Authenticated via password",
    ipAddress: ip,
  });

  return c.json({
    user: { id: user.id, username: user.username, role: user.role },
  });
});

authRoutes.post("/logout", async (c) => {
  const token = getCookie(c, COOKIE_NAME);
  const payload = await verifySessionToken(token);
  if (payload) {
    logAudit({
      userId: payload.sub,
      username: payload.username,
      action: "LOGOUT",
      target: payload.username,
      ipAddress: getClientIp(c),
    });
  }
  deleteCookie(c, COOKIE_NAME, { path: "/" });
  return c.json({ ok: true });
});

authRoutes.get("/me", requireAuth, (c) => {
  const user = c.get("user");
  return c.json({
    user: { id: user.sub, username: user.username, role: user.role },
  });
});
