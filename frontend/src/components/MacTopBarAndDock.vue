<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import {
  IconArrowBackUp,
  IconCpu,
  IconLayoutDashboard,
  IconLogout,
  IconMoon,
  IconNote,
  IconSearch,
  IconSettings,
  IconSun,
} from "@tabler/icons-vue";
import { DESKTOP_APPS, type DesktopAppDef } from "../desktop/appRegistry";
import { setLocale, type SupportedLocale } from "../i18n";
import { useAuthStore } from "../stores/auth";
import { useBowlsStore, type BowlDto } from "../stores/bowls";
import { useDesktopStore } from "../stores/desktop";
import { useThemeStore } from "../stores/theme";
import DesktopAppIcon from "./DesktopAppIcon.vue";

defineProps<{
  wsConnected: boolean;
}>();

const emit = defineEmits<{
  (e: "open-cmd"): void;
}>();

const { t, locale } = useI18n();
const router = useRouter();
const auth = useAuthStore();
const bowlsStore = useBowlsStore();
const desktop = useDesktopStore();
const theme = useThemeStore();

const clockText = ref("");
let clockTimer: ReturnType<typeof setInterval> | null = null;

function updateClock() {
  const now = new Date();
  clockText.value = now.toLocaleTimeString([], {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

onMounted(() => {
  updateClock();
  clockTimer = setInterval(updateClock, 15000);
});

onUnmounted(() => {
  if (clockTimer) clearInterval(clockTimer);
});

const activeWindowTitle = computed(() => {
  const win = desktop.windows.find((w) => w.id === desktop.activeWindowId);
  return win ? win.title : "Finder";
});

const dockApps = computed(() => {
  const openIds = new Set(desktop.windows.map((w) => w.appId));
  return DESKTOP_APPS.filter((a) => a.pinnedToDock || openIds.has(a.id));
});

function isAppRunning(appId: string): boolean {
  return desktop.windows.some((w) => w.appId === appId);
}

function isBowlRunning(slug: string): boolean {
  return desktop.windows.some((w) => w.id === `bowl:${slug}`);
}

function launchApp(app: DesktopAppDef) {
  const existing = desktop.windows.find((w) => w.appId === app.id);
  if (existing && existing.minimized) {
    desktop.focusWindow(existing.id);
    return;
  }
  desktop.openWindow({
    id: app.id,
    appId: app.id,
    title: t(app.titleKey),
    iconName: app.iconName,
    width: app.defaultWidth,
    height: app.defaultHeight,
  });
}

function launchBowl(bowl: BowlDto) {
  desktop.openWindow({
    id: `bowl:${bowl.slug}`,
    appId: "bowl-runner",
    title: bowl.name,
    iconName: bowl.icon,
    isSimpleIcon: true,
    bowlSlug: bowl.slug,
    width: 920,
    height: 600,
  });
}

function switchLang(lang: SupportedLocale) {
  setLocale(lang);
}

async function handleLogout() {
  await auth.logout();
  await router.push({ name: "login" });
}

async function exitDesktop() {
  await router.push("/");
}

function openDesktopSettings() {
  const settingsApp = DESKTOP_APPS.find((a) => a.id === "settings");
  if (settingsApp) launchApp(settingsApp);
}
</script>

<template>
  <!-- Mac-Style Translucent Top Menu Bar -->
  <header class="dp-mac-menubar fixed-top d-flex align-items-center justify-content-between px-3">
    <div class="d-flex align-items-center gap-3">
      <span class="fw-bold d-flex align-items-center gap-1">
        <DesktopAppIcon
          :name="desktop.osInfo?.osSlug || 'linux'"
          :is-simple-icon="true"
          :size="14"
        />
        <span>{{ desktop.osInfo?.osName || "DumplingPanel" }}</span>
      </span>
      <span class="fw-semibold small opacity-75 d-none sm-inline d-sm-inline">
        {{ activeWindowTitle }}
      </span>
      <button
        type="button"
        class="btn btn-sm btn-ghost-light py-0 px-2"
        @click="emit('open-cmd')"
      >
        <IconSearch :size="13" class="me-1" />
        <span class="small d-none d-md-inline">Spotlight (Ctrl+K)</span>
      </button>
    </div>

    <div class="d-flex align-items-center gap-2">
      <span
        class="badge d-none d-md-inline-flex align-items-center gap-1"
        :class="wsConnected ? 'bg-success-lt' : 'bg-warning-lt'"
      >
        {{ wsConnected ? "VPS Online" : "Sync..." }}
      </span>

      <button
        type="button"
        class="btn btn-sm btn-ghost-light py-0 px-1"
        title="Toggle System Widget"
        @click="desktop.showSystemWidget = !desktop.showSystemWidget"
      >
        <IconCpu :size="14" />
      </button>

      <button
        type="button"
        class="btn btn-sm btn-ghost-light py-0 px-1"
        title="Toggle Sticky Notes"
        @click="desktop.showNotesWidget = !desktop.showNotesWidget"
      >
        <IconNote :size="14" />
      </button>

      <div class="btn-group btn-group-sm">
        <button
          type="button"
          class="btn py-0 px-2"
          :class="locale === 'en' ? 'btn-primary' : 'btn-outline-secondary'"
          @click="switchLang('en')"
        >
          EN
        </button>
        <button
          type="button"
          class="btn py-0 px-2"
          :class="locale === 'id' ? 'btn-primary' : 'btn-outline-secondary'"
          @click="switchLang('id')"
        >
          ID
        </button>
      </div>

      <button
        type="button"
        class="btn btn-sm btn-ghost-light py-0 px-1"
        :title="t('nav.settings')"
        @click="openDesktopSettings"
      >
        <IconSettings :size="14" />
      </button>

      <button
        type="button"
        class="btn btn-sm btn-ghost-light py-0 px-1"
        :title="t('common.darkMode')"
        @click="theme.toggle()"
      >
        <IconSun v-if="theme.mode === 'dark'" :size="14" />
        <IconMoon v-else :size="14" />
      </button>

      <button
        type="button"
        class="btn btn-sm btn-outline-info py-0 px-2 d-flex align-items-center gap-1"
        :title="t('desktop.exitToPanelTooltip')"
        @click="exitDesktop"
      >
        <IconArrowBackUp :size="13" />
        <span class="d-none d-md-inline">{{ t("desktop.exitToPanel") }}</span>
      </button>

      <button
        type="button"
        class="btn btn-sm btn-outline-light py-0 px-2 d-flex align-items-center gap-1"
        title="Switch to K-Style"
        @click="desktop.toggleDesktopStyle()"
      >
        <IconLayoutDashboard :size="13" />
        <span class="d-none d-lg-inline">K-Style</span>
      </button>

      <span class="small font-monospace d-none d-sm-inline">{{ clockText }}</span>

      <button
        type="button"
        class="btn btn-sm btn-ghost-danger py-0 px-1"
        :title="t('nav.logout')"
        @click="handleLogout"
      >
        <IconLogout :size="14" />
      </button>
    </div>
  </header>

  <!-- Mac-Style Floating Bottom Dock -->
  <div class="dp-mac-dock-wrap fixed-bottom d-flex justify-content-center pb-2 pe-none">
    <div class="dp-mac-dock d-flex align-items-end gap-2 px-3 py-2 pe-auto">
      <button
        v-for="app in dockApps"
        :key="app.id"
        type="button"
        class="dp-dock-item"
        :title="t(app.titleKey)"
        @click="launchApp(app)"
      >
        <span class="dp-dock-icon rounded-3 shadow-sm" :class="app.colorClass">
          <DesktopAppIcon :name="app.iconName" :size="24" />
        </span>
        <span v-if="isAppRunning(app.id)" class="dp-dock-dot"></span>
      </button>

      <div v-if="bowlsStore.sidebarBowls.length > 0" class="dp-dock-divider"></div>

      <button
        v-for="bowl in bowlsStore.sidebarBowls"
        :key="bowl.id"
        type="button"
        class="dp-dock-item"
        :title="bowl.name"
        @click="launchBowl(bowl)"
      >
        <span class="dp-dock-icon rounded-3 shadow-sm bg-dark text-white">
          <DesktopAppIcon :name="bowl.icon" :is-simple-icon="true" :size="22" />
        </span>
        <span v-if="isBowlRunning(bowl.slug)" class="dp-dock-dot"></span>
      </button>
    </div>
  </div>
</template>
