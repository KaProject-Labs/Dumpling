/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */

import { defineAsyncComponent, type Component } from "vue";

export interface DesktopAppDef {
  id: string;
  titleKey: string;
  category: "Core" | "Server" | "Network & Security" | "Bowls" | "System";
  iconName: string;
  colorClass: string;
  pinnedToDock?: boolean;
  defaultWidth?: number;
  defaultHeight?: number;
  component: Component;
}

export const DESKTOP_APPS: DesktopAppDef[] = [
  {
    id: "dashboard",
    titleKey: "nav.dashboard",
    category: "Core",
    iconName: "activity",
    colorClass: "bg-indigo text-white",
    pinnedToDock: true,
    defaultWidth: 1020,
    defaultHeight: 650,
    component: defineAsyncComponent(() => import("../views/DashboardView.vue")),
  },
  {
    id: "terminal",
    titleKey: "nav.terminal",
    category: "Core",
    iconName: "terminal",
    colorClass: "bg-dark text-white",
    pinnedToDock: true,
    defaultWidth: 920,
    defaultHeight: 560,
    component: defineAsyncComponent(() => import("../views/TerminalView.vue")),
  },
  {
    id: "vps-desktop",
    titleKey: "nav.vpsDesktop",
    category: "Core",
    iconName: "vps-desktop",
    colorClass: "bg-teal text-white",
    pinnedToDock: true,
    defaultWidth: 980,
    defaultHeight: 640,
    component: defineAsyncComponent(() => import("../views/VpsDesktopView.vue")),
  },
  {
    id: "multi-vps",
    titleKey: "nav.multiVps",
    category: "Core",
    iconName: "server",
    colorClass: "bg-teal text-white",
    pinnedToDock: true,
    defaultWidth: 980,
    defaultHeight: 640,
    component: defineAsyncComponent(() => import("../views/MultiVpsView.vue")),
  },
  {
    id: "files",
    titleKey: "nav.files",
    category: "Server",
    iconName: "folder",
    colorClass: "bg-amber text-white",
    pinnedToDock: true,
    defaultWidth: 980,
    defaultHeight: 620,
    component: defineAsyncComponent(() => import("../views/FileManager.vue")),
  },
  {
    id: "processes",
    titleKey: "nav.processes",
    category: "Server",
    iconName: "cpu",
    colorClass: "bg-cyan text-white",
    pinnedToDock: true,
    defaultWidth: 960,
    defaultHeight: 600,
    component: defineAsyncComponent(() => import("../views/ProcessManagerView.vue")),
  },
  {
    id: "docker",
    titleKey: "nav.docker",
    category: "Server",
    iconName: "docker",
    colorClass: "bg-blue text-white",
    pinnedToDock: true,
    defaultWidth: 960,
    defaultHeight: 600,
    component: defineAsyncComponent(() => import("../views/DockerView.vue")),
  },
  {
    id: "cron",
    titleKey: "nav.cron",
    category: "Server",
    iconName: "clock",
    colorClass: "bg-purple text-white",
    defaultWidth: 860,
    defaultHeight: 540,
    component: defineAsyncComponent(() => import("../views/CronView.vue")),
  },
  {
    id: "databases",
    titleKey: "nav.databases",
    category: "Server",
    iconName: "database",
    colorClass: "bg-teal text-white",
    defaultWidth: 980,
    defaultHeight: 620,
    component: defineAsyncComponent(() => import("../views/DatabasesView.vue")),
  },
  {
    id: "backups",
    titleKey: "nav.backups",
    category: "Server",
    iconName: "archive",
    colorClass: "bg-orange text-white",
    defaultWidth: 880,
    defaultHeight: 540,
    component: defineAsyncComponent(() => import("../views/BackupsView.vue")),
  },
  {
    id: "packages",
    titleKey: "nav.packages",
    category: "Server",
    iconName: "package",
    colorClass: "bg-lime text-white",
    defaultWidth: 880,
    defaultHeight: 580,
    component: defineAsyncComponent(() => import("../views/PackagesView.vue")),
  },
  {
    id: "caddy",
    titleKey: "nav.caddy",
    category: "Network & Security",
    iconName: "world",
    colorClass: "bg-green text-white",
    pinnedToDock: true,
    defaultWidth: 940,
    defaultHeight: 600,
    component: defineAsyncComponent(() => import("../views/CaddyManagerView.vue")),
  },
  {
    id: "ports",
    titleKey: "nav.ports",
    category: "Network & Security",
    iconName: "network",
    colorClass: "bg-pink text-white",
    defaultWidth: 900,
    defaultHeight: 560,
    component: defineAsyncComponent(() => import("../views/PortsFirewallView.vue")),
  },
  {
    id: "network-tools",
    titleKey: "nav.networkTools",
    category: "Network & Security",
    iconName: "wifi",
    colorClass: "bg-azure text-white",
    defaultWidth: 940,
    defaultHeight: 620,
    component: defineAsyncComponent(() => import("../views/NetworkToolsView.vue")),
  },
  {
    id: "ssh-keys",
    titleKey: "nav.sshKeys",
    category: "Network & Security",
    iconName: "key",
    colorClass: "bg-yellow text-dark",
    defaultWidth: 860,
    defaultHeight: 540,
    component: defineAsyncComponent(() => import("../views/SshKeysView.vue")),
  },
  {
    id: "audit",
    titleKey: "nav.audit",
    category: "Network & Security",
    iconName: "shield",
    colorClass: "bg-red text-white",
    defaultWidth: 920,
    defaultHeight: 560,
    component: defineAsyncComponent(() => import("../views/AuditLogsView.vue")),
  },
  {
    id: "bowls",
    titleKey: "nav.bowlsManager",
    category: "Bowls",
    iconName: "apps",
    colorClass: "bg-indigo text-white",
    pinnedToDock: true,
    defaultWidth: 960,
    defaultHeight: 620,
    component: defineAsyncComponent(() => import("../views/BowlsManager.vue")),
  },
  {
    id: "settings",
    titleKey: "nav.settings",
    category: "System",
    iconName: "settings",
    colorClass: "bg-secondary text-white",
    pinnedToDock: true,
    defaultWidth: 940,
    defaultHeight: 620,
    component: defineAsyncComponent(() => import("../views/SettingsView.vue")),
  },
];

export const BOWL_RUNNER_COMPONENT = defineAsyncComponent(
  () => import("../views/BowlRunnerView.vue")
);

export const SERVER_APP_COMPONENT = defineAsyncComponent(
  () => import("../views/ServerAppWindow.vue")
);

export function findDesktopApp(appId: string): DesktopAppDef | undefined {
  return DESKTOP_APPS.find((a) => a.id === appId);
}
