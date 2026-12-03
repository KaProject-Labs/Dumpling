<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 KaProject Labs
 * License: GNU GPL-3.0-or-later
 */
import { computed, onMounted, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  IconActivity,
  IconCopy,
  IconEdit,
  IconExternalLink,
  IconPlus,
  IconRefresh,
  IconServer,
  IconTrash,
} from "@tabler/icons-vue";
import { apiFetch } from "../api/client";
import { useToastStore } from "../stores/toast";

interface VpsNode {
  id: number;
  name: string;
  host: string;
  port: number;
  protocol: "http" | "https";
  ssh_user: string;
  ssh_port: number;
  region: string;
  provider: string;
  notes: string;
  last_status: "online" | "offline" | "unknown";
  last_latency_ms: number | null;
  last_checked_at: string | null;
}

interface LocalNodeInfo {
  hostname: string;
  platform: string;
  arch: string;
  uptimeSec: number;
  port: number;
}

const { t } = useI18n();
const toast = useToastStore();

const localNode = ref<LocalNodeInfo | null>(null);
const nodes = ref<VpsNode[]>([]);
const loading = ref(false);
const checkingAll = ref(false);
const checkingId = ref<number | null>(null);

const showModal = ref(false);
const editingId = ref<number | null>(null);
const form = reactive({
  name: "",
  host: "",
  port: 8443,
  protocol: "https" as "http" | "https",
  sshUser: "root",
  sshPort: 22,
  region: "",
  provider: "",
  notes: "",
});

const onlineCount = computed(() => nodes.value.filter((n) => n.last_status === "online").length);
const offlineCount = computed(() => nodes.value.filter((n) => n.last_status === "offline").length);

async function loadNodes() {
  loading.value = true;
  try {
    const res = await apiFetch<{ local: LocalNodeInfo; nodes: VpsNode[] }>("/api/vps");
    localNode.value = res.local;
    nodes.value = res.nodes;
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  editingId.value = null;
  form.name = "";
  form.host = "";
  form.port = 8443;
  form.protocol = "https";
  form.sshUser = "root";
  form.sshPort = 22;
  form.region = "";
  form.provider = "";
  form.notes = "";
  showModal.value = true;
}

function openEdit(node: VpsNode) {
  editingId.value = node.id;
  form.name = node.name;
  form.host = node.host;
  form.port = node.port;
  form.protocol = node.protocol;
  form.sshUser = node.ssh_user;
  form.sshPort = node.ssh_port;
  form.region = node.region;
  form.provider = node.provider;
  form.notes = node.notes;
  showModal.value = true;
}

async function saveNode() {
  try {
    if (editingId.value) {
      await apiFetch(`/api/vps/${editingId.value}`, {
        method: "PUT",
        body: JSON.stringify(form),
      });
    } else {
      await apiFetch("/api/vps", {
        method: "POST",
        body: JSON.stringify(form),
      });
    }
    showModal.value = false;
    toast.push(t("common.success"), "success");
    await loadNodes();
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function deleteNode(node: VpsNode) {
  if (!confirm(`Remove VPS "${node.name}" (${node.host})?`)) return;
  try {
    await apiFetch(`/api/vps/${node.id}`, { method: "DELETE" });
    toast.push(t("common.success"), "success");
    await loadNodes();
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function pingNode(node: VpsNode) {
  checkingId.value = node.id;
  try {
    const res = await apiFetch<{ node: VpsNode }>(`/api/vps/${node.id}/ping`, {
      method: "POST",
    });
    const idx = nodes.value.findIndex((n) => n.id === node.id);
    if (idx !== -1 && res.node) {
      nodes.value[idx] = res.node;
    }
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  } finally {
    checkingId.value = null;
  }
}

async function checkAll() {
  checkingAll.value = true;
  try {
    const res = await apiFetch<{ nodes: VpsNode[] }>("/api/vps/check-all", {
      method: "POST",
    });
    nodes.value = res.nodes;
    toast.push(t("common.success"), "success");
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  } finally {
    checkingAll.value = false;
  }
}

async function copySsh(node: VpsNode) {
  const cmd = `ssh ${node.ssh_user}@${node.host} -p ${node.ssh_port}`;
  try {
    await navigator.clipboard.writeText(cmd);
    toast.push(`Copied: ${cmd}`, "success");
  } catch {
    toast.push(cmd, "info");
  }
}

onMounted(loadNodes);
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-3">
      <div class="row align-items-center g-2">
        <div class="col">
          <h2 class="page-title d-flex align-items-center gap-2">
            <IconServer :size="22" />
            {{ t("multiVps.title") }}
          </h2>
          <div class="text-secondary small">{{ t("multiVps.subtitle") }}</div>
        </div>
        <div class="col-auto d-flex gap-2">
          <button
            type="button"
            class="btn btn-outline-primary btn-sm"
            :disabled="checkingAll || nodes.length === 0"
            @click="checkAll"
          >
            <IconRefresh :size="15" class="me-1" />
            {{ t("multiVps.checkAll") }}
          </button>
          <button type="button" class="btn btn-primary btn-sm" @click="openCreate">
            <IconPlus :size="15" class="me-1" />
            {{ t("multiVps.addNode") }}
          </button>
        </div>
      </div>
    </div>

    <!-- Summary Cards -->
    <div class="row row-cards mb-3">
      <div class="col-sm-6 col-lg-3">
        <div class="card">
          <div class="card-body">
            <div class="subheader">{{ t("multiVps.localNode") }}</div>
            <div class="h3 mb-0 text-truncate">{{ localNode?.hostname || "..." }}</div>
            <div class="text-secondary small mt-1">
              {{ localNode ? `${localNode.platform} / ${localNode.arch} :${localNode.port}` : "" }}
            </div>
          </div>
        </div>
      </div>
      <div class="col-sm-6 col-lg-3">
        <div class="card">
          <div class="card-body">
            <div class="subheader">{{ t("multiVps.totalNodes") }}</div>
            <div class="h2 mb-0">{{ nodes.length }}</div>
          </div>
        </div>
      </div>
      <div class="col-sm-6 col-lg-3">
        <div class="card">
          <div class="card-body">
            <div class="subheader">{{ t("multiVps.online") }}</div>
            <div class="h2 mb-0 text-success">{{ onlineCount }}</div>
          </div>
        </div>
      </div>
      <div class="col-sm-6 col-lg-3">
        <div class="card">
          <div class="card-body">
            <div class="subheader">{{ t("multiVps.offline") }}</div>
            <div class="h2 mb-0 text-danger">{{ offlineCount }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Nodes Table -->
    <div class="card">
      <div class="table-responsive">
        <table class="table table-vcenter card-table">
          <thead>
            <tr>
              <th>{{ t("multiVps.name") }}</th>
              <th>{{ t("multiVps.endpoint") }}</th>
              <th>{{ t("multiVps.providerRegion") }}</th>
              <th>{{ t("multiVps.status") }}</th>
              <th>{{ t("multiVps.latency") }}</th>
              <th class="text-end">{{ t("common.actions") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="node in nodes" :key="node.id">
              <td>
                <div class="fw-semibold">{{ node.name }}</div>
                <div v-if="node.notes" class="text-secondary small">{{ node.notes }}</div>
              </td>
              <td class="font-monospace small">
                {{ node.protocol }}://{{ node.host }}:{{ node.port }}
                <div class="text-secondary">ssh {{ node.ssh_user }}@{{ node.host }} -p {{ node.ssh_port }}</div>
              </td>
              <td>
                <span v-if="node.provider" class="badge bg-blue-lt me-1">{{ node.provider }}</span>
                <span v-if="node.region" class="badge bg-purple-lt">{{ node.region }}</span>
                <span v-if="!node.provider && !node.region" class="text-secondary small">-</span>
              </td>
              <td>
                <span
                  class="badge"
                  :class="
                    node.last_status === 'online'
                      ? 'bg-success-lt'
                      : node.last_status === 'offline'
                        ? 'bg-danger-lt'
                        : 'bg-secondary-lt'
                  "
                >
                  {{ node.last_status }}
                </span>
              </td>
              <td class="font-monospace small">
                {{ node.last_latency_ms !== null ? `${node.last_latency_ms} ms` : "-" }}
              </td>
              <td class="text-end">
                <div class="btn-list justify-content-end flex-nowrap">
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-primary"
                    :disabled="checkingId === node.id"
                    title="Test connection"
                    @click="pingNode(node)"
                  >
                    <IconActivity :size="15" />
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-secondary"
                    title="Copy SSH command"
                    @click="copySsh(node)"
                  >
                    <IconCopy :size="15" />
                  </button>
                  <a
                    :href="`${node.protocol}://${node.host}:${node.port}`"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="btn btn-sm btn-outline-success"
                    title="Open Remote Panel"
                  >
                    <IconExternalLink :size="15" />
                  </a>
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-secondary"
                    title="Edit"
                    @click="openEdit(node)"
                  >
                    <IconEdit :size="15" />
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-danger"
                    title="Delete"
                    @click="deleteNode(node)"
                  >
                    <IconTrash :size="15" />
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!loading && nodes.length === 0">
              <td colspan="6" class="text-center text-secondary py-4">
                {{ t("multiVps.empty") }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Add / Edit Modal -->
    <div v-if="showModal" class="modal modal-blur fade show d-block" style="background: rgba(0, 0, 0, 0.5)">
      <div class="modal-dialog modal-lg modal-dialog-centered">
        <form class="modal-content" @submit.prevent="saveNode">
          <div class="modal-header">
            <h5 class="modal-title">
              {{ editingId ? t("multiVps.editNode") : t("multiVps.addNode") }}
            </h5>
            <button type="button" class="btn-close" @click="showModal = false"></button>
          </div>
          <div class="modal-body">
            <div class="row g-3">
              <div class="col-md-6">
                <label class="form-label required">{{ t("multiVps.name") }}</label>
                <input v-model="form.name" type="text" class="form-control" placeholder="SG-Prod-01" required />
              </div>
              <div class="col-md-6">
                <label class="form-label required">Host / IP</label>
                <input v-model="form.host" type="text" class="form-control font-monospace" placeholder="203.0.113.10" required />
              </div>
              <div class="col-md-3">
                <label class="form-label">Protocol</label>
                <select v-model="form.protocol" class="form-select">
                  <option value="https">HTTPS</option>
                  <option value="http">HTTP</option>
                </select>
              </div>
              <div class="col-md-3">
                <label class="form-label">Panel Port</label>
                <input v-model.number="form.port" type="number" class="form-control" min="1" max="65535" required />
              </div>
              <div class="col-md-3">
                <label class="form-label">SSH User</label>
                <input v-model="form.sshUser" type="text" class="form-control" />
              </div>
              <div class="col-md-3">
                <label class="form-label">SSH Port</label>
                <input v-model.number="form.sshPort" type="number" class="form-control" min="1" max="65535" />
              </div>
              <div class="col-md-6">
                <label class="form-label">Provider</label>
                <input v-model="form.provider" type="text" class="form-control" placeholder="Hetzner / DigitalOcean / Vultr" />
              </div>
              <div class="col-md-6">
                <label class="form-label">Region</label>
                <input v-model="form.region" type="text" class="form-control" placeholder="SG / ID-JKT / EU-DE" />
              </div>
              <div class="col-12">
                <label class="form-label">Notes</label>
                <input v-model="form.notes" type="text" class="form-control" placeholder="Optional server notes" />
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-link link-secondary" @click="showModal = false">
              {{ t("common.cancel") }}
            </button>
            <button type="submit" class="btn btn-primary">{{ t("common.save") }}</button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
