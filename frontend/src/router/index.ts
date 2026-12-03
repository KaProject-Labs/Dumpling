/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */

import { createRouter, createWebHistory } from "vue-router";
import { useAuthStore } from "../stores/auth";
import SshKeysView from "../views/SshKeysView.vue";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/setup", name: "setup", component: () => import("../views/SetupView.vue") },
    { path: "/login", name: "login", component: () => import("../views/LoginView.vue") },
    {
      path: "/desktop",
      name: "desktop",
      meta: { requiresAuth: true },
      component: () => import("../views/DesktopEnvironment.vue"),
    },
    {
      path: "/",
      component: () => import("../components/AppLayout.vue"),
      meta: { requiresAuth: true },
      children: [
        { path: "", name: "dashboard", component: () => import("../views/DashboardView.vue") },
        { path: "menu", name: "main-menu", component: () => import("../views/MainMenuView.vue") },
        { path: "multi-vps", name: "multi-vps", component: () => import("../views/MultiVpsView.vue") },
        { path: "terminal", name: "terminal", component: () => import("../views/TerminalView.vue") },
        { path: "processes", name: "processes", component: () => import("../views/ProcessManagerView.vue") },
        { path: "docker", name: "docker", component: () => import("../views/DockerView.vue") },
        { path: "files", name: "files", component: () => import("../views/FileManager.vue") },
        { path: "cron", name: "cron", component: () => import("../views/CronView.vue") },
        { path: "databases", name: "databases", component: () => import("../views/DatabasesView.vue") },
        { path: "backups", name: "backups", component: () => import("../views/BackupsView.vue") },
        { path: "packages", name: "packages", component: () => import("../views/PackagesView.vue") },
        { path: "caddy", name: "caddy", component: () => import("../views/CaddyManagerView.vue") },
        { path: "ports", name: "ports", component: () => import("../views/PortsFirewallView.vue") },
        { path: "network-tools", name: "network-tools", component: () => import("../views/NetworkToolsView.vue") },
        { path: "ssh-keys", name: "ssh-keys", component: SshKeysView },
        { path: "audit", name: "audit", component: () => import("../views/AuditLogsView.vue") },
        { path: "settings", name: "settings", component: () => import("../views/SettingsView.vue") },
        { path: "bowls", name: "bowls-manager", component: () => import("../views/BowlsManager.vue") },
        { path: "bowls/:slug", name: "bowl-runner", component: () => import("../views/BowlRunnerView.vue") },
      ],
    },
  ],
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  if (!auth.initialized) {
    await auth.checkStatus();
  }

  if (auth.needsSetup) {
    if (to.name !== "setup") return { name: "setup" };
    return true;
  }

  if (to.name === "setup") {
    return auth.user ? { name: "main-menu" } : { name: "login" };
  }

  if (to.matched.some((r) => r.meta.requiresAuth) && !auth.user) {
    return { name: "login" };
  }

  if (to.name === "login" && auth.user) {
    return { name: "main-menu" };
  }

  return true;
});

router.onError((err, to) => {
  if (
    err instanceof Error &&
    (err.message.includes("Failed to fetch dynamically imported module") ||
      err.message.includes("Importing a module script failed"))
  ) {
    window.location.assign(to.fullPath);
  }
});
