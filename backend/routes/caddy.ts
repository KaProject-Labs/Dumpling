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
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { getClientIp, requireAuth } from "../auth";
import { logAudit } from "../db";
import type { JwtPayload } from "../types";

export interface CaddySite {
  domain: string;
  upstream: string;
  tlsEmail?: string;
}

const CADDYFILE_PATH = resolve(
  process.env.CADDYFILE_PATH ??
    (process.platform === "win32" ? "./data/Caddyfile" : "/etc/caddy/Caddyfile")
);

function readCaddyfile(): string {
  if (!existsSync(CADDYFILE_PATH)) {
    return "";
  }
  return readFileSync(CADDYFILE_PATH, "utf8");
}

function parseSites(content: string): CaddySite[] {
  const sites: CaddySite[] = [];
  const regex = /^([^\s{]+)\s*\{\s*([\s\S]*?)^\}/gm;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    const domain = match[1]?.trim() ?? "";
    const block = match[2] ?? "";
    const rpMatch = /reverse_proxy\s+([^\s\n]+)/.exec(block);
    const tlsMatch = /tls\s+([^\s\n]+)/.exec(block);
    if (domain && rpMatch?.[1]) {
      sites.push({
        domain,
        upstream: rpMatch[1].trim(),
        tlsEmail: tlsMatch?.[1]?.trim(),
      });
    }
  }
  return sites;
}

function renderSites(sites: CaddySite[]): string {
  return (
    sites
      .map((s) => {
        const tlsLine = s.tlsEmail ? `\ttls ${s.tlsEmail}\n` : "";
        return `${s.domain} {\n${tlsLine}\treverse_proxy ${s.upstream}\n}\n`;
      })
      .join("\n")
      .trim() + "\n"
  );
}

async function reloadCaddy(): Promise<{ reloaded: boolean; message: string }> {
  try {
    const proc = Bun.spawn(
      ["caddy", "reload", "--config", CADDYFILE_PATH, "--adapter", "caddyfile"],
      { stdout: "pipe", stderr: "pipe" }
    );
    const stderr = await new Response(proc.stderr).text();
    const exitCode = await proc.exited;
    return {
      reloaded: exitCode === 0,
      message: exitCode === 0 ? "Caddy reloaded" : stderr || "Caddy reload failed",
    };
  } catch {
    return { reloaded: false, message: "Caddy binary not found; saved Caddyfile only" };
  }
}

export const caddyRoutes = new Hono<{ Variables: { user: JwtPayload } }>();
caddyRoutes.use("*", requireAuth);

caddyRoutes.get("/sites", (c) => {
  const raw = readCaddyfile();
  return c.json({
    path: CADDYFILE_PATH,
    sites: parseSites(raw),
    raw,
  });
});

caddyRoutes.post("/sites", async (c) => {
  const user = c.get("user");
  const body = await c.req
    .json<{ domain?: string; upstream?: string; tlsEmail?: string }>()
    .catch(() => ({}));

  const domain = body.domain?.trim() ?? "";
  const upstream = body.upstream?.trim() ?? "";
  if (!domain || !upstream) {
    return c.json({ error: "domain and upstream are required" }, 400);
  }

  const existing = parseSites(readCaddyfile()).filter((s) => s.domain !== domain);
  existing.push({ domain, upstream, tlsEmail: body.tlsEmail?.trim() || undefined });

  mkdirSync(dirname(CADDYFILE_PATH), { recursive: true });
  writeFileSync(CADDYFILE_PATH, renderSites(existing), "utf8");
  const reload = await reloadCaddy();

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "CADDY_UPSERT",
    target: domain,
    details: `-> ${upstream}`,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true, reload, sites: existing });
});

caddyRoutes.delete("/sites/:domain", async (c) => {
  const user = c.get("user");
  const domain = decodeURIComponent(c.req.param("domain"));
  const next = parseSites(readCaddyfile()).filter((s) => s.domain !== domain);

  mkdirSync(dirname(CADDYFILE_PATH), { recursive: true });
  writeFileSync(CADDYFILE_PATH, renderSites(next), "utf8");
  const reload = await reloadCaddy();

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "CADDY_DELETE",
    target: domain,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true, reload, sites: next });
});

caddyRoutes.post("/raw", async (c) => {
  const user = c.get("user");
  const body = await c.req.json<{ raw?: string }>().catch(() => ({}));
  mkdirSync(dirname(CADDYFILE_PATH), { recursive: true });
  writeFileSync(CADDYFILE_PATH, body.raw ?? "", "utf8");
  const reload = await reloadCaddy();

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "CADDY_RAW_SAVE",
    target: CADDYFILE_PATH,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true, reload });
});
