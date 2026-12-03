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
import { serveStatic } from "hono/bun";
import { cors } from "hono/cors";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { authRoutes, COOKIE_NAME, verifySessionToken } from "./auth";
import { bowlsRoutes } from "./routes/bowls";
import { caddyRoutes } from "./routes/caddy";
import { cronRoutes } from "./routes/cron";
import { databasesRoutes } from "./routes/databases";
import { dockerRoutes } from "./routes/docker";
import { filesRoutes } from "./routes/files";
import { opsRoutes } from "./routes/ops";
import { pm2Routes } from "./routes/pm2";
import { settingsRoutes } from "./routes/settings";
import { systemRoutes } from "./routes/system";
import { vpsRoutes } from "./routes/vps";
import { websocketHandler, type WsClientData } from "./ws-terminal";

const app = new Hono();

app.use(
  "/api/*",
  cors({
    origin: (origin) => origin || "*",
    credentials: true,
  })
);

app.get("/api/health", (c) =>
  c.json({ ok: true, name: "DumplingPanel", version: "1.0.0" })
);

app.route("/api/auth", authRoutes);
app.route("/api/bowls", bowlsRoutes);
app.route("/api/system", systemRoutes);
app.route("/api/pm2", pm2Routes);
app.route("/api/files", filesRoutes);
app.route("/api/caddy", caddyRoutes);
app.route("/api/settings", settingsRoutes);
app.route("/api/docker", dockerRoutes);
app.route("/api/cron", cronRoutes);
app.route("/api/databases", databasesRoutes);
app.route("/api/ops", opsRoutes);
app.route("/api/vps", vpsRoutes);

// Serve built Vue 3 frontend in production
const FRONTEND_DIST = resolve(import.meta.dir, "../frontend/dist");
if (existsSync(FRONTEND_DIST)) {
  app.use("/*", serveStatic({ root: FRONTEND_DIST }));
  app.get("*", serveStatic({ path: resolve(FRONTEND_DIST, "index.html") }));
}

function parseCookies(header: string | null): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

const PORT = Number(process.env.PORT ?? 8443);

const server = Bun.serve<WsClientData>({
  port: PORT,
  async fetch(req, srv) {
    const url = new URL(req.url);

    if (url.pathname.startsWith("/ws/")) {
      const cookies = parseCookies(req.headers.get("cookie"));
      const user = await verifySessionToken(cookies[COOKIE_NAME]);
      if (!user) {
        return new Response("Unauthorized", { status: 401 });
      }

      let channel: WsClientData["channel"] | null = null;
      let bowlId: number | undefined;
      let vncHost: string | undefined;
      let vncPort: number | undefined;

      if (url.pathname === "/ws/terminal") {
        channel = "terminal";
      } else if (url.pathname === "/ws/metrics") {
        channel = "metrics";
      } else if (url.pathname === "/ws/bowl-logs") {
        channel = "bowl-logs";
        bowlId = Number(url.searchParams.get("bowlId") ?? 0);
      } else if (url.pathname === "/ws/vnc") {
        channel = "vnc";
        vncHost = url.searchParams.get("host") || "127.0.0.1";
        vncPort = Number(url.searchParams.get("port") ?? 5900);
      }

      if (!channel) {
        return new Response("Unknown WebSocket channel", { status: 404 });
      }

      const upgraded = srv.upgrade(req, {
        data: {
          channel,
          username: user.username,
          userId: user.sub,
          bowlId,
          vncHost,
          vncPort,
        },
      });
      if (upgraded) return undefined;
      return new Response("WebSocket upgrade failed", { status: 400 });
    }

    return app.fetch(req);
  },
  websocket: websocketHandler,
});

console.log(`🥟 DumplingPanel server listening on http://0.0.0.0:${server.port}`);
