<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { IconPlus, IconRefresh, IconShield, IconTrash } from "@tabler/icons-vue";
import { apiFetch } from "../api/client";
import { useToastStore } from "../stores/toast";

interface ListeningPort {
  protocol: string;
  localAddress: string;
  port: string;
  process: string;
  state: string;
}

interface UfwRule {
  num: number;
  rule: string;
}

const { t } = useI18n();
const toast = useToastStore();

const activeTab = ref<"ports" | "ufw">("ports");
const search = ref("");
const ports = ref<ListeningPort[]>([]);

const ufwAvailable = ref(false);
const ufwStatus = ref("unknown");
const ufwRules = ref<UfwRule[]>([]);
const ruleAction = ref<"allow" | "deny">("allow");
const rulePort = ref("");
const ruleProto = ref<"tcp" | "udp" | "any">("tcp");

const filteredPorts = computed(() => {
  const q = search.value.trim().toLowerCase();
  if (!q) return ports.value;
  return ports.value.filter(
    (p) =>
      p.port.toLowerCase().includes(q) ||
      p.process.toLowerCase().includes(q) ||
      p.localAddress.toLowerCase().includes(q)
  );
});

async function loadAll() {
  try {
    const [pRes, uRes] = await Promise.all([
      apiFetch<{ ports: ListeningPort[] }>("/api/system/ports"),
      apiFetch<{ available: boolean; status: string; rules: UfwRule[] }>("/api/ops/firewall"),
    ]);
    ports.value = pRes.ports;
    ufwAvailable.value = uRes.available;
    ufwStatus.value = uRes.status;
    ufwRules.value = uRes.rules;
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function addUfwRule() {
  try {
    const res = await apiFetch<{ ok: boolean; output: string }>("/api/ops/firewall/rule", {
      method: "POST",
      body: JSON.stringify({
        action: ruleAction.value,
        port: rulePort.value,
        proto: ruleProto.value,
      }),
    });
    if (!res.ok) {
      toast.push(res.output || "Failed to add UFW rule", "danger");
    } else {
      rulePort.value = "";
      toast.push(t("common.success"), "success");
    }
    await loadAll();
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function deleteUfwRule(num: number) {
  if (!confirm(`Delete UFW rule #${num}?`)) return;
  try {
    await apiFetch(`/api/ops/firewall/rule/${num}`, { method: "DELETE" });
    toast.push(t("common.success"), "success");
    await loadAll();
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

onMounted(loadAll);
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-3">
      <div class="row align-items-center g-2">
        <div class="col">
          <h2 class="page-title">{{ t("ports.title") }}</h2>
        </div>
        <div class="col-auto d-flex gap-2">
          <input
            v-if="activeTab === 'ports'"
            v-model="search"
            type="search"
            class="form-control form-control-sm"
            :placeholder="t('common.search')"
          />
          <button type="button" class="btn btn-primary btn-sm" @click="loadAll">
            <IconRefresh :size="15" class="me-1" />
            {{ t("ports.refresh") }}
          </button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <ul class="nav nav-tabs card-header-tabs">
          <li class="nav-item">
            <a
              href="#"
              class="nav-link"
              :class="{ active: activeTab === 'ports' }"
              @click.prevent="activeTab = 'ports'"
            >
              Listening Ports ({{ ports.length }})
            </a>
          </li>
          <li class="nav-item">
            <a
              href="#"
              class="nav-link d-flex align-items-center gap-1"
              :class="{ active: activeTab === 'ufw' }"
              @click.prevent="activeTab = 'ufw'"
            >
              <IconShield :size="16" />
              {{ t("firewall.ufwTitle") }}
              <span
                class="badge ms-1"
                :class="ufwStatus === 'active' ? 'bg-success-lt' : 'bg-secondary-lt'"
              >
                {{ ufwStatus }}
              </span>
            </a>
          </li>
        </ul>
      </div>

      <div v-if="activeTab === 'ports'" class="table-responsive">
        <table class="table table-vcenter card-table">
          <thead>
            <tr>
              <th>{{ t("ports.protocol") }}</th>
              <th>{{ t("ports.address") }}</th>
              <th>{{ t("ports.port") }}</th>
              <th>{{ t("ports.process") }}</th>
              <th>{{ t("ports.state") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(p, idx) in filteredPorts" :key="idx">
              <td class="text-uppercase fw-bold">{{ p.protocol }}</td>
              <td class="font-monospace small">{{ p.localAddress }}</td>
              <td><span class="badge bg-azure-lt">{{ p.port }}</span></td>
              <td class="font-monospace small">{{ p.process }}</td>
              <td><span class="badge bg-success-lt">{{ p.state }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-else>
        <div v-if="!ufwAvailable" class="p-4 text-secondary">
          UFW firewall is not available on this host (requires Linux + UFW).
        </div>
        <template v-else>
          <div class="card-body border-bottom">
            <div class="row g-2 align-items-end">
              <div class="col-md-3">
                <label class="form-label">Action</label>
                <select v-model="ruleAction" class="form-select">
                  <option value="allow">{{ t("firewall.allowPort") }}</option>
                  <option value="deny">{{ t("firewall.denyPort") }}</option>
                </select>
              </div>
              <div class="col-md-4">
                <label class="form-label">{{ t("ports.port") }}</label>
                <input v-model="rulePort" type="text" class="form-control" placeholder="80 or 8000:8010" />
              </div>
              <div class="col-md-3">
                <label class="form-label">{{ t("ports.protocol") }}</label>
                <select v-model="ruleProto" class="form-select">
                  <option value="tcp">TCP</option>
                  <option value="udp">UDP</option>
                  <option value="any">Any</option>
                </select>
              </div>
              <div class="col-md-2">
                <button
                  type="button"
                  class="btn btn-primary w-100"
                  :disabled="!rulePort.trim()"
                  @click="addUfwRule"
                >
                  <IconPlus :size="15" class="me-1" />
                  Add
                </button>
              </div>
            </div>
          </div>

          <div class="table-responsive">
            <table class="table table-vcenter card-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Rule</th>
                  <th class="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in ufwRules" :key="r.num">
                  <td><span class="badge bg-secondary-lt">{{ r.num }}</span></td>
                  <td class="font-monospace small">{{ r.rule }}</td>
                  <td class="text-end">
                    <button
                      type="button"
                      class="btn btn-sm btn-outline-danger"
                      @click="deleteUfwRule(r.num)"
                    >
                      <IconTrash :size="15" />
                    </button>
                  </td>
                </tr>
                <tr v-if="ufwRules.length === 0">
                  <td colspan="3" class="text-center text-secondary py-4">No UFW rules found.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>
