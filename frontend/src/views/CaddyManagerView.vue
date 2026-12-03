<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { apiFetch } from "../api/client";
import SimpleIcon from "../components/SimpleIcon.vue";

interface CaddySite {
  domain: string;
  upstream: string;
  tlsEmail?: string;
}

const { t } = useI18n();
const sites = ref<CaddySite[]>([]);
const raw = ref("");
const domain = ref("");
const upstream = ref("localhost:3000");
const tlsEmail = ref("");
const statusMsg = ref("");

async function loadCaddy() {
  const res = await apiFetch<{ sites: CaddySite[]; raw: string }>("/api/caddy/sites");
  sites.value = res.sites;
  raw.value = res.raw;
}

async function addSite() {
  const res = await apiFetch<{ reload: { message: string } }>("/api/caddy/sites", {
    method: "POST",
    body: JSON.stringify({
      domain: domain.value,
      upstream: upstream.value,
      tlsEmail: tlsEmail.value || undefined,
    }),
  });
  statusMsg.value = res.reload.message;
  domain.value = "";
  await loadCaddy();
}

async function removeSite(dom: string) {
  const res = await apiFetch<{ reload: { message: string } }>(
    `/api/caddy/sites/${encodeURIComponent(dom)}`,
    { method: "DELETE" }
  );
  statusMsg.value = res.reload.message;
  await loadCaddy();
}

async function saveRaw() {
  const res = await apiFetch<{ reload: { message: string } }>("/api/caddy/raw", {
    method: "POST",
    body: JSON.stringify({ raw: raw.value }),
  });
  statusMsg.value = res.reload.message;
  await loadCaddy();
}

onMounted(loadCaddy);
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-3">
      <div class="d-flex align-items-center gap-2">
        <SimpleIcon name="caddy" :size="24" />
        <h2 class="page-title mb-0">{{ t("caddy.title") }}</h2>
      </div>
    </div>

    <div v-if="statusMsg" class="alert alert-info mb-3">{{ statusMsg }}</div>

    <div class="row row-cards">
      <div class="col-lg-5">
        <form class="card" @submit.prevent="addSite">
          <div class="card-header">
            <h3 class="card-title">{{ t("caddy.addSite") }}</h3>
          </div>
          <div class="card-body">
            <div class="mb-3">
              <label class="form-label">{{ t("caddy.domain") }}</label>
              <input v-model="domain" type="text" class="form-control" required />
            </div>
            <div class="mb-3">
              <label class="form-label">{{ t("caddy.upstream") }}</label>
              <input v-model="upstream" type="text" class="form-control" required />
            </div>
            <div class="mb-3">
              <label class="form-label">{{ t("caddy.tlsEmail") }}</label>
              <input v-model="tlsEmail" type="email" class="form-control" />
            </div>
            <button type="submit" class="btn btn-primary w-100">{{ t("caddy.saveReload") }}</button>
          </div>
        </form>
      </div>

      <div class="col-lg-7">
        <div class="card mb-3">
          <div class="table-responsive">
            <table class="table table-vcenter card-table">
              <thead>
                <tr>
                  <th>Domain</th>
                  <th>Upstream</th>
                  <th class="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="s in sites" :key="s.domain">
                  <td class="fw-bold">{{ s.domain }}</td>
                  <td class="font-monospace small">{{ s.upstream }}</td>
                  <td class="text-end">
                    <button class="btn btn-sm btn-outline-danger" @click="removeSite(s.domain)">
                      {{ t("bowls.deleteBtn") }}
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header d-flex justify-content-between align-items-center">
            <h3 class="card-title">{{ t("caddy.rawEditor") }}</h3>
            <button class="btn btn-sm btn-primary" @click="saveRaw">{{ t("caddy.saveReload") }}</button>
          </div>
          <div class="card-body p-0">
            <textarea
              v-model="raw"
              class="form-control border-0 rounded-0 font-monospace small"
              rows="8"
              style="background: #0f172a; color: #e2e8f0"
            ></textarea>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
