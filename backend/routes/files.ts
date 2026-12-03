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
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { getClientIp, requireAuth } from "../auth";
import { logAudit } from "../db";
import type { JwtPayload } from "../types";

export const filesRoutes = new Hono<{ Variables: { user: JwtPayload } }>();
filesRoutes.use("*", requireAuth);

function resolveSafePath(inputPath?: string): string {
  if (!inputPath || inputPath.trim() === "") {
    return process.platform === "win32" ? process.cwd() : "/";
  }
  return resolve(inputPath);
}

filesRoutes.get("/list", (c) => {
  const targetPath = resolveSafePath(c.req.query("path"));
  if (!existsSync(targetPath)) {
    return c.json({ error: "Path not found" }, 404);
  }

  try {
    const entries = readdirSync(targetPath, { withFileTypes: true }).map((entry) => {
      const fullPath = join(targetPath, entry.name);
      let size = 0;
      let mtime = "";
      try {
        const st = statSync(fullPath);
        size = st.size;
        mtime = st.mtime.toISOString();
      } catch {
        // ignore stat errors on restricted files
      }
      return {
        name: entry.name,
        path: fullPath,
        isDir: entry.isDirectory(),
        size,
        modifiedAt: mtime,
      };
    });

    entries.sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    return c.json({
      currentPath: targetPath,
      parentPath: dirname(targetPath),
      entries,
    });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "Failed to list directory" },
      500
    );
  }
});

filesRoutes.get("/read", (c) => {
  const targetPath = resolveSafePath(c.req.query("path"));
  if (!existsSync(targetPath)) {
    return c.json({ error: "File not found" }, 404);
  }
  const st = statSync(targetPath);
  if (st.isDirectory()) {
    return c.json({ error: "Cannot read a directory" }, 400);
  }
  if (st.size > 2 * 1024 * 1024) {
    return c.json({ error: "File too large to edit in browser (>2MB)" }, 413);
  }
  const content = readFileSync(targetPath, "utf8");
  return c.json({ path: targetPath, name: basename(targetPath), content });
});

filesRoutes.post("/write", async (c) => {
  const user = c.get("user");
  const body = await c.req.json<{ path?: string; content?: string }>().catch(() => ({}));
  if (!body.path) {
    return c.json({ error: "path is required" }, 400);
  }
  const targetPath = resolveSafePath(body.path);
  writeFileSync(targetPath, body.content ?? "", "utf8");

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "FILE_WRITE",
    target: targetPath,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true, path: targetPath });
});

filesRoutes.post("/mkdir", async (c) => {
  const user = c.get("user");
  const body = await c.req.json<{ path?: string }>().catch(() => ({}));
  if (!body.path) {
    return c.json({ error: "path is required" }, 400);
  }
  const targetPath = resolveSafePath(body.path);
  mkdirSync(targetPath, { recursive: true });

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "FILE_MKDIR",
    target: targetPath,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true });
});

filesRoutes.delete("/delete", (c) => {
  const user = c.get("user");
  const targetPath = resolveSafePath(c.req.query("path"));
  if (targetPath === "/" || targetPath.length <= 3) {
    return c.json({ error: "Refusing to delete root path" }, 403);
  }
  if (!existsSync(targetPath)) {
    return c.json({ error: "Path not found" }, 404);
  }
  rmSync(targetPath, { recursive: true, force: true });

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "FILE_DELETE",
    target: targetPath,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true });
});

filesRoutes.post("/upload", async (c) => {
  const user = c.get("user");
  const form = await c.req.formData();
  const dir = resolveSafePath(String(form.get("path") ?? ""));
  const file = form.get("file");
  if (!(file instanceof File)) {
    return c.json({ error: "file is required" }, 400);
  }
  const dest = join(dir, basename(file.name));
  await Bun.write(dest, file);

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "FILE_UPLOAD",
    target: dest,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true, path: dest });
});

filesRoutes.get("/download", (c) => {
  const targetPath = resolveSafePath(c.req.query("path"));
  if (!existsSync(targetPath)) {
    return c.json({ error: "File not found" }, 404);
  }
  const file = Bun.file(targetPath);
  return new Response(file, {
    headers: {
      "Content-Disposition": `attachment; filename="${basename(targetPath)}"`,
    },
  });
});

filesRoutes.post("/extract", async (c) => {
  const user = c.get("user");
  const body = await c.req.json<{ path?: string; destination?: string }>().catch(() => ({}));
  if (!body.path) {
    return c.json({ error: "path is required" }, 400);
  }
  const archivePath = resolveSafePath(body.path);
  const destDir = resolveSafePath(body.destination || dirname(archivePath));

  let cmd: string[];
  if (archivePath.endsWith(".zip")) {
    cmd = ["unzip", "-o", archivePath, "-d", destDir];
  } else if (archivePath.endsWith(".tar.gz") || archivePath.endsWith(".tgz")) {
    cmd = ["tar", "-xzf", archivePath, "-C", destDir];
  } else {
    return c.json({ error: "Only .zip and .tar.gz/.tgz archives are supported" }, 400);
  }

  const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" });
  const stderr = await new Response(proc.stderr).text();
  const exitCode = await proc.exited;

  logAudit({
    userId: user.sub,
    username: user.username,
    action: "FILE_EXTRACT",
    target: archivePath,
    details: `Extracted to ${destDir}`,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: exitCode === 0, error: stderr || undefined });
});
