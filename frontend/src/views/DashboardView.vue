<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  IconBrandDocker,
  IconFolder,
  IconSettings,
  IconTerminal2,
} from "@tabler/icons-vue";
import { buildWsUrl } from "../api/client";
import SimpleIcon from "../components/SimpleIcon.vue";
import { findDesktopApp } from "../desktop/appRegistry";
import { useDesktopStore } from "../stores/desktop";

interface SystemMetrics {
  timestamp: number;
  hostname: string;
  platform: string;
  release: string;
  arch: string;
  uptimeSeconds: number;
  cpuModel: string;
  cpuCores: number;
  cpuUsagePercent: number;
  loadAverage: [number, number, number];
  memoryTotalBytes: number;
  memoryUsedBytes: number;
  memoryUsagePercent: number;
  diskTotalBytes: number;
  diskUsedBytes: number;
  diskUsagePercent: number;
  networkRxBytesPerSec: number;
  networkTxBytesPerSec: number;
  temperatureCelsius: number | null;
}

const { t } = useI18n();
const desktop = useDesktopStore();

function launchQuickApp(appId: string) {
  const app = findDesktopApp(appId);
  if (!app) return;
  desktop.openWindow({
    id: app.id,
    appId: app.id,
    title: t(app.titleKey),
    iconName: app.iconName,
    width: app.defaultWidth,
    height: app.defaultHeight,
  });
}
const metrics = ref<SystemMetrics | null>(null);
const connected = ref(false);
const cpuHistory = ref<number[]>([]);
const ramHistory = ref<number[]>([]);
let ws: WebSocket | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, idx)).toFixed(1)} ${units[idx]}`;
}

function formatUptime(sec: number): string {
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  return `${days}d ${hours}h ${mins}m`;
}

function barColor(pct: number): string {
  if (pct >= 85) return "bg-danger";
  if (pct >= 65) return "bg-warning";
  return "bg-success";
}

function buildSparklinePoints(values: number[], width = 320, height = 80): string {
  if (values.length === 0) return `0,${height} ${width},${height}`;
  if (values.length === 1) {
    const y = height - (values[0]! / 100) * height;
    return `0,${y} ${width},${y}`;
  }
  return values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - (Math.max(0, Math.min(100, v)) / 100) * (height - 8) - 4;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

function buildAreaPoints(values: number[], width = 320, height = 80): string {
  const line = buildSparklinePoints(values, width, height);
  return `0,${height} ${line} ${width},${height}`;
}

const cpuLine = computed(() => buildSparklinePoints(cpuHistory.value));
const cpuArea = computed(() => buildAreaPoints(cpuHistory.value));
const ramLine = computed(() => buildSparklinePoints(ramHistory.value));
const ramArea = computed(() => buildAreaPoints(ramHistory.value));

const osIcon = computed(() => {
  const rel = (metrics.value?.release ?? "").toLowerCase();
  if (rel.includes("ubuntu")) return "ubuntu";
  if (rel.includes("debian")) return "debian";
  return "linux";
});

function connectWs() {
  ws = new WebSocket(buildWsUrl("/ws/metrics"));
  ws.onopen = () => {
    connected.value = true;
  };
  ws.onmessage = (ev) => {
    const data = JSON.parse(String(ev.data)) as SystemMetrics;
    metrics.value = data;
    cpuHistory.value = [...cpuHistory.value.slice(-29), data.cpuUsagePercent];
    ramHistory.value = [...ramHistory.value.slice(-29), data.memoryUsagePercent];
  };
  ws.onclose = () => {
    connected.value = false;
    reconnectTimer = setTimeout(connectWs, 3000);
  };
}

onMounted(connectWs);
onUnmounted(() => {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  ws?.close();
});
</script>

<template>
  <div>
    <!-- Hero Banner -->
    <div class="card dp-hero-banner mb-4">
      <div class="card-body p-4">
        <div class="row align-items-center g-3">
          <div class="col-auto">
            <div class="avatar avatar-lg bg-white-lt rounded-3">
              <SimpleIcon :name="osIcon" :size="30" />
            </div>
          </div>
          <div class="col">
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <h2 class="mb-0 text-white">{{ metrics?.hostname || t("dashboard.title") }}</h2>
              <span class="badge" :class="connected ? 'bg-success-lt' : 'bg-warning-lt'">
                <span
                  class="status-dot status-dot-animated me-1"
                  :class="connected ? 'bg-success' : 'bg-warning'"
                ></span>
                {{ connected ? t("dashboard.liveConnected") : t("dashboard.reconnecting") }}
              </span>
            </div>
            <div class="text-secondary small mt-1">
              <span v-if="metrics">
                {{ metrics.platform }} · {{ metrics.arch }} · {{ t("dashboard.uptime") }}:
                <strong>{{ formatUptime(metrics.uptimeSeconds) }}</strong>
              </span>
              <span v-else>{{ t("dashboard.subtitle") }}</span>
            </div>
          </div>
          <div class="col-12 col-md-auto d-flex flex-wrap gap-2">
            <button type="button" class="btn btn-light btn-sm" @click="launchQuickApp('terminal')">
              <IconTerminal2 :size="16" class="me-1" />
              {{ t("nav.terminal") }}
            </button>
            <button type="button" class="btn btn-outline-light btn-sm" @click="launchQuickApp('docker')">
              <IconBrandDocker :size="16" class="me-1" />
              Docker
            </button>
            <button type="button" class="btn btn-outline-light btn-sm" @click="launchQuickApp('files')">
              <IconFolder :size="16" class="me-1" />
              {{ t("nav.files") }}
            </button>
            <button type="button" class="btn btn-outline-light btn-sm" @click="launchQuickApp('settings')">
              <IconSettings :size="16" class="me-1" />
              {{ t("nav.settings") }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="metrics" class="row row-deck row-cards">
      <!-- CPU -->
      <div class="col-sm-6 col-lg-3">
        <div class="card dp-hover-lift">
          <div class="card-body">
            <div class="subheader">{{ t("dashboard.cpu") }}</div>
            <div class="h1 mb-2">{{ metrics.cpuUsagePercent }}%</div>
            <div class="progress progress-sm mb-2">
              <div
                class="progress-bar"
                :class="barColor(metrics.cpuUsagePercent)"
                :style="{ width: `${metrics.cpuUsagePercent}%` }"
              ></div>
            </div>
            <div class="text-secondary small text-truncate">
              {{ metrics.cpuCores }} {{ t("dashboard.cores") }} · {{ metrics.cpuModel }}
            </div>
          </div>
        </div>
      </div>

      <!-- RAM -->
      <div class="col-sm-6 col-lg-3">
        <div class="card dp-hover-lift">
          <div class="card-body">
            <div class="subheader">{{ t("dashboard.ram") }}</div>
            <div class="h1 mb-2">{{ metrics.memoryUsagePercent }}%</div>
            <div class="progress progress-sm mb-2">
              <div
                class="progress-bar"
                :class="barColor(metrics.memoryUsagePercent)"
                :style="{ width: `${metrics.memoryUsagePercent}%` }"
              ></div>
            </div>
            <div class="text-secondary small">
              {{ formatBytes(metrics.memoryUsedBytes) }} / {{ formatBytes(metrics.memoryTotalBytes) }}
            </div>
          </div>
        </div>
      </div>

      <!-- Disk -->
      <div class="col-sm-6 col-lg-3">
        <div class="card dp-hover-lift">
          <div class="card-body">
            <div class="subheader">{{ t("dashboard.disk") }}</div>
            <div class="h1 mb-2">{{ metrics.diskUsagePercent }}%</div>
            <div class="progress progress-sm mb-2">
              <div
                class="progress-bar"
                :class="barColor(metrics.diskUsagePercent)"
                :style="{ width: `${metrics.diskUsagePercent}%` }"
              ></div>
            </div>
            <div class="text-secondary small">
              {{ formatBytes(metrics.diskUsedBytes) }} / {{ formatBytes(metrics.diskTotalBytes) }}
            </div>
          </div>
        </div>
      </div>

      <!-- Network I/O -->
      <div class="col-sm-6 col-lg-3">
        <div class="card dp-hover-lift">
          <div class="card-body">
            <div class="subheader">{{ t("dashboard.network") }}</div>
            <div class="h3 mb-1">↓ {{ formatBytes(metrics.networkRxBytesPerSec) }}/s</div>
            <div class="h3 mb-2 text-secondary">↑ {{ formatBytes(metrics.networkTxBytesPerSec) }}/s</div>
            <div class="text-secondary small">
              {{ t("dashboard.loadAvg") }}: {{ metrics.loadAverage.map((l) => l.toFixed(2)).join(" / ") }}
            </div>
          </div>
        </div>
      </div>

      <!-- Live CPU Chart -->
      <div class="col-lg-6">
        <div class="card">
          <div class="card-header d-flex justify-content-between align-items-center">
            <h3 class="card-title mb-0">{{ t("dashboard.cpu") }} — Live Trend</h3>
            <span class="badge bg-primary-lt">{{ metrics.cpuUsagePercent }}%</span>
          </div>
          <div class="card-body">
            <svg viewBox="0 0 320 80" class="w-100" style="height: 110px" preserveAspectRatio="none">
              <defs>
                <linearGradient id="cpuGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#6366f1" stop-opacity="0.4" />
                  <stop offset="100%" stop-color="#6366f1" stop-opacity="0.02" />
                </linearGradient>
              </defs>
              <polygon :points="cpuArea" fill="url(#cpuGrad)" />
              <polyline
                :points="cpuLine"
                fill="none"
                stroke="#6366f1"
                stroke-width="2.5"
                stroke-linejoin="round"
                stroke-linecap="round"
              />
            </svg>
          </div>
        </div>
      </div>

      <!-- Live RAM Chart -->
      <div class="col-lg-6">
        <div class="card">
          <div class="card-header d-flex justify-content-between align-items-center">
            <h3 class="card-title mb-0">{{ t("dashboard.ram") }} — Live Trend</h3>
            <span class="badge bg-teal-lt">{{ metrics.memoryUsagePercent }}%</span>
          </div>
          <div class="card-body">
            <svg viewBox="0 0 320 80" class="w-100" style="height: 110px" preserveAspectRatio="none">
              <defs>
                <linearGradient id="ramGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#10b981" stop-opacity="0.4" />
                  <stop offset="100%" stop-color="#10b981" stop-opacity="0.02" />
                </linearGradient>
              </defs>
              <polygon :points="ramArea" fill="url(#ramGrad)" />
              <polyline
                :points="ramLine"
                fill="none"
                stroke="#10b981"
                stroke-width="2.5"
                stroke-linejoin="round"
                stroke-linecap="round"
              />
            </svg>
          </div>
        </div>
      </div>

      <!-- Host Details -->
      <div class="col-12">
        <div class="card">
          <div class="card-body">
            <div class="row g-3 text-center text-sm-start">
              <div class="col-sm-6 col-md-3">
                <div class="text-secondary small">OS / Kernel</div>
                <div class="fw-bold">{{ metrics.platform }} {{ metrics.release }}</div>
              </div>
              <div class="col-sm-6 col-md-3">
                <div class="text-secondary small">{{ t("dashboard.uptime") }}</div>
                <div class="fw-bold">{{ formatUptime(metrics.uptimeSeconds) }}</div>
              </div>
              <div class="col-sm-6 col-md-3">
                <div class="text-secondary small">{{ t("dashboard.loadAvg") }}</div>
                <div class="fw-bold font-monospace">
                  {{ metrics.loadAverage.map((l) => l.toFixed(2)).join(" · ") }}
                </div>
              </div>
              <div class="col-sm-6 col-md-3">
                <div class="text-secondary small">{{ t("dashboard.temperature") }}</div>
                <div class="fw-bold">
                  {{ metrics.temperatureCelsius !== null ? `${metrics.temperatureCelsius} °C` : "N/A" }}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="card p-5 text-center text-secondary">
      <div class="spinner-border text-primary mx-auto mb-2" role="status"></div>
      <div>{{ t("common.loading") }}</div>
    </div>
  </div>
</template>
