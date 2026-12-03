<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { IconCpu, IconNote, IconX } from "@tabler/icons-vue";
import { useI18n } from "vue-i18n";
import { useDesktopStore } from "../stores/desktop";

defineProps<{
  metrics: {
    hostname: string;
    cpuUsagePercent: number;
    memoryUsagePercent: number;
    diskUsagePercent: number;
    networkRxBytesPerSec: number;
    networkTxBytesPerSec: number;
  } | null;
}>();

const { t } = useI18n();
const desktop = useDesktopStore();

function formatRate(bytes: number): string {
  if (!bytes) return "0 B/s";
  if (bytes < 1024) return `${bytes.toFixed(0)} B/s`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB/s`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB/s`;
}
</script>

<template>
  <div class="dp-widgets-stack">
    <!-- Floating System Monitor Widget -->
    <div v-if="desktop.showSystemWidget" class="card dp-desktop-widget shadow-sm">
      <div class="card-body p-3">
        <div class="d-flex align-items-center justify-content-between mb-2">
          <div class="d-flex align-items-center gap-2 fw-bold small">
            <IconCpu :size="16" class="text-primary" />
            <span>{{ metrics?.hostname || "VPS Monitor" }}</span>
          </div>
          <button
            type="button"
            class="btn btn-icon btn-sm btn-ghost-secondary"
            @click="desktop.showSystemWidget = false"
          >
            <IconX :size="13" />
          </button>
        </div>

        <div v-if="metrics" class="small">
          <div class="d-flex justify-content-between mb-1">
            <span>CPU</span>
            <span class="fw-bold">{{ metrics.cpuUsagePercent }}%</span>
          </div>
          <div class="progress progress-sm mb-2">
            <div class="progress-bar bg-indigo" :style="{ width: `${metrics.cpuUsagePercent}%` }"></div>
          </div>

          <div class="d-flex justify-content-between mb-1">
            <span>RAM</span>
            <span class="fw-bold">{{ metrics.memoryUsagePercent }}%</span>
          </div>
          <div class="progress progress-sm mb-2">
            <div class="progress-bar bg-teal" :style="{ width: `${metrics.memoryUsagePercent}%` }"></div>
          </div>

          <div class="d-flex justify-content-between text-secondary" style="font-size: 0.72rem">
            <span>↓ {{ formatRate(metrics.networkRxBytesPerSec) }}</span>
            <span>↑ {{ formatRate(metrics.networkTxBytesPerSec) }}</span>
          </div>
        </div>
        <div v-else class="text-secondary small">Connecting telemetry...</div>
      </div>
    </div>

    <!-- Floating Sticky Notes Widget -->
    <div v-if="desktop.showNotesWidget" class="card dp-desktop-widget shadow-sm">
      <div class="card-body p-3">
        <div class="d-flex align-items-center justify-content-between mb-2">
          <div class="d-flex align-items-center gap-2 fw-bold small">
            <IconNote :size="16" class="text-warning" />
            <span>{{ t("desktop.stickyNotes") }}</span>
          </div>
          <button
            type="button"
            class="btn btn-icon btn-sm btn-ghost-secondary"
            @click="desktop.showNotesWidget = false"
          >
            <IconX :size="13" />
          </button>
        </div>
        <textarea
          v-model="desktop.stickyNote"
          rows="5"
          class="form-control form-control-sm border-0 bg-transparent p-0 shadow-none"
          style="resize: none"
        ></textarea>
      </div>
    </div>
  </div>
</template>
