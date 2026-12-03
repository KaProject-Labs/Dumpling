<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 KaProject Labs
 * License: GNU GPL-3.0-or-later
 */
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  IconActivity,
  IconApps,
  IconArchive,
  IconBrandDocker,
  IconClock,
  IconCpu,
  IconDatabase,
  IconDeviceDesktop,
  IconFolder,
  IconKey,
  IconLayoutGrid,
  IconNetwork,
  IconPackage,
  IconSearch,
  IconServer,
  IconSettings,
  IconShieldCheck,
  IconTerminal2,
  IconWifi,
  IconWorldWww,
} from "@tabler/icons-vue";
import { useAuthStore } from "../stores/auth";
import { useBowlsStore } from "../stores/bowls";
import SimpleIcon from "../components/SimpleIcon.vue";

interface MenuItem {
  to: string;
  titleKey: string;
  descKey: string;
  category: string;
  color: string;
  icon: unknown;
}

const { t } = useI18n();
const auth = useAuthStore();
const bowlsStore = useBowlsStore();
const query = ref("");

const menuItems: MenuItem[] = [
  { to: "/", titleKey: "nav.dashboard", descKey: "mainMenu.descDashboard", category: "Core", color: "bg-indigo text-white", icon: IconActivity },
  { to: "/terminal", titleKey: "nav.terminal", descKey: "mainMenu.descTerminal", category: "Core", color: "bg-dark text-white", icon: IconTerminal2 },
  { to: "/desktop", titleKey: "mainMenu.desktopUi", descKey: "mainMenu.descDesktop", category: "Core", color: "bg-primary text-white", icon: IconDeviceDesktop },
  { to: "/multi-vps", titleKey: "nav.multiVps", descKey: "mainMenu.descMultiVps", category: "Core", color: "bg-teal text-white", icon: IconServer },

  { to: "/processes", titleKey: "nav.processes", descKey: "mainMenu.descProcesses", category: "Server", color: "bg-cyan text-white", icon: IconCpu },
  { to: "/docker", titleKey: "nav.docker", descKey: "mainMenu.descDocker", category: "Server", color: "bg-blue text-white", icon: IconBrandDocker },
  { to: "/files", titleKey: "nav.files", descKey: "mainMenu.descFiles", category: "Server", color: "bg-amber text-white", icon: IconFolder },
  { to: "/cron", titleKey: "nav.cron", descKey: "mainMenu.descCron", category: "Server", color: "bg-purple text-white", icon: IconClock },
  { to: "/databases", titleKey: "nav.databases", descKey: "mainMenu.descDatabases", category: "Server", color: "bg-teal text-white", icon: IconDatabase },
  { to: "/backups", titleKey: "nav.backups", descKey: "mainMenu.descBackups", category: "Server", color: "bg-orange text-white", icon: IconArchive },
  { to: "/packages", titleKey: "nav.packages", descKey: "mainMenu.descPackages", category: "Server", color: "bg-lime text-white", icon: IconPackage },

  { to: "/caddy", titleKey: "nav.caddy", descKey: "mainMenu.descCaddy", category: "Network & Security", color: "bg-green text-white", icon: IconWorldWww },
  { to: "/ports", titleKey: "nav.ports", descKey: "mainMenu.descPorts", category: "Network & Security", color: "bg-pink text-white", icon: IconNetwork },
  { to: "/network-tools", titleKey: "nav.networkTools", descKey: "mainMenu.descNetworkTools", category: "Network & Security", color: "bg-azure text-white", icon: IconWifi },
  { to: "/ssh-keys", titleKey: "nav.sshKeys", descKey: "mainMenu.descSshKeys", category: "Network & Security", color: "bg-yellow text-dark", icon: IconKey },
  { to: "/audit", titleKey: "nav.audit", descKey: "mainMenu.descAudit", category: "Network & Security", color: "bg-red text-white", icon: IconShieldCheck },

  { to: "/bowls", titleKey: "nav.bowlsManager", descKey: "mainMenu.descBowls", category: "System", color: "bg-indigo text-white", icon: IconApps },
  { to: "/settings", titleKey: "nav.settings", descKey: "mainMenu.descSettings", category: "System", color: "bg-secondary text-white", icon: IconSettings },
];

const categories = ["Core", "Server", "Network & Security", "System"];

const filteredByCategory = computed(() => {
  const q = query.value.trim().toLowerCase();
  return categories
    .map((cat) => {
      const items = menuItems.filter((item) => {
        if (item.category !== cat) return false;
        if (!q) return true;
        return (
          t(item.titleKey).toLowerCase().includes(q) ||
          t(item.descKey).toLowerCase().includes(q) ||
          cat.toLowerCase().includes(q)
        );
      });
      return { category: cat, items };
    })
    .filter((group) => group.items.length > 0);
});
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-4">
      <div class="row align-items-center g-3">
        <div class="col">
          <h2 class="page-title d-flex align-items-center gap-2">
            <IconLayoutGrid :size="24" />
            {{ t("mainMenu.title") }}
          </h2>
          <div class="text-secondary small">
            {{ t("mainMenu.welcome", { user: auth.user?.username || "admin" }) }}
          </div>
        </div>
        <div class="col-12 col-md-4">
          <div class="input-icon">
            <span class="input-icon-addon">
              <IconSearch :size="16" />
            </span>
            <input
              v-model="query"
              type="text"
              class="form-control"
              :placeholder="t('mainMenu.searchPlaceholder')"
            />
          </div>
        </div>
      </div>
    </div>

    <div v-for="group in filteredByCategory" :key="group.category" class="mb-4">
      <h3 class="text-uppercase text-secondary small fw-bold mb-3">{{ group.category }}</h3>
      <div class="row row-cards">
        <div v-for="item in group.items" :key="item.to" class="col-sm-6 col-md-4 col-lg-3">
          <RouterLink :to="item.to" class="card card-link dp-hover-lift text-decoration-none h-100">
            <div class="card-body d-flex align-items-start gap-3">
              <span class="avatar rounded" :class="item.color">
                <component :is="item.icon" :size="20" />
              </span>
              <div class="min-w-0">
                <div class="fw-semibold text-body">{{ t(item.titleKey) }}</div>
                <div class="text-secondary small mt-1">{{ t(item.descKey) }}</div>
              </div>
            </div>
          </RouterLink>
        </div>
      </div>
    </div>

    <div v-if="bowlsStore.sidebarBowls.length > 0 && !query.trim()" class="mb-4">
      <h3 class="text-uppercase text-secondary small fw-bold mb-3">{{ t("nav.bowlsSection") }}</h3>
      <div class="row row-cards">
        <div v-for="bowl in bowlsStore.sidebarBowls" :key="bowl.id" class="col-sm-6 col-md-4 col-lg-3">
          <RouterLink
            :to="`/bowls/${bowl.slug}`"
            class="card card-link dp-hover-lift text-decoration-none h-100"
          >
            <div class="card-body d-flex align-items-start gap-3">
              <span class="avatar rounded bg-dark text-white">
                <SimpleIcon :name="bowl.icon" :size="20" />
              </span>
              <div class="min-w-0">
                <div class="fw-semibold text-body">{{ bowl.name }}</div>
                <div class="text-secondary small mt-1 text-truncate">
                  {{ bowl.description || bowl.type }}
                </div>
              </div>
            </div>
          </RouterLink>
        </div>
      </div>
    </div>
  </div>
</template>
