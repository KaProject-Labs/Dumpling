<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { apiFetch, buildWsUrl } from "../api/client";
import CommandPalette from "../components/CommandPalette.vue";
import DesktopAppIcon from "../components/DesktopAppIcon.vue";
import DesktopWidgets from "../components/DesktopWidgets.vue";
import DesktopWindow from "../components/DesktopWindow.vue";
import KStyleTaskbar from "../components/KStyleTaskbar.vue";
import MacTopBarAndDock from "../components/MacTopBarAndDock.vue";
import { DESKTOP_APPS, type DesktopAppDef } from "../desktop/appRegistry";
import { useBowlsStore, type BowlDto } from "../stores/bowls";
import {
  type DetectedOsInfo,
  type DetectedServerApp,
  useDesktopStore,
  WALLPAPERS,
} from "../stores/desktop";

interface LiveMetrics {
  hostname: string;
  cpuUsagePercent: number;
  memoryUsagePercent: number;
  diskUsagePercent: number;
  networkRxBytesPerSec: number;
  networkTxBytesPerSec: number;
}

const { t } = useI18n();
const desktop = useDesktopStore();
const bowlsStore = useBowlsStore();

const cmdOpen = ref(false);
const wsConnected = ref(false);
const metrics = ref<LiveMetrics | null>(null);
let ws: WebSocket | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

const desktopBgStyle = computed(() => ({
  background: WALLPAPERS[desktop.wallpaper].css,
}));

function connectMetrics() {
  ws = new WebSocket(buildWsUrl("/ws/metrics"));
  ws.onopen = () => {
    wsConnected.value = true;
  };
  ws.onmessage = (ev) => {
    metrics.value = JSON.parse(String(ev.data)) as LiveMetrics;
  };
  ws.onclose = () => {
    wsConnected.value = false;
    reconnectTimer = setTimeout(connectMetrics, 4000);
  };
}

function onGlobalKey(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    cmdOpen.value = !cmdOpen.value;
  }
}

function openApp(app: DesktopAppDef) {
  desktop.openWindow({
    id: app.id,
    appId: app.id,
    title: t(app.titleKey),
    iconName: app.iconName,
    width: app.defaultWidth,
    height: app.defaultHeight,
  });
}

function openBowl(bowl: BowlDto) {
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

function openServerApp(app: DetectedServerApp) {
  desktop.openWindow({
    id: `server-app:${app.exec}`,
    appId: "server-app",
    title: app.name,
    iconName: "vps-desktop",
    serverAppExec: app.exec,
    width: 940,
    height: 620,
  });
}

async function detectHostOs() {
  try {
    desktop.osInfo = await apiFetch<DetectedOsInfo>("/api/system/desktop-env");
  } catch {
    // ignore
  }
}

onMounted(() => {
  void bowlsStore.fetchBowls();
  void detectHostOs();
  connectMetrics();
  window.addEventListener("keydown", onGlobalKey);

  if (desktop.windows.length === 0) {
    const dash = DESKTOP_APPS[0];
    if (dash) openApp(dash);
  }
});

onUnmounted(() => {
  window.removeEventListener("keydown", onGlobalKey);
  if (reconnectTimer) clearTimeout(reconnectTimer);
  ws?.close();
});
</script>

<template>
  <div
    class="dp-desktop-root"
    :class="desktop.desktopStyle === 'mac' ? 'dp-style-mac' : 'dp-style-k'"
    :style="desktopBgStyle"
  >
    <!-- Desktop Shortcut Icons Grid -->
    <div class="dp-desktop-icons">
      <button
        v-for="app in DESKTOP_APPS"
        :key="app.id"
        type="button"
        class="dp-desktop-icon-btn"
        @click="openApp(app)"
      >
        <span class="dp-desktop-icon-box shadow" :class="app.colorClass">
          <DesktopAppIcon :name="app.iconName" :size="24" />
        </span>
        <span class="dp-desktop-icon-label">{{ t(app.titleKey) }}</span>
      </button>

      <!-- Dynamic New Bowls Shortcuts -->
      <button
        v-for="bowl in bowlsStore.sidebarBowls"
        :key="bowl.id"
        type="button"
        class="dp-desktop-icon-btn"
        @click="openBowl(bowl)"
      >
        <span class="dp-desktop-icon-box shadow bg-dark text-white border border-light border-opacity-25">
          <DesktopAppIcon :name="bowl.icon" :is-simple-icon="true" :size="24" />
        </span>
        <span class="dp-desktop-icon-label">{{ bowl.name }}</span>
      </button>

      <!-- Detected Server Applications -->
      <button
        v-for="srvApp in desktop.osInfo?.installedApps ?? []"
        :key="srvApp.exec + srvApp.name"
        type="button"
        class="dp-desktop-icon-btn"
        @click="openServerApp(srvApp)"
      >
        <span class="dp-desktop-icon-box shadow bg-primary text-white">
          <DesktopAppIcon name="vps-desktop" :size="24" />
        </span>
        <span class="dp-desktop-icon-label">{{ srvApp.name }}</span>
      </button>
    </div>

    <!-- Floating Desktop Widgets -->
    <DesktopWidgets :metrics="metrics" />

    <!-- Floating Windows Layer -->
    <DesktopWindow
      v-for="win in desktop.windows"
      :key="win.id"
      :win="win"
    />

    <!-- Dual Theme Chrome -->
    <KStyleTaskbar
      v-if="desktop.desktopStyle === 'kstyle'"
      :ws-connected="wsConnected"
      @open-cmd="cmdOpen = true"
    />
    <MacTopBarAndDock
      v-else
      :ws-connected="wsConnected"
      @open-cmd="cmdOpen = true"
    />

    <CommandPalette :open="cmdOpen" @close="cmdOpen = false" />
  </div>
</template>
