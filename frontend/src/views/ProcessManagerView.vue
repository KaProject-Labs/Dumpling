<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { IconActivity, IconRefresh, IconSkull } from "@tabler/icons-vue";
import { apiFetch } from "../api/client";
import SimpleIcon from "../components/SimpleIcon.vue";
import { useToastStore } from "../stores/toast";

interface Pm2Process {
  id: number;
  name: string;
  status: string;
  cpu: number;
  memoryBytes: number;
  restarts: number;
  interpreter: string;
}

interface SystemdService {
  unit: string;
  active: string;
  sub: string;
  description: string;
}

interface TopProcess {
  pid: number;
  user: string;
  cpu: string;
  mem: string;
  command: string;
}

const { t } = useI18n();
const toast = useToastStore();

const activeTab = ref<"pm2" | "systemd" | "top">("pm2");
const search = ref("");
const pm2Available = ref(true);
const pm2List = ref<Pm2Process[]>([]);
const systemdAvailable = ref(true);
const systemdList = ref<SystemdService[]>([]);
const topList = ref<TopProcess[]>([]);
const logModalText = ref("");
const logModalTitle = ref("");

const filteredTop = computed(() => {
  const q = search.value.trim().toLowerCase();
  if (!q) return topList.value;
  return topList.value.filter(
    (p) => p.command.toLowerCase().includes(q) || String(p.pid).includes(q)
  );
});

async function loadData() {
  try {
    const [pm2, sys, top] = await Promise.all([
      apiFetch<{ available: boolean; processes: Pm2Process[] }>("/api/pm2/list"),
      apiFetch<{ available: boolean; services: SystemdService[] }>("/api/pm2/systemd"),
      apiFetch<{ processes: TopProcess[] }>("/api/ops/top"),
    ]);
    pm2Available.value = pm2.available;
    pm2List.value = pm2.processes;
    systemdAvailable.value = sys.available;
    systemdList.value = sys.services;
    topList.value = top.processes;
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function pm2Action(name: string, action: "start" | "restart" | "stop") {
  await apiFetch(`/api/pm2/${encodeURIComponent(name)}/${action}`, { method: "POST" });
  toast.push(`PM2 ${name}: ${action}`, "success");
  await loadData();
}

async function viewPm2Logs(name: string) {
  const res = await apiFetch<{ logs: string }>(`/api/pm2/logs/${encodeURIComponent(name)}`);
  logModalTitle.value = `PM2 Logs: ${name}`;
  logModalText.value = res.logs || "(empty)";
}

async function systemdAction(unit: string, action: "start" | "restart" | "stop") {
  await apiFetch(`/api/pm2/systemd/${encodeURIComponent(unit)}/${action}`, { method: "POST" });
  toast.push(`Systemd ${unit}: ${action}`, "success");
  await loadData();
}

async function killProcess(pid: number, signal: "SIGTERM" | "SIGKILL") {
  if (!confirm(`Send ${signal} to PID ${pid}?`)) return;
  try {
    await apiFetch("/api/ops/top/kill", {
      method: "POST",
      body: JSON.stringify({ pid, signal }),
    });
    toast.push(`Sent ${signal} to PID ${pid}`, "success");
    await loadData();
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

onMounted(loadData);
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-3">
      <div class="row align-items-center g-2">
        <div class="col">
          <h2 class="page-title">{{ t("processes.title") }}</h2>
        </div>
        <div class="col-auto d-flex gap-2">
          <input
            v-if="activeTab === 'top'"
            v-model="search"
            type="search"
            class="form-control form-control-sm"
            :placeholder="t('common.search')"
          />
          <button type="button" class="btn btn-primary btn-sm" @click="loadData">
            <IconRefresh :size="15" class="me-1" />
            {{ t("common.refresh") }}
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
              class="nav-link d-flex align-items-center gap-2"
              :class="{ active: activeTab === 'pm2' }"
              @click.prevent="activeTab = 'pm2'"
            >
              <SimpleIcon name="pm2" :size="16" />
              {{ t("processes.pm2Tab") }}
            </a>
          </li>
          <li class="nav-item">
            <a
              href="#"
              class="nav-link d-flex align-items-center gap-2"
              :class="{ active: activeTab === 'systemd' }"
              @click.prevent="activeTab = 'systemd'"
            >
              <SimpleIcon name="linux" :size="16" />
              {{ t("processes.systemdTab") }}
            </a>
          </li>
          <li class="nav-item">
            <a
              href="#"
              class="nav-link d-flex align-items-center gap-2"
              :class="{ active: activeTab === 'top' }"
              @click.prevent="activeTab = 'top'"
            >
              <IconActivity :size="16" />
              {{ t("top.tab") }}
            </a>
          </li>
        </ul>
      </div>

      <div class="table-responsive" v-if="activeTab === 'pm2'">
        <div v-if="!pm2Available" class="p-4 text-secondary">{{ t("processes.unavailable") }}</div>
        <table v-else class="table table-vcenter card-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Name</th>
              <th>Status</th>
              <th>CPU</th>
              <th>RAM</th>
              <th>Restarts</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="proc in pm2List" :key="proc.id">
              <td>{{ proc.id }}</td>
              <td class="fw-bold d-flex align-items-center gap-2">
                <SimpleIcon :name="proc.interpreter.includes('bun') ? 'bun' : 'nodejs'" :size="16" />
                {{ proc.name }}
              </td>
              <td>
                <span class="badge" :class="proc.status === 'online' ? 'bg-success-lt' : 'bg-danger-lt'">
                  {{ proc.status }}
                </span>
              </td>
              <td>{{ proc.cpu }}%</td>
              <td>{{ (proc.memoryBytes / 1024 / 1024).toFixed(1) }} MB</td>
              <td>{{ proc.restarts }}</td>
              <td class="text-end">
                <div class="btn-group btn-group-sm">
                  <button class="btn btn-outline-success" @click="pm2Action(proc.name, 'start')">{{ t("processes.start") }}</button>
                  <button class="btn btn-outline-primary" @click="pm2Action(proc.name, 'restart')">{{ t("processes.restart") }}</button>
                  <button class="btn btn-outline-danger" @click="pm2Action(proc.name, 'stop')">{{ t("processes.stop") }}</button>
                  <button class="btn btn-outline-secondary" @click="viewPm2Logs(proc.name)">{{ t("processes.logs") }}</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="table-responsive" v-if="activeTab === 'systemd'">
        <div v-if="!systemdAvailable" class="p-4 text-secondary">{{ t("processes.unavailable") }}</div>
        <table v-else class="table table-vcenter card-table">
          <thead>
            <tr>
              <th>Unit</th>
              <th>State</th>
              <th>Description</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="svc in systemdList" :key="svc.unit">
              <td class="fw-bold">{{ svc.unit }}</td>
              <td>
                <span class="badge" :class="svc.active === 'active' ? 'bg-success-lt' : 'bg-secondary-lt'">
                  {{ svc.active }} ({{ svc.sub }})
                </span>
              </td>
              <td class="text-secondary small">{{ svc.description }}</td>
              <td class="text-end">
                <div class="btn-group btn-group-sm">
                  <button class="btn btn-outline-success" @click="systemdAction(svc.unit, 'start')">{{ t("processes.start") }}</button>
                  <button class="btn btn-outline-primary" @click="systemdAction(svc.unit, 'restart')">{{ t("processes.restart") }}</button>
                  <button class="btn btn-outline-danger" @click="systemdAction(svc.unit, 'stop')">{{ t("processes.stop") }}</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="table-responsive" v-if="activeTab === 'top'">
        <table class="table table-vcenter card-table">
          <thead>
            <tr>
              <th>PID</th>
              <th>User</th>
              <th>CPU</th>
              <th>RAM</th>
              <th>Command</th>
              <th class="text-end">Signal</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in filteredTop" :key="p.pid">
              <td class="font-monospace">{{ p.pid }}</td>
              <td class="small">{{ p.user }}</td>
              <td><span class="badge bg-primary-lt">{{ p.cpu }}</span></td>
              <td class="small">{{ p.mem }}</td>
              <td class="font-monospace small text-truncate" style="max-width: 320px">{{ p.command }}</td>
              <td class="text-end">
                <div class="btn-group btn-group-sm">
                  <button
                    type="button"
                    class="btn btn-outline-warning"
                    @click="killProcess(p.pid, 'SIGTERM')"
                  >
                    TERM
                  </button>
                  <button
                    type="button"
                    class="btn btn-outline-danger"
                    @click="killProcess(p.pid, 'SIGKILL')"
                  >
                    <IconSkull :size="14" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- PM2 Logs Modal -->
    <div v-if="logModalText" class="modal modal-blur fade show d-block" style="background: rgba(0, 0, 0, 0.5)">
      <div class="modal-dialog modal-lg">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title">{{ logModalTitle }}</h5>
            <button type="button" class="btn-close" @click="logModalText = ''"></button>
          </div>
          <div class="modal-body p-0">
            <pre class="dp-terminal-output mb-0" style="max-height: 60vh; border-radius: 0">{{ logModalText }}</pre>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
