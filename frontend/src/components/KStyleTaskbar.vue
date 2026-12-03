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
  IconBrandApple,
  IconCpu,
  IconLogout,
  IconMoon,
  IconNote,
  IconPhoto,
  IconSearch,
  IconSettings,
  IconSun,
  IconWifi,
} from "@tabler/icons-vue";
import { DESKTOP_APPS, type DesktopAppDef } from "../desktop/appRegistry";
import { setLocale, type SupportedLocale } from "../i18n";
import { useAuthStore } from "../stores/auth";
import { useBowlsStore, type BowlDto } from "../stores/bowls";
import { useDesktopStore, WALLPAPERS, type WallpaperPreset } from "../stores/desktop";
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

const startMenuOpen = ref(false);
const menuSearch = ref("");
const clockText = ref("");
let clockTimer: ReturnType<typeof setInterval> | null = null;

function updateClock() {
  const now = new Date();
  clockText.value = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

onMounted(() => {
  updateClock();
  clockTimer = setInterval(updateClock, 15000);
});

onUnmounted(() => {
  if (clockTimer) clearInterval(clockTimer);
});

const filteredApps = computed(() => {
  const q = menuSearch.value.trim().toLowerCase();
  if (!q) return DESKTOP_APPS;
  return DESKTOP_APPS.filter(
    (a) => t(a.titleKey).toLowerCase().includes(q) || a.category.toLowerCase().includes(q)
  );
});

const filteredBowls = computed(() => {
  const q = menuSearch.value.trim().toLowerCase();
  if (!q) return bowlsStore.sidebarBowls;
  return bowlsStore.sidebarBowls.filter((b) => b.name.toLowerCase().includes(q));
});

function launchApp(app: DesktopAppDef) {
  desktop.openWindow({
    id: app.id,
    appId: app.id,
    title: t(app.titleKey),
    iconName: app.iconName,
    width: app.defaultWidth,
    height: app.defaultHeight,
  });
  startMenuOpen.value = false;
  menuSearch.value = "";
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
  startMenuOpen.value = false;
  menuSearch.value = "";
}

function switchLang(lang: SupportedLocale) {
  setLocale(lang);
}

async function handleLogout() {
  await auth.logout();
  await router.push({ name: "login" });
}

async function exitDesktop() {
  startMenuOpen.value = false;
  await router.push("/");
}

function openDesktopSettings() {
  const settingsApp = DESKTOP_APPS.find((a) => a.id === "settings");
  if (settingsApp) launchApp(settingsApp);
}
</script>

<template>
  <!-- Start Menu Backdrop -->
  <div
    v-if="startMenuOpen"
    class="dp-start-backdrop"
    @click="startMenuOpen = false"
  ></div>

  <!-- K-Style Start Menu Popover -->
  <Transition name="dp-fade">
    <div v-if="startMenuOpen" class="dp-start-menu card shadow-lg">
      <div class="card-body p-3">
        <div class="d-flex align-items-center justify-content-between mb-2">
          <div class="d-flex align-items-center gap-2">
            <DesktopAppIcon
              :name="desktop.osInfo?.osSlug || 'linux'"
              :is-simple-icon="true"
              :size="20"
            />
            <div>
              <div class="fw-bold small">
                {{ auth.user?.username }}@{{ desktop.osInfo?.hostname || "vps" }}
              </div>
              <div class="text-secondary" style="font-size: 0.7rem">
                {{ desktop.osInfo?.osName || "Headless OS" }}
              </div>
            </div>
          </div>
          <div class="d-flex gap-1">
            <button
              type="button"
              class="btn btn-sm btn-outline-secondary"
              title="Toggle System Widget"
              :class="{ active: desktop.showSystemWidget }"
              @click="desktop.showSystemWidget = !desktop.showSystemWidget"
            >
              <IconCpu :size="14" />
            </button>
            <button
              type="button"
              class="btn btn-sm btn-outline-secondary"
              title="Toggle Sticky Notes"
              :class="{ active: desktop.showNotesWidget }"
              @click="desktop.showNotesWidget = !desktop.showNotesWidget"
            >
              <IconNote :size="14" />
            </button>
            <button
              type="button"
              class="btn btn-sm btn-outline-secondary"
              :title="t('nav.settings')"
              @click="openDesktopSettings"
            >
              <IconSettings :size="14" />
            </button>
            <button
              type="button"
              class="btn btn-sm btn-outline-primary"
              :title="t('desktop.exitToPanelTooltip')"
              @click="exitDesktop"
            >
              <IconArrowBackUp :size="14" class="me-1" />
              {{ t("desktop.exitToPanel") }}
            </button>
            <button
              type="button"
              class="btn btn-sm btn-outline-danger"
              title="Sign Out"
              @click="handleLogout"
            >
              <IconLogout :size="14" />
            </button>
          </div>
        </div>

        <div class="input-icon mb-3">
          <span class="input-icon-addon"><IconSearch :size="15" /></span>
          <input
            v-model="menuSearch"
            type="text"
            class="form-control form-control-sm"
            :placeholder="t('common.search')"
          />
        </div>

        <div class="dp-start-grid mb-3">
          <button
            v-for="app in filteredApps"
            :key="app.id"
            type="button"
            class="dp-start-item btn btn-ghost-secondary text-start"
            @click="launchApp(app)"
          >
            <span class="avatar avatar-sm rounded-2 me-2" :class="app.colorClass">
              <DesktopAppIcon :name="app.iconName" :size="16" />
            </span>
            <span class="text-truncate small fw-medium">{{ t(app.titleKey) }}</span>
          </button>

          <button
            v-for="bowl in filteredBowls"
            :key="bowl.id"
            type="button"
            class="dp-start-item btn btn-ghost-secondary text-start"
            @click="launchBowl(bowl)"
          >
            <span class="avatar avatar-sm rounded-2 me-2 bg-primary-lt">
              <DesktopAppIcon :name="bowl.icon" :is-simple-icon="true" :size="16" />
            </span>
            <span class="text-truncate small fw-medium">{{ bowl.name }}</span>
          </button>
        </div>

        <!-- Wallpaper Quick Picker -->
        <div class="border-top pt-2 d-flex align-items-center justify-content-between">
          <span class="text-secondary small d-flex align-items-center gap-1">
            <IconPhoto :size="14" />
            Wallpaper
          </span>
          <div class="btn-group btn-group-sm">
            <button
              v-for="(wp, key) in WALLPAPERS"
              :key="key"
              type="button"
              class="btn btn-sm"
              :class="desktop.wallpaper === key ? 'btn-primary' : 'btn-outline-secondary'"
              :title="wp.label"
              @click="desktop.wallpaper = key as WallpaperPreset"
            >
              {{ wp.label.split(" ")[0] }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </Transition>

  <!-- K-Style Fixed-Bottom Taskbar -->
  <nav class="dp-k-taskbar fixed-bottom d-flex align-items-center justify-content-between px-2">
    <!-- Left: Start Button + Quick Search -->
    <div class="d-flex align-items-center gap-1">
      <button
        type="button"
        class="btn btn-sm dp-k-start-btn d-flex align-items-center gap-2"
        :class="{ active: startMenuOpen }"
        @click="startMenuOpen = !startMenuOpen"
      >
        <span style="font-size: 1.1rem">🥟</span>
        <span class="fw-bold d-none d-sm-inline">Dumpling</span>
      </button>

      <button
        type="button"
        class="btn btn-sm btn-icon btn-ghost-light"
        title="Quick Jump (Ctrl+K)"
        @click="emit('open-cmd')"
      >
        <IconSearch :size="16" />
      </button>
    </div>

    <!-- Center: Running Windows -->
    <div class="dp-k-tasks d-flex align-items-center gap-1 mx-2 overflow-auto">
      <button
        v-for="win in desktop.windows"
        :key="win.id"
        type="button"
        class="btn btn-sm dp-k-task-item d-flex align-items-center gap-2"
        :class="{
          active: desktop.activeWindowId === win.id && !win.minimized,
          minimized: win.minimized,
        }"
        @click="desktop.toggleMinimize(win.id)"
      >
        <DesktopAppIcon :name="win.iconName" :is-simple-icon="win.isSimpleIcon" :size="15" />
        <span class="text-truncate" style="max-width: 130px">{{ win.title }}</span>
      </button>
    </div>

    <!-- Right: System Tray -->
    <div class="d-flex align-items-center gap-2">
      <span
        class="badge d-none d-md-inline-flex align-items-center gap-1"
        :class="wsConnected ? 'bg-success-lt' : 'bg-warning-lt'"
        title="Live Telemetry"
      >
        <IconWifi :size="13" />
        <span>{{ wsConnected ? "Live" : "..." }}</span>
      </span>

      <div class="btn-group btn-group-sm">
        <button
          type="button"
          class="btn"
          :class="locale === 'en' ? 'btn-primary' : 'btn-outline-secondary'"
          @click="switchLang('en')"
        >
          EN
        </button>
        <button
          type="button"
          class="btn"
          :class="locale === 'id' ? 'btn-primary' : 'btn-outline-secondary'"
          @click="switchLang('id')"
        >
          ID
        </button>
      </div>

      <button
        type="button"
        class="btn btn-sm btn-icon btn-ghost-light"
        :title="t('common.darkMode')"
        @click="theme.toggle()"
      >
        <IconSun v-if="theme.mode === 'dark'" :size="16" />
        <IconMoon v-else :size="16" />
      </button>

      <button
        type="button"
        class="btn btn-sm btn-outline-info d-flex align-items-center gap-1"
        :title="t('desktop.exitToPanelTooltip')"
        @click="exitDesktop"
      >
        <IconArrowBackUp :size="14" />
        <span class="d-none d-xl-inline">{{ t("desktop.exitToPanel") }}</span>
      </button>

      <button
        type="button"
        class="btn btn-sm btn-outline-light d-flex align-items-center gap-1"
        title="Switch to Mac-Style"
        @click="desktop.toggleDesktopStyle()"
      >
        <IconBrandApple :size="15" />
        <span class="d-none d-lg-inline">Mac</span>
      </button>

      <span class="text-white small font-monospace px-1 d-none d-sm-inline">{{ clockText }}</span>

      <button
        type="button"
        class="dp-show-desktop-btn"
        title="Minimize All (Show Desktop)"
        @click="desktop.minimizeAll()"
      ></button>
    </div>
  </nav>
</template>
