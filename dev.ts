/*
 * DumplingPanel - Unified Dev Runner (Backend + Frontend)
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */

const backend = Bun.spawn(["bun", "--watch", "backend/index.ts"], {
  stdout: "inherit",
  stderr: "inherit",
  stdin: "inherit",
});

const frontend = Bun.spawn(["bun", "--cwd", "frontend", "dev"], {
  stdout: "inherit",
  stderr: "inherit",
  stdin: "inherit",
});

function shutdown() {
  backend.kill();
  frontend.kill();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await Promise.race([backend.exited, frontend.exited]);
shutdown();
