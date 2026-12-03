<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import { nextTick, onMounted, onUnmounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { IconCopy, IconEraser, IconMinus, IconPlus, IconRefresh, IconX } from "@tabler/icons-vue";
import { buildWsUrl } from "../api/client";
import { useToastStore } from "../stores/toast";

interface TabSession {
  id: number;
  title: string;
  connected: boolean;
  term: Terminal;
  fit: FitAddon;
  ws: WebSocket;
}

const props = defineProps<{
  initialCommand?: string;
}>();

const { t } = useI18n();
const toast = useToastStore();
const tabs = ref<TabSession[]>([]);
const activeTabId = ref<number>(0);
const fontSize = ref(13);
const containerRefs = new Map<number, HTMLElement>();
const hostBoxRef = ref<HTMLElement | null>(null);
let nextId = 1;
let resizeObserver: ResizeObserver | null = null;
let lastObservedW = 0;
let lastObservedH = 0;
let resizeTimer: ReturnType<typeof setTimeout> | null = null;

function setContainerRef(id: number, el: unknown) {
  if (el instanceof HTMLElement) {
    containerRefs.set(id, el);
  }
}

async function createTab(autoCommand?: string) {
  const id = nextId++;
  const term = new Terminal({
    cursorBlink: true,
    fontSize: fontSize.value,
    scrollback: 3000,
    fastScrollModifier: "alt",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    theme: {
      background: "#0f172a",
      foreground: "#e2e8f0",
    },
  });
  const fit = new FitAddon();
  term.loadAddon(fit);

  const ws = new WebSocket(buildWsUrl("/ws/terminal"));
  const session: TabSession = {
    id,
    title: autoCommand ? autoCommand : `Terminal #${id}`,
    connected: false,
    term,
    fit,
    ws,
  };

  ws.onopen = () => {
    session.connected = true;
    fit.fit();
    ws.send(JSON.stringify({ type: "resize", cols: term.cols, rows: term.rows }));
    if (autoCommand) {
      ws.send(`${autoCommand}\n`);
    }
  };
  ws.onmessage = (ev) => {
    const vp = term.buffer.active;
    const atBottom = vp.viewportY >= vp.baseY;
    term.write(String(ev.data), () => {
      if (atBottom) {
        term.scrollToBottom();
      }
    });
  };
  ws.onclose = () => {
    session.connected = false;
  };
  term.onData((data) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(data);
    }
  });

  tabs.value.push(session);
  activeTabId.value = id;

  await nextTick();
  const hostEl = containerRefs.get(id);
  if (hostEl) {
    term.open(hostEl);
    fit.fit();
    term.focus();
  }
}

function closeTab(id: number) {
  const idx = tabs.value.findIndex((s) => s.id === id);
  if (idx === -1) return;
  const session = tabs.value[idx]!;
  session.ws.close();
  session.term.dispose();
  tabs.value.splice(idx, 1);
  containerRefs.delete(id);
  if (activeTabId.value === id && tabs.value.length > 0) {
    activeTabId.value = tabs.value[0]!.id;
  }
}

function handleResize() {
  const active = tabs.value.find((s) => s.id === activeTabId.value);
  if (!active) return;
  active.fit.fit();
  if (active.ws.readyState === WebSocket.OPEN) {
    active.ws.send(
      JSON.stringify({ type: "resize", cols: active.term.cols, rows: active.term.rows })
    );
  }
}

function clearActive() {
  const active = tabs.value.find((s) => s.id === activeTabId.value);
  active?.term.clear();
}

async function copySelection() {
  const active = tabs.value.find((s) => s.id === activeTabId.value);
  const text = active?.term.getSelection() ?? "";
  if (!text) return;
  await navigator.clipboard.writeText(text);
  toast.push("Copied selection", "info");
}

function adjustFont(delta: number) {
  fontSize.value = Math.max(10, Math.min(22, fontSize.value + delta));
  for (const s of tabs.value) {
    s.term.options.fontSize = fontSize.value;
    s.fit.fit();
  }
}

function sendSnippet(cmd: string) {
  const active = tabs.value.find((s) => s.id === activeTabId.value);
  if (active && active.ws.readyState === WebSocket.OPEN) {
    active.ws.send(`${cmd}\n`);
    active.term.focus();
  }
}

onMounted(() => {
  void createTab(props.initialCommand);
  window.addEventListener("resize", handleResize);
  if (hostBoxRef.value) {
    resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (Math.abs(w - lastObservedW) < 8 && Math.abs(h - lastObservedH) < 8) return;
      lastObservedW = w;
      lastObservedH = h;
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => handleResize(), 120);
    });
    resizeObserver.observe(hostBoxRef.value);
  }
});

onUnmounted(() => {
  window.removeEventListener("resize", handleResize);
  if (resizeTimer) clearTimeout(resizeTimer);
  resizeObserver?.disconnect();
  for (const session of tabs.value) {
    session.ws.close();
    session.term.dispose();
  }
});
</script>

<template>
  <div class="d-flex flex-column" style="height: 100%; min-height: 360px; overflow: hidden">
    <div class="card flex-fill d-flex flex-column overflow-hidden mb-0">
      <div class="card-header d-flex flex-wrap justify-content-between align-items-center gap-2 py-2">
        <ul class="nav nav-tabs card-header-tabs">
          <li v-for="tab in tabs" :key="tab.id" class="nav-item">
            <a
              href="#"
              class="nav-link d-flex align-items-center gap-2 py-1 px-2"
              :class="{ active: tab.id === activeTabId }"
              @click.prevent="activeTabId = tab.id"
            >
              <span
                class="status-dot"
                :class="tab.connected ? 'bg-success' : 'bg-danger'"
              ></span>
              <span class="small">{{ tab.title }}</span>
              <IconX
                v-if="tabs.length > 1"
                :size="13"
                class="text-secondary"
                @click.stop.prevent="closeTab(tab.id)"
              />
            </a>
          </li>
        </ul>

        <div class="d-flex align-items-center gap-1">
          <button
            type="button"
            class="btn btn-outline-secondary btn-sm py-1 px-2"
            title="Clear"
            @click="clearActive"
          >
            <IconEraser :size="14" />
          </button>
          <button
            type="button"
            class="btn btn-outline-secondary btn-sm py-1 px-2"
            title="Copy Selection"
            @click="copySelection"
          >
            <IconCopy :size="14" />
          </button>
          <button
            type="button"
            class="btn btn-outline-secondary btn-sm py-1 px-2"
            title="Font -"
            @click="adjustFont(-1)"
          >
            <IconMinus :size="14" />
          </button>
          <button
            type="button"
            class="btn btn-outline-secondary btn-sm py-1 px-2"
            title="Font +"
            @click="adjustFont(1)"
          >
            <IconPlus :size="14" />
          </button>
          <button
            type="button"
            class="btn btn-outline-secondary btn-sm py-1 px-2"
            title="Refit"
            @click="handleResize"
          >
            <IconRefresh :size="14" />
          </button>
          <button type="button" class="btn btn-primary btn-sm py-1 px-2" @click="createTab()">
            <IconPlus :size="14" class="me-1" />
            {{ t("terminal.newTab") }}
          </button>
        </div>
      </div>

      <!-- Quick Command Snippets Bar -->
      <div class="px-2 py-1 border-bottom d-flex flex-wrap gap-1 bg-body-tertiary">
        <button
          v-for="cmd in ['whoami', 'uname -a', 'df -h', 'free -h', 'ps aux']"
          :key="cmd"
          type="button"
          class="btn btn-sm btn-ghost-secondary py-0 px-2 font-monospace"
          style="font-size: 0.72rem"
          @click="sendSnippet(cmd)"
        >
          {{ cmd }}
        </button>
      </div>

      <div
        ref="hostBoxRef"
        class="card-body p-0 overflow-hidden"
        style="background: #0f172a; flex: 1 1 0; min-height: 0"
      >
        <div
          v-for="tab in tabs"
          :key="tab.id"
          v-show="tab.id === activeTabId"
          :ref="(el) => setContainerRef(tab.id, el)"
          class="w-100 h-100 p-2"
        ></div>
      </div>
    </div>
  </div>
</template>
