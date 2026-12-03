<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { IconGlobe, IconLock, IconPlayerPlay, IconWifi } from "@tabler/icons-vue";
import { apiFetch } from "../api/client";
import { useToastStore } from "../stores/toast";

const { t } = useI18n();
const toast = useToastStore();

const publicInfo = ref<Record<string, string>>({});
const pingHost = ref("1.1.1.1");
const pingOutput = ref("");
const dnsDomain = ref("google.com");
const dnsOutput = ref("");
const httpUrl = ref("https://cloudflare.com");
const httpResult = ref<{ ok: boolean; status: number; latencyMs: number; error?: string } | null>(null);
const sslDomain = ref("google.com");
const sslResult = ref<{
  ok: boolean;
  subject?: string;
  issuer?: string;
  validFrom?: string;
  validTo?: string;
  daysRemaining?: number | null;
  error?: string;
} | null>(null);

async function loadPublicIp() {
  try {
    const res = await apiFetch<{ ok: boolean; info: Record<string, string> }>(
      "/api/ops/network/public-ip"
    );
    if (res.ok) publicInfo.value = res.info;
  } catch {
    // ignore offline
  }
}

async function runPing() {
  pingOutput.value = "Pinging...";
  try {
    const res = await apiFetch<{ output: string }>("/api/ops/network/ping", {
      method: "POST",
      body: JSON.stringify({ host: pingHost.value }),
    });
    pingOutput.value = res.output;
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function runDns() {
  dnsOutput.value = "Looking up...";
  try {
    const res = await apiFetch<{ output: string }>("/api/ops/network/dns", {
      method: "POST",
      body: JSON.stringify({ domain: dnsDomain.value }),
    });
    dnsOutput.value = res.output;
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function runHttp() {
  try {
    httpResult.value = await apiFetch("/api/ops/network/http", {
      method: "POST",
      body: JSON.stringify({ url: httpUrl.value }),
    });
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function runSsl() {
  try {
    sslResult.value = await apiFetch("/api/ops/ssl-check", {
      method: "POST",
      body: JSON.stringify({ domain: sslDomain.value, port: 443 }),
    });
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

onMounted(loadPublicIp);
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-3">
      <h2 class="page-title d-flex align-items-center gap-2">
        <IconWifi :size="22" />
        {{ t("networkTools.title") }}
      </h2>
    </div>

    <!-- Public IP Banner -->
    <div v-if="publicInfo.ip" class="card mb-3">
      <div class="card-body d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div class="d-flex align-items-center gap-3">
          <div class="avatar bg-azure-lt"><IconGlobe :size="22" /></div>
          <div>
            <div class="text-secondary small">Public IPv4 / Location</div>
            <div class="fw-bold font-monospace">
              {{ publicInfo.ip }} · {{ publicInfo.city }}, {{ publicInfo.country }}
            </div>
          </div>
        </div>
        <div class="text-secondary small">{{ publicInfo.org }}</div>
      </div>
    </div>

    <div class="row row-cards">
      <!-- Ping -->
      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">
            <h3 class="card-title">{{ t("networkTools.ping") }}</h3>
          </div>
          <div class="card-body">
            <div class="input-group mb-3">
              <input v-model="pingHost" type="text" class="form-control font-monospace" />
              <button type="button" class="btn btn-primary" @click="runPing">
                <IconPlayerPlay :size="15" class="me-1" />
                {{ t("common.run") }}
              </button>
            </div>
            <pre v-if="pingOutput" class="dp-terminal-output mb-0">{{ pingOutput }}</pre>
          </div>
        </div>
      </div>

      <!-- DNS Lookup -->
      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">
            <h3 class="card-title">{{ t("networkTools.dns") }}</h3>
          </div>
          <div class="card-body">
            <div class="input-group mb-3">
              <input v-model="dnsDomain" type="text" class="form-control font-monospace" />
              <button type="button" class="btn btn-primary" @click="runDns">
                <IconPlayerPlay :size="15" class="me-1" />
                {{ t("common.run") }}
              </button>
            </div>
            <pre v-if="dnsOutput" class="dp-terminal-output mb-0">{{ dnsOutput }}</pre>
          </div>
        </div>
      </div>

      <!-- HTTP Latency -->
      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">
            <h3 class="card-title">{{ t("networkTools.httpCheck") }}</h3>
          </div>
          <div class="card-body">
            <div class="input-group mb-3">
              <input v-model="httpUrl" type="url" class="form-control font-monospace" />
              <button type="button" class="btn btn-primary" @click="runHttp">
                {{ t("common.run") }}
              </button>
            </div>
            <div v-if="httpResult" class="d-flex align-items-center gap-3">
              <span class="badge" :class="httpResult.ok ? 'bg-success-lt' : 'bg-danger-lt'">
                HTTP {{ httpResult.status }}
              </span>
              <span class="fw-bold">{{ httpResult.latencyMs }} ms</span>
              <span v-if="httpResult.error" class="text-danger small">{{ httpResult.error }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- SSL Checker -->
      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">
            <h3 class="card-title d-flex align-items-center gap-2">
              <IconLock :size="18" />
              {{ t("networkTools.sslCheck") }}
            </h3>
          </div>
          <div class="card-body">
            <div class="input-group mb-3">
              <input v-model="sslDomain" type="text" class="form-control font-monospace" />
              <button type="button" class="btn btn-primary" @click="runSsl">
                {{ t("common.run") }}
              </button>
            </div>
            <div v-if="sslResult">
              <div v-if="sslResult.ok" class="small">
                <div><strong>Subject:</strong> {{ sslResult.subject }}</div>
                <div><strong>Issuer:</strong> {{ sslResult.issuer }}</div>
                <div><strong>Valid To:</strong> {{ sslResult.validTo }}</div>
                <div class="mt-1">
                  <span
                    class="badge"
                    :class="(sslResult.daysRemaining ?? 0) > 14 ? 'bg-success-lt' : 'bg-danger-lt'"
                  >
                    {{ sslResult.daysRemaining }} days remaining
                  </span>
                </div>
              </div>
              <div v-else class="text-danger small">{{ sslResult.error }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
