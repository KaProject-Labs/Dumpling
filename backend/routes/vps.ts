/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 KaProject Labs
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
import net from "node:net";
import os from "node:os";
import { getClientIp, requireAuth } from "../auth";
import { db, logAudit } from "../db";

export interface VpsNodeRecord {
  id: number;
  name: string;
  host: string;
  port: number;
  protocol: "http" | "https";
  ssh_user: string;
  ssh_port: number;
  region: string;
  provider: string;
  notes: string;
  last_status: string;
  last_latency_ms: number | null;
  last_checked_at: string | null;
  created_at: string;
}

export const vpsRoutes = new Hono();
vpsRoutes.use("/*", requireAuth);

function probeTcp(host: string, port: number, timeoutMs = 3000): Promise<{ ok: boolean; latencyMs: number }> {
  const start = Date.now();
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      resolve({ ok: false, latencyMs: Date.now() - start });
    }, timeoutMs);

    socket.once("connect", () => {
      clearTimeout(timer);
      socket.destroy();
      resolve({ ok: true, latencyMs: Math.max(1, Date.now() - start) });
    });

    socket.once("error", () => {
      clearTimeout(timer);
      resolve({ ok: false, latencyMs: Date.now() - start });
    });
  });
}

async function checkNodeHealth(node: VpsNodeRecord) {
  const probe = await probeTcp(node.host, node.port, 3000);
  const status = probe.ok ? "online" : "offline";
  const latency = probe.ok ? probe.latencyMs : null;

  db.query(
    `UPDATE vps_nodes
     SET last_status = ?, last_latency_ms = ?, last_checked_at = datetime('now')
     WHERE id = ?`
  ).run(status, latency, node.id);

  return db
    .query<VpsNodeRecord, [number]>("SELECT * FROM vps_nodes WHERE id = ?")
    .get(node.id);
}

vpsRoutes.get("/", (c) => {
  const nodes = db
    .query<VpsNodeRecord, []>("SELECT * FROM vps_nodes ORDER BY id DESC")
    .all();

  return c.json({
    local: {
      hostname: os.hostname(),
      platform: os.platform(),
      arch: os.arch(),
      uptimeSec: Math.floor(os.uptime()),
      port: Number(process.env.PORT ?? 8443),
    },
    nodes,
  });
});

vpsRoutes.post("/", async (c) => {
  const user = c.get("user");
  const body = (await c.req.json().catch(() => ({}))) as {
    name?: string;
    host?: string;
    port?: number;
    protocol?: "http" | "https";
    sshUser?: string;
    sshPort?: number;
    region?: string;
    provider?: string;
    notes?: string;
  };

  const name = body.name?.trim() ?? "";
  const host = body.host?.trim() ?? "";
  const port = Number(body.port ?? 8443);
  const protocol = body.protocol === "http" ? "http" : "https";
  const sshUser = body.sshUser?.trim() || "root";
  const sshPort = Number(body.sshPort ?? 22);

  if (!name || !host) {
    return c.json({ error: "Name and host are required" }, 400);
  }
  if (!/^[a-zA-Z0-9.:-]+$/.test(host)) {
    return c.json({ error: "Invalid host format" }, 400);
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return c.json({ error: "Invalid panel port" }, 400);
  }
  if (!Number.isInteger(sshPort) || sshPort < 1 || sshPort > 65535) {
    return c.json({ error: "Invalid SSH port" }, 400);
  }

  const res = db
    .query(
      `INSERT INTO vps_nodes (name, host, port, protocol, ssh_user, ssh_port, region, provider, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      name,
      host,
      port,
      protocol,
      sshUser,
      sshPort,
      body.region?.trim() ?? "",
      body.provider?.trim() ?? "",
      body.notes?.trim() ?? ""
    );

  const created = db
    .query<VpsNodeRecord, [number]>("SELECT * FROM vps_nodes WHERE id = ?")
    .get(Number(res.lastInsertRowid));

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "VPS_NODE_ADD",
    target: `${name} (${host}:${port})`,
    ipAddress: getClientIp(c),
  });

  return c.json({ node: created }, 201);
});

vpsRoutes.put("/:id", async (c) => {
  const user = c.get("user");
  const id = Number(c.req.param("id"));
  const existing = db
    .query<VpsNodeRecord, [number]>("SELECT * FROM vps_nodes WHERE id = ?")
    .get(id);
  if (!existing) {
    return c.json({ error: "VPS node not found" }, 404);
  }

  const body = (await c.req.json().catch(() => ({}))) as {
    name?: string;
    host?: string;
    port?: number;
    protocol?: "http" | "https";
    sshUser?: string;
    sshPort?: number;
    region?: string;
    provider?: string;
    notes?: string;
  };

  const name = body.name?.trim() || existing.name;
  const host = body.host?.trim() || existing.host;
  const port = Number(body.port ?? existing.port);
  const protocol = body.protocol === "http" || body.protocol === "https" ? body.protocol : existing.protocol;
  const sshUser = body.sshUser?.trim() || existing.ssh_user;
  const sshPort = Number(body.sshPort ?? existing.ssh_port);

  if (!/^[a-zA-Z0-9.:-]+$/.test(host)) {
    return c.json({ error: "Invalid host format" }, 400);
  }

  db.query(
    `UPDATE vps_nodes
     SET name = ?, host = ?, port = ?, protocol = ?, ssh_user = ?, ssh_port = ?, region = ?, provider = ?, notes = ?
     WHERE id = ?`
  ).run(
    name,
    host,
    port,
    protocol,
    sshUser,
    sshPort,
    body.region?.trim() ?? existing.region,
    body.provider?.trim() ?? existing.provider,
    body.notes?.trim() ?? existing.notes,
    id
  );

  const updated = db
    .query<VpsNodeRecord, [number]>("SELECT * FROM vps_nodes WHERE id = ?")
    .get(id);

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "VPS_NODE_UPDATE",
    target: `${name} (${host}:${port})`,
    ipAddress: getClientIp(c),
  });

  return c.json({ node: updated });
});

vpsRoutes.delete("/:id", (c) => {
  const user = c.get("user");
  const id = Number(c.req.param("id"));
  const existing = db
    .query<VpsNodeRecord, [number]>("SELECT * FROM vps_nodes WHERE id = ?")
    .get(id);
  if (!existing) {
    return c.json({ error: "VPS node not found" }, 404);
  }

  db.query("DELETE FROM vps_nodes WHERE id = ?").run(id);

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "VPS_NODE_DELETE",
    target: `${existing.name} (${existing.host}:${existing.port})`,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true });
});

vpsRoutes.post("/:id/ping", async (c) => {
  const id = Number(c.req.param("id"));
  const existing = db
    .query<VpsNodeRecord, [number]>("SELECT * FROM vps_nodes WHERE id = ?")
    .get(id);
  if (!existing) {
    return c.json({ error: "VPS node not found" }, 404);
  }
  const node = await checkNodeHealth(existing);
  return c.json({ node });
});

vpsRoutes.post("/check-all", async (c) => {
  const nodes = db
    .query<VpsNodeRecord, []>("SELECT * FROM vps_nodes ORDER BY id DESC")
    .all();
  const updated = await Promise.all(nodes.map((n) => checkNodeHealth(n)));
  return c.json({ nodes: updated });
});
