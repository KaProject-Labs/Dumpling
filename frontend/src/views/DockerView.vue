<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  IconFileText,
  IconPlayerPlay,
  IconPlayerStop,
  IconRefresh,
  IconTrash,
} from "@tabler/icons-vue";
import { apiFetch } from "../api/client";
import SimpleIcon from "../components/SimpleIcon.vue";
import { useToastStore } from "../stores/toast";

interface DockerContainer {
  ID: string;
  Names: string;
  Image: string;
  State: string;
  Status: string;
  Ports: string;
}

interface DockerImage {
  ID: string;
  Repository: string;
  Tag: string;
  Size: string;
  CreatedSince: string;
}

const { t } = useI18n();
const toast = useToastStore();

const activeTab = ref<"containers" | "images">("containers");
const available = ref(true);
const loading = ref(false);
const search = ref("");
const containers = ref<DockerContainer[]>([]);
const images = ref<DockerImage[]>([]);

const logsModalOpen = ref(false);
const logsTarget = ref("");
const logsText = ref("");

const filteredContainers = computed(() => {
  const q = search.value.trim().toLowerCase();
  if (!q) return containers.value;
  return containers.value.filter(
    (c) =>
      c.Names.toLowerCase().includes(q) ||
      c.Image.toLowerCase().includes(q) ||
      c.ID.toLowerCase().includes(q)
  );
});

async function loadDocker() {
  loading.value = true;
  try {
    const [cRes, iRes] = await Promise.all([
      apiFetch<{ available: boolean; containers: DockerContainer[] }>("/api/docker/containers"),
      apiFetch<{ available: boolean; images: DockerImage[] }>("/api/docker/images"),
    ]);
    available.value = cRes.available || iRes.available;
    containers.value = cRes.containers;
    images.value = iRes.images;
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  } finally {
    loading.value = false;
  }
}

async function containerAction(c: DockerContainer, action: "start" | "stop" | "restart" | "rm") {
  if (action === "rm" && !confirm(`Remove container "${c.Names}"?`)) return;
  try {
    const res = await apiFetch<{ ok: boolean; error?: string }>(
      `/api/docker/containers/${encodeURIComponent(c.ID)}/${action}`,
      { method: "POST" }
    );
    if (!res.ok) {
      toast.push(res.error || "Docker action failed", "danger");
    } else {
      toast.push(`Container ${c.Names}: ${action}`, "success");
    }
    await loadDocker();
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function openLogs(c: DockerContainer) {
  logsTarget.value = c.Names;
  logsModalOpen.value = true;
  logsText.value = "Loading...";
  try {
    const res = await apiFetch<{ logs: string }>(
      `/api/docker/containers/${encodeURIComponent(c.ID)}/logs`
    );
    logsText.value = res.logs || "(no logs)";
  } catch (err) {
    logsText.value = err instanceof Error ? err.message : "Failed to load logs";
  }
}

onMounted(loadDocker);
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-3">
      <div class="row align-items-center g-2">
        <div class="col">
          <h2 class="page-title d-flex align-items-center gap-2">
            <SimpleIcon name="docker" :size="22" />
            {{ t("docker.title") }}
          </h2>
        </div>
        <div class="col-auto d-flex gap-2">
          <input
            v-model="search"
            type="search"
            class="form-control form-control-sm"
            :placeholder="t('common.search')"
          />
          <button type="button" class="btn btn-primary btn-sm" :disabled="loading" @click="loadDocker">
            <IconRefresh :size="15" class="me-1" />
            {{ t("common.refresh") }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="!available" class="alert alert-warning">
      {{ t("docker.unavailable") }}
    </div>

    <div v-else class="card">
      <div class="card-header">
        <ul class="nav nav-tabs card-header-tabs">
          <li class="nav-item">
            <a
              href="#"
              class="nav-link"
              :class="{ active: activeTab === 'containers' }"
              @click.prevent="activeTab = 'containers'"
            >
              {{ t("docker.containers") }}
              <span class="badge bg-primary-lt ms-1">{{ containers.length }}</span>
            </a>
          </li>
          <li class="nav-item">
            <a
              href="#"
              class="nav-link"
              :class="{ active: activeTab === 'images' }"
              @click.prevent="activeTab = 'images'"
            >
              {{ t("docker.images") }}
              <span class="badge bg-secondary-lt ms-1">{{ images.length }}</span>
            </a>
          </li>
        </ul>
      </div>

      <div v-if="activeTab === 'containers'" class="table-responsive">
        <table class="table table-vcenter card-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Image</th>
              <th>Status</th>
              <th>Ports</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in filteredContainers" :key="c.ID">
              <td>
                <div class="fw-bold">{{ c.Names }}</div>
                <div class="text-secondary small font-monospace">{{ c.ID }}</div>
              </td>
              <td class="font-monospace small">{{ c.Image }}</td>
              <td>
                <span
                  class="badge"
                  :class="c.State === 'running' ? 'bg-success-lt' : 'bg-secondary-lt'"
                >
                  {{ c.Status }}
                </span>
              </td>
              <td class="small font-monospace">{{ c.Ports || "-" }}</td>
              <td class="text-end">
                <div class="btn-group btn-group-sm">
                  <button
                    type="button"
                    class="btn btn-outline-success"
                    title="Start"
                    @click="containerAction(c, 'start')"
                  >
                    <IconPlayerPlay :size="15" />
                  </button>
                  <button
                    type="button"
                    class="btn btn-outline-warning"
                    title="Restart"
                    @click="containerAction(c, 'restart')"
                  >
                    <IconRefresh :size="15" />
                  </button>
                  <button
                    type="button"
                    class="btn btn-outline-secondary"
                    title="Stop"
                    @click="containerAction(c, 'stop')"
                  >
                    <IconPlayerStop :size="15" />
                  </button>
                  <button
                    type="button"
                    class="btn btn-outline-primary"
                    title="Logs"
                    @click="openLogs(c)"
                  >
                    <IconFileText :size="15" />
                  </button>
                  <button
                    type="button"
                    class="btn btn-outline-danger"
                    title="Remove"
                    @click="containerAction(c, 'rm')"
                  >
                    <IconTrash :size="15" />
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="filteredContainers.length === 0">
              <td colspan="5" class="text-center text-secondary py-4">No containers found.</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-else class="table-responsive">
        <table class="table table-vcenter card-table">
          <thead>
            <tr>
              <th>Repository</th>
              <th>Tag</th>
              <th>ID</th>
              <th>Size</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="img in images" :key="img.ID + img.Tag">
              <td class="fw-bold">{{ img.Repository }}</td>
              <td><span class="badge bg-azure-lt">{{ img.Tag }}</span></td>
              <td class="font-monospace small">{{ img.ID }}</td>
              <td>{{ img.Size }}</td>
              <td class="text-secondary small">{{ img.CreatedSince }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Logs Modal -->
    <div v-if="logsModalOpen" class="modal modal-blur fade show d-block" style="background: rgba(0,0,0,0.5)">
      <div class="modal-dialog modal-lg modal-dialog-centered">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title">Container Logs: {{ logsTarget }}</h5>
            <button type="button" class="btn-close" @click="logsModalOpen = false"></button>
          </div>
          <div class="modal-body">
            <pre class="dp-terminal-output mb-0">{{ logsText }}</pre>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
