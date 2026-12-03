<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import RFB from "@novnc/novnc";
import { nextTick, onMounted, onUnmounted, ref } from "vue";
import { IconAppWindow, IconRefresh } from "@tabler/icons-vue";
import { apiFetch, buildWsUrl } from "../api/client";

const props = defineProps<{
  serverAppExec?: string;
  appTitle?: string;
}>();

const loading = ref(true);
const streamUrl = ref("");
const vncActive = ref(false);
const vncConnected = ref(false);
const statusMsg = ref("");
const installHint = ref("");
const customUrl = ref("");
const vncHost = ref(localStorage.getItem("dumpling_vnc_host") || "127.0.0.1");
const vncPort = ref(Number(localStorage.getItem("dumpling_vnc_port") || "5900"));
const vncCanvasRef = ref<HTMLElement | null>(null);
let rfb: RFB | null = null;

function disconnectVnc() {
  if (rfb) {
    try {
      rfb.disconnect();
    } catch {
      // ignore
    }
    rfb = null;
  }
  vncConnected.value = false;
}

async function attachBuiltInNoVnc(host: string, port: number, attempt = 0) {
  disconnectVnc();
  vncActive.value = true;
  await nextTick();
  if (!vncCanvasRef.value) return;

  const wsUrl = buildWsUrl(
    `/ws/vnc?host=${encodeURIComponent(host)}&port=${encodeURIComponent(String(port))}`
  );
  let opened = false;
  const client = new RFB(vncCanvasRef.value, wsUrl);
  client.scaleViewport = true;
  client.resizeSession = true;
  client.addEventListener("connect", () => {
    opened = true;
    vncConnected.value = true;
  });
  client.addEventListener("disconnect", () => {
    vncConnected.value = false;
    rfb = null;
    if (!opened && attempt < 4) {
      setTimeout(() => {
        void attachBuiltInNoVnc(host, port, attempt + 1);
      }, 250);
    }
  });
  rfb = client;
}

async function launchOnServer() {
  if (!props.serverAppExec) return;
  loading.value = true;
  vncActive.value = false;
  try {
    const res = await apiFetch<{
      ok: boolean;
      mode?: string;
      streamPort?: number;
      vncPort?: number;
      message?: string;
      needsDisplayBridge?: boolean;
      installHint?: string;
      error?: string;
    }>("/api/system/desktop-env/launch", {
      method: "POST",
      body: JSON.stringify({
        exec: props.serverAppExec,
        name: props.appTitle || props.serverAppExec,
      }),
    });

    if (res.ok && res.mode === "novnc" && res.vncPort) {
      statusMsg.value = res.message || "Connected via built-in noVNC";
      loading.value = false;
      await attachBuiltInNoVnc("127.0.0.1", res.vncPort);
      return;
    }

    if (res.ok && res.streamPort) {
      const host = window.location.hostname;
      streamUrl.value = `http://${host}:${res.streamPort}/`;
      statusMsg.value = res.message || "Running on server";
    } else {
      installHint.value = res.installHint || "";
      statusMsg.value = res.error || "Display bridge required to stream native GUI";
    }
  } catch (err) {
    statusMsg.value = err instanceof Error ? err.message : "Failed to launch app";
  } finally {
    loading.value = false;
  }
}

function connectCustomStream() {
  if (customUrl.value.trim()) {
    streamUrl.value = customUrl.value.trim();
  }
}

onMounted(launchOnServer);
onUnmounted(disconnectVnc);
</script>

<template>
  <div class="d-flex flex-column h-100">
    <div v-if="loading" class="p-5 text-center text-secondary">
      <div class="spinner-border text-primary mb-2"></div>
      <div>Starting {{ appTitle || serverAppExec }} on server...</div>
    </div>

    <div v-else-if="vncActive" class="d-flex flex-column flex-fill">
      <div class="d-flex align-items-center justify-content-between mb-2">
        <span class="badge" :class="vncConnected ? 'bg-success-lt' : 'bg-warning-lt'">
          {{ vncConnected ? statusMsg : "Connecting built-in noVNC..." }}
        </span>
        <button type="button" class="btn btn-sm btn-outline-secondary" @click="launchOnServer">
          <IconRefresh :size="14" class="me-1" />
          Reload
        </button>
      </div>
      <div
        ref="vncCanvasRef"
        class="w-100 flex-fill border rounded overflow-hidden"
        style="min-height: 440px; background: #000"
      ></div>
    </div>

    <div v-else-if="streamUrl" class="d-flex flex-column flex-fill">
      <div class="d-flex align-items-center justify-content-between mb-2">
        <span class="badge bg-success-lt">{{ statusMsg }}</span>
        <button type="button" class="btn btn-sm btn-outline-secondary" @click="launchOnServer">
          <IconRefresh :size="14" class="me-1" />
          Reload
        </button>
      </div>
      <iframe
        :src="streamUrl"
        class="w-100 flex-fill border rounded"
        style="min-height: 440px; background: #0b1120"
      ></iframe>
    </div>

    <div v-else class="card">
      <div class="card-body">
        <div class="d-flex align-items-center gap-3 mb-3">
          <span class="avatar avatar-md bg-primary-lt">
            <IconAppWindow :size="24" />
          </span>
          <div>
            <h3 class="mb-0">{{ appTitle || serverAppExec }}</h3>
            <div class="text-secondary small font-monospace">Executable: {{ serverAppExec }}</div>
          </div>
        </div>

        <div class="alert alert-info mb-3">
          {{ statusMsg }}
        </div>

        <div v-if="installHint" class="mb-3">
          <label class="form-label small fw-bold">Enable Built-in noVNC App Streaming on Linux VPS:</label>
          <pre class="dp-terminal-output mb-0">sudo apt update && sudo apt install -y xvfb x11vnc</pre>
        </div>

        <div class="row g-2 align-items-end mb-2">
          <div class="col-md-5">
            <input v-model="vncHost" type="text" class="form-control form-control-sm font-monospace" placeholder="127.0.0.1" />
          </div>
          <div class="col-md-3">
            <input v-model.number="vncPort" type="number" class="form-control form-control-sm font-monospace" placeholder="5900" />
          </div>
          <div class="col-md-4">
            <button type="button" class="btn btn-primary btn-sm w-100" @click="attachBuiltInNoVnc(vncHost, vncPort)">
              Connect Built-in noVNC
            </button>
          </div>
        </div>

        <div class="input-group input-group-sm">
          <input
            v-model="customUrl"
            type="url"
            class="form-control font-monospace"
            placeholder="Or enter Xpra HTML5 URL (e.g. http://localhost:14500/)"
          />
          <button type="button" class="btn btn-outline-secondary" @click="connectCustomStream">
            Attach URL
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
