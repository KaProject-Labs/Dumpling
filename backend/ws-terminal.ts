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

import type { ServerWebSocket } from "bun";
import { existsSync, openSync, readSync, statSync, watch, type FSWatcher } from "node:fs";
import { db, logAudit } from "./db";
import { collectSystemMetrics } from "./routes/system";
import type { BowlRecord, LogStreamerConfig } from "./types";

export interface WsClientData {
  channel: "terminal" | "metrics" | "bowl-logs" | "vnc";
  username: string;
  userId: number;
  bowlId?: number;
  vncHost?: string;
  vncPort?: number;
}

interface TerminalSession {
  proc: ReturnType<typeof Bun.spawn>;
  writer: { write(chunk: Uint8Array | string): void; end(): void };
  isWindowsPipe: boolean;
  lineBuffer: string;
}

const terminalSessions = new Map<ServerWebSocket<WsClientData>, TerminalSession>();
const metricIntervals = new Map<ServerWebSocket<WsClientData>, ReturnType<typeof setInterval>>();
const logWatchers = new Map<ServerWebSocket<WsClientData>, { watcher: FSWatcher; close: () => void }>();
const vncSockets = new Map<ServerWebSocket<WsClientData>, { write(data: Uint8Array | string): number; end(): void }>();
const vncPendingBuffers = new Map<ServerWebSocket<WsClientData>, Array<Uint8Array | string>>();

function getShellCommand(): string[] {
  if (process.platform === "win32") {
    return ["powershell.exe", "-NoLogo", "-NoProfile", "-NoExit", "-Command", "-"];
  }
  // Use `script` on Linux/Debian/Ubuntu for a true PTY without native C++ bindings
  if (existsSync("/usr/bin/script") || existsSync("/bin/script")) {
    return ["script", "-qfc", "/bin/bash -i", "/dev/null"];
  }
  return ["/bin/bash", "-i"];
}

async function pipeStreamToWs(
  stream: ReadableStream<Uint8Array> | number | undefined,
  ws: ServerWebSocket<WsClientData>
) {
  if (!stream || typeof stream === "number") return;
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && ws.readyState === 1) {
        ws.send(decoder.decode(value, { stream: true }));
      }
    }
  } catch {
    // stream closed
  }
}

export const websocketHandler: Bun.WebSocketHandler<WsClientData> = {
  open(ws) {
    const { channel, username, userId, bowlId } = ws.data;

    if (channel === "terminal") {
      const cmd = getShellCommand();
      const proc = Bun.spawn(cmd, {
        cwd: process.env.HOME || process.cwd(),
        env: {
          ...process.env,
          TERM: "xterm-256color",
          COLORTERM: "truecolor",
        },
        stdin: "pipe",
        stdout: "pipe",
        stderr: "pipe",
      });

      const stdin = proc.stdin;
      const writer = {
        write(chunk: Uint8Array | string) {
          if (stdin && typeof stdin !== "number") {
            stdin.write(chunk);
            if ("flush" in stdin && typeof stdin.flush === "function") {
              stdin.flush();
            }
          }
        },
        end() {
          if (stdin && typeof stdin !== "number") {
            stdin.end();
          }
        },
      };

      const isWindowsPipe = process.platform === "win32";
      terminalSessions.set(ws, { proc, writer, isWindowsPipe, lineBuffer: "" });

      if (isWindowsPipe) {
        ws.send(`\x1b[36mDumplingPanel Shell (PowerShell)\x1b[0m\r\nPS ${process.cwd()}> `);
      }

      logAudit({
        userId,
        username,
        action: "TERMINAL_OPEN",
        target: cmd[0] ?? "shell",
      });

      void pipeStreamToWs(proc.stdout, ws);
      void pipeStreamToWs(proc.stderr, ws);

      void proc.exited.then((code) => {
        if (ws.readyState === 1) {
          ws.send(`\r\n\x1b[33m[Process exited with code ${code}]\x1b[0m\r\n`);
          ws.close();
        }
      });
      return;
    }

    if (channel === "metrics") {
      const pushMetrics = async () => {
        if (ws.readyState !== 1) return;
        const snapshot = await collectSystemMetrics();
        ws.send(JSON.stringify(snapshot));
      };
      void pushMetrics();
      const timer = setInterval(() => {
        void pushMetrics();
      }, 2000);
      metricIntervals.set(ws, timer);
      return;
    }

    if (channel === "bowl-logs" && bowlId) {
      const row = db
        .query<BowlRecord, [number]>("SELECT * FROM bowls WHERE id = ?")
        .get(bowlId);
      if (!row || row.type !== "log_streamer") {
        ws.send(JSON.stringify({ type: "error", message: "Bowl not found" }));
        ws.close();
        return;
      }

      const config = JSON.parse(row.config_json) as LogStreamerConfig;
      const logPath = config.logPath;
      if (!logPath || !existsSync(logPath)) {
        ws.send(JSON.stringify({ type: "status", message: `Waiting for log file: ${logPath}` }));
        return;
      }

      let offset = statSync(logPath).size;
      const readNewBytes = () => {
        try {
          if (!existsSync(logPath)) return;
          const size = statSync(logPath).size;
          if (size < offset) {
            offset = 0; // log rotated/truncated
          }
          if (size > offset) {
            const len = size - offset;
            const buf = Buffer.alloc(len);
            const fd = openSync(logPath, "r");
            readSync(fd, buf, 0, len, offset);
            offset = size;
            const text = buf.toString("utf8");
            const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
            if (lines.length > 0 && ws.readyState === 1) {
              ws.send(JSON.stringify({ type: "lines", lines }));
            }
          }
        } catch {
          // ignore transient read errors
        }
      };

      const watcher = watch(logPath, () => {
        readNewBytes();
      });
      const pollTimer = setInterval(readNewBytes, 1500);

      logWatchers.set(ws, {
        watcher,
        close: () => clearInterval(pollTimer),
      });
      return;
    }

    if (channel === "vnc") {
      const host = ws.data.vncHost || "127.0.0.1";
      const port = Number(ws.data.vncPort || 5900);
      vncPendingBuffers.set(ws, []);
      Bun.connect({
        hostname: host,
        port,
        socket: {
          open(sock) {
            vncSockets.set(ws, sock);
            const pending = vncPendingBuffers.get(ws);
            if (pending && pending.length > 0) {
              for (const chunk of pending) {
                sock.write(chunk);
              }
            }
            vncPendingBuffers.delete(ws);
          },
          data(_sock, chunk) {
            if (ws.readyState === 1) {
              ws.sendBinary(chunk);
            }
          },
          close() {
            vncPendingBuffers.delete(ws);
            vncSockets.delete(ws);
            if (ws.readyState === 1) ws.close();
          },
          error() {
            vncPendingBuffers.delete(ws);
            vncSockets.delete(ws);
            if (ws.readyState === 1) ws.close(1011, "VNC TCP connection failed");
          },
        },
      }).catch(() => {
        vncPendingBuffers.delete(ws);
        if (ws.readyState === 1) ws.close(1011, "Unable to reach VNC server");
      });
    }
  },

  message(ws, rawMessage) {
    if (ws.data.channel === "vnc") {
      const payload = typeof rawMessage === "string" ? rawMessage : new Uint8Array(rawMessage);
      const sock = vncSockets.get(ws);
      if (sock) {
        sock.write(payload);
      } else {
        const pending = vncPendingBuffers.get(ws);
        if (pending) pending.push(payload);
      }
      return;
    }

    if (ws.data.channel !== "terminal") return;
    const session = terminalSessions.get(ws);
    if (!session) return;

    const text =
      typeof rawMessage === "string"
        ? rawMessage
        : new TextDecoder().decode(rawMessage);

    // Handle JSON control frames (e.g. resize)
    if (text.startsWith("{")) {
      try {
        const parsed = JSON.parse(text) as { type?: string; cols?: number; rows?: number };
        if (parsed.type === "resize") {
          // Resize handled cleanly on client; if using `stty` on POSIX we could forward
          return;
        }
      } catch {
        // Not JSON control, pass through as terminal input
      }
    }

    if (session.isWindowsPipe) {
      for (const ch of text) {
        if (ch === "\r" || ch === "\n") {
          const cmdLine = session.lineBuffer;
          session.lineBuffer = "";
          ws.send("\r\n");
          if (cmdLine.trim()) {
            session.writer.write(`${cmdLine}; Write-Host -NoNewline ("PS " + (Get-Location).Path + "> ")\n`);
          } else {
            ws.send(`PS ${process.cwd()}> `);
          }
        } else if (ch === "\x7f" || ch === "\b") {
          if (session.lineBuffer.length > 0) {
            session.lineBuffer = session.lineBuffer.slice(0, -1);
            ws.send("\b \b");
          }
        } else if (ch === "\x03") {
          session.lineBuffer = "";
          ws.send(`^C\r\nPS ${process.cwd()}> `);
        } else if (ch >= " ") {
          session.lineBuffer += ch;
          ws.send(ch);
        }
      }
      return;
    }

    session.writer.write(text);
  },

  close(ws) {
    const session = terminalSessions.get(ws);
    if (session) {
      try {
        session.writer.end();
        session.proc.kill();
      } catch {
        // ignore
      }
      terminalSessions.delete(ws);
    }

    const timer = metricIntervals.get(ws);
    if (timer) {
      clearInterval(timer);
      metricIntervals.delete(ws);
    }

    const logWatcher = logWatchers.get(ws);
    if (logWatcher) {
      logWatcher.watcher.close();
      logWatcher.close();
      logWatchers.delete(ws);
    }

    vncPendingBuffers.delete(ws);
    const vncSock = vncSockets.get(ws);
    if (vncSock) {
      try {
        vncSock.end();
      } catch {
        // ignore
      }
      vncSockets.delete(ws);
    }
  },
};
