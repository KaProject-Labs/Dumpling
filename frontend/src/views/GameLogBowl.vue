<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { apiFetch, buildWsUrl } from "../api/client";
import SimpleIcon from "../components/SimpleIcon.vue";
import type { BowlDto, LogStreamerConfig } from "../stores/bowls";

const props = defineProps<{ bowl: BowlDto }>();
const { t } = useI18n();

const lines = ref<string[]>([]);
const filterKeyword = ref((props.bowl.config as LogStreamerConfig).defaultFilter ?? "");
const commandInput = ref("");
const commandOutput = ref("");
const autoScroll = ref(true);
const logBox = ref<HTMLElement | null>(null);
let ws: WebSocket | null = null;

const filteredLines = computed(() => {
  const kw = filterKeyword.value.trim().toLowerCase();
  if (!kw) return lines.value;
  return lines.value.filter((l) => l.toLowerCase().includes(kw));
});

async function scrollBottom() {
  if (!autoScroll.value) return;
  await nextTick();
  if (logBox.value) {
    logBox.value.scrollTop = logBox.value.scrollHeight;
  }
}

async function initStream() {
  ws?.close();
  lines.value = [];
  const tail = await apiFetch<{ lines: string[]; missing: boolean; logPath: string }>(
    `/api/bowls/${props.bowl.id}/logs/tail?lines=200`
  );
  lines.value = tail.lines;
  await scrollBottom();

  ws = new WebSocket(buildWsUrl(`/ws/bowl-logs?bowlId=${props.bowl.id}`));
  ws.onmessage = async (ev) => {
    const msg = JSON.parse(String(ev.data)) as { type: string; lines?: string[]; message?: string };
    if (msg.type === "lines" && msg.lines) {
      lines.value = [...lines.value.slice(-1500), ...msg.lines];
      await scrollBottom();
    } else if (msg.message) {
      lines.value.push(`[DumplingPanel] ${msg.message}`);
    }
  };
}

async function sendCommand() {
  const cmd = commandInput.value.trim();
  if (!cmd) return;
  commandInput.value = "";
  try {
    const res = await apiFetch<{ ok: boolean; output: string }>(
      `/api/bowls/${props.bowl.id}/command`,
      {
        method: "POST",
        body: JSON.stringify({ command: cmd }),
      }
    );
    commandOutput.value = res.output || "OK";
  } catch (err) {
    commandOutput.value = err instanceof Error ? err.message : "Error";
  }
}

watch(() => props.bowl.id, () => {
  void initStream();
});

onMounted(initStream);
onUnmounted(() => {
  ws?.close();
});
</script>

<template>
  <div class="card">
    <div class="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
      <div class="d-flex align-items-center gap-2">
        <SimpleIcon :name="bowl.icon" :size="22" />
        <div>
          <h3 class="card-title mb-0">{{ bowl.name }}</h3>
          <div class="text-secondary small">{{ (bowl.config as LogStreamerConfig).logPath }}</div>
        </div>
      </div>

      <div class="d-flex align-items-center gap-2">
        <input
          v-model="filterKeyword"
          type="text"
          class="form-control form-control-sm"
          style="width: 240px"
          :placeholder="t('bowls.filterPlaceholder')"
        />
        <label class="form-check form-check-inline mb-0 small">
          <input v-model="autoScroll" class="form-check-input" type="checkbox" />
          <span class="form-check-label">{{ t("bowls.autoScroll") }}</span>
        </label>
        <button type="button" class="btn btn-sm btn-outline-secondary" @click="lines = []">
          {{ t("bowls.clearLogs") }}
        </button>
      </div>
    </div>

    <div
      ref="logBox"
      class="card-body font-monospace small"
      style="height: 55vh; overflow-y: auto; background: #0f172a; color: #e2e8f0"
    >
      <div v-for="(line, idx) in filteredLines" :key="idx" class="text-break">
        {{ line }}
      </div>
    </div>

    <div class="card-footer">
      <form class="input-group" @submit.prevent="sendCommand">
        <input
          v-model="commandInput"
          type="text"
          class="form-control font-monospace"
          :placeholder="t('bowls.commandPlaceholder')"
        />
        <button type="submit" class="btn btn-primary">{{ t("bowls.sendCommand") }}</button>
      </form>
      <div v-if="commandOutput" class="text-secondary small mt-2 font-monospace">
        &gt; {{ commandOutput }}
      </div>
    </div>
  </div>
</template>
