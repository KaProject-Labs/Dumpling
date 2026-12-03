<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import RFB from "@novnc/novnc";
import { nextTick, onMounted, onUnmounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  IconAppWindow,
  IconCheck,
  IconDeviceDesktop,
  IconRefresh,
  IconScreenShare,
} from "@tabler/icons-vue";
import { apiFetch, buildWsUrl } from "../api/client";
import { useDesktopStore } from "../stores/desktop";
import { useToastStore } from "../stores/toast";

interface DesktopEnvResponse {
  platform: string;
  hostname: string;
  osName: string;
  osSlug: string;
  detectedEnvs: string[];
  displayTools: Array<{ name: string; installed: boolean }>;
  installedApps: Array<{ name: string; exec: string; category: string; interactive: boolean }>;
}

const { t } = useI18n();
const desktop = useDesktopStore();
const toast = useToastStore();

const info = ref<DesktopEnvResponse | null>(null);
const vncHost = ref(localStorage.getItem("dumpling_vnc_host") || "127.0.0.1");
const vncPort = ref(Number(localStorage.getItem("dumpling_vnc_port") || "5900"));
const vncPassword = ref("");
const vncStatus = ref<"disconnected" | "connecting" | "connected">("disconnected");
const vncCanvasRef = ref<HTMLElement | null>(null);
let rfb: RFB | null = null;

async function loadDesktopEnv() {
  try {
    info.value = await apiFetch<DesktopEnvResponse>("/api/system/desktop-env");
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function connectVnc() {
  disconnectVnc();
  localStorage.setItem("dumpling_vnc_host", vncHost.value);
  localStorage.setItem("dumpling_vnc_port", String(vncPort.value));
  vncStatus.value = "connecting";

  await nextTick();
  if (!vncCanvasRef.value) return;

  const wsUrl = buildWsUrl(
    `/ws/vnc?host=${encodeURIComponent(vncHost.value)}&port=${encodeURIComponent(String(vncPort.value))}`
  );
  const client = new RFB(vncCanvasRef.value, wsUrl, {
    credentials: vncPassword.value ? { password: vncPassword.value } : undefined,
  });
  client.scaleViewport = true;
  client.resizeSession = true;

  client.addEventListener("connect", () => {
    vncStatus.value = "connected";
    toast.push("noVNC connected", "success");
  });
  client.addEventListener("disconnect", () => {
    vncStatus.value = "disconnected";
    rfb = null;
  });
  client.addEventListener("credentialsrequired", () => {
    toast.push("VNC password required", "danger");
  });

  rfb = client;
}

function disconnectVnc() {
  if (rfb) {
    try {
      rfb.disconnect();
    } catch {
      // ignore
    }
    rfb = null;
  }
  vncStatus.value = "disconnected";
}

async function launchOsApp(app: { name: string; exec: string; interactive: boolean }) {
  try {
    const res = await apiFetch<{
      ok: boolean;
      mode?: string;
      vncPort?: number;
      message?: string;
      error?: string;
    }>("/api/system/desktop-env/launch", {
      method: "POST",
      body: JSON.stringify({ exec: app.exec, name: app.name }),
    });
    if (res.ok && res.mode === "novnc" && res.vncPort) {
      vncHost.value = "127.0.0.1";
      vncPort.value = res.vncPort;
      await connectVnc();
      toast.push(res.message || `${app.name} launched via noVNC`, "success");
      return;
    }
  } catch {
    // fallback to desktop window launcher
  }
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

onMounted(() => {
  void loadDesktopEnv();
  void connectVnc();
});
onUnmounted(disconnectVnc);
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-3">
      <div class="row align-items-center">
        <div class="col">
          <h2 class="page-title d-flex align-items-center gap-2">
            <IconDeviceDesktop :size="22" />
            {{ t("desktop.vpsDesktopTitle") }}
          </h2>
          <div class="text-secondary small">
            {{ t("desktop.vpsDesktopSubtitle") }}
          </div>
        </div>
        <div class="col-auto">
          <button type="button" class="btn btn-primary btn-sm" @click="loadDesktopEnv">
            <IconRefresh :size="15" class="me-1" />
            {{ t("common.refresh") }}
          </button>
        </div>
      </div>
    </div>

    <div class="alert alert-success d-flex align-items-center gap-2 mb-3">
      <IconCheck :size="18" />
      <span>{{ t("desktop.headlessReady") }}</span>
    </div>

    <!-- Built-in noVNC Client -->
    <div class="card mb-3">
      <div class="card-header d-flex justify-content-between align-items-center">
        <h3 class="card-title d-flex align-items-center gap-2 mb-0">
          <IconScreenShare :size="18" />
          Built-in noVNC Client
          <span
            class="badge ms-1"
            :class="
              vncStatus === 'connected'
                ? 'bg-success-lt'
                : vncStatus === 'connecting'
                  ? 'bg-warning-lt'
                  : 'bg-secondary-lt'
            "
          >
            {{ vncStatus }}
          </span>
        </h3>
        <div v-if="vncStatus === 'connected'" class="d-flex gap-2">
          <button type="button" class="btn btn-sm btn-outline-secondary" @click="rfb?.sendCtrlAltDel()">
            Ctrl+Alt+Del
          </button>
          <button type="button" class="btn btn-sm btn-outline-danger" @click="disconnectVnc">
            {{ t("desktop.disconnect") }}
          </button>
        </div>
      </div>
      <div class="card-body">
        <div class="row g-2 align-items-end mb-3">
          <div class="col-md-4">
            <label class="form-label small">VNC Host</label>
            <input v-model="vncHost" type="text" class="form-control form-control-sm font-monospace" />
          </div>
          <div class="col-md-2">
            <label class="form-label small">VNC Port</label>
            <input v-model.number="vncPort" type="number" class="form-control form-control-sm font-monospace" />
          </div>
          <div class="col-md-4">
            <label class="form-label small">VNC Password (optional)</label>
            <input v-model="vncPassword" type="password" class="form-control form-control-sm" />
          </div>
          <div class="col-md-2">
            <button type="button" class="btn btn-primary btn-sm w-100" @click="connectVnc">
              {{ t("desktop.connectScreen") }}
            </button>
          </div>
        </div>

        <div
          v-show="vncStatus !== 'disconnected'"
          ref="vncCanvasRef"
          class="w-100 border rounded overflow-hidden"
          style="height: 460px; background: #000"
        ></div>
      </div>
    </div>

    <div v-if="info" class="row row-cards mb-3">
      <div class="col-md-6">
        <div class="card h-100">
          <div class="card-header">
            <h3 class="card-title">{{ t("desktop.desktopEnv") }} ({{ info.hostname }})</h3>
          </div>
          <div class="card-body">
            <div v-if="info.detectedEnvs.length > 0" class="d-flex flex-wrap gap-2">
              <span v-for="de in info.detectedEnvs" :key="de" class="badge bg-success-lt p-2">
                {{ de }}
              </span>
            </div>
            <div v-else class="text-secondary small">
              {{ t("desktop.noGuiDetected") }}
            </div>
          </div>
        </div>
      </div>

      <div class="col-md-6">
        <div class="card h-100">
          <div class="card-header">
            <h3 class="card-title">{{ t("desktop.displayTools") }}</h3>
          </div>
          <div class="card-body d-flex flex-wrap gap-2">
            <span
              v-for="tool in info.displayTools"
              :key="tool.name"
              class="badge p-2"
              :class="tool.installed ? 'bg-primary-lt' : 'bg-secondary-lt'"
            >
              {{ tool.name }}: {{ tool.installed ? "installed" : "missing" }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Detected VPS Applications -->
    <div v-if="info" class="card">
      <div class="card-header">
        <h3 class="card-title">
          {{ t("desktop.installedApps") }} ({{ info.installedApps.length }})
        </h3>
      </div>
      <div class="card-body">
        <div v-if="info.installedApps.length > 0" class="row g-2">
          <div
            v-for="app in info.installedApps"
            :key="app.name + app.exec"
            class="col-sm-6 col-md-4 col-lg-3"
          >
            <button
              type="button"
              class="btn btn-outline-secondary w-100 text-start p-2 d-flex align-items-center gap-2"
              @click="launchOsApp(app)"
            >
              <span class="avatar avatar-sm bg-primary-lt flex-shrink-0">
                <IconAppWindow :size="16" />
              </span>
              <div class="min-w-0">
                <div class="fw-semibold small text-truncate">{{ app.name }}</div>
                <div class="text-secondary text-truncate" style="font-size: 0.7rem">
                  {{ app.category }} · {{ app.exec }}
                </div>
              </div>
            </button>
          </div>
        </div>
        <div v-else class="text-secondary small">
          {{ t("desktop.noGuiDetected") }}
        </div>
      </div>
    </div>
  </div>
</template>
