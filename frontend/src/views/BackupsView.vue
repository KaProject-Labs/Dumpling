<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { IconArchive, IconDownload, IconPlus, IconTrash } from "@tabler/icons-vue";
import { apiFetch } from "../api/client";
import { useToastStore } from "../stores/toast";

interface BackupFile {
  name: string;
  size: number;
  createdAt: string;
}

const { t } = useI18n();
const toast = useToastStore();

const backupDir = ref("");
const backups = ref<BackupFile[]>([]);
const sourcePath = ref("./data");
const label = ref("snapshot");
const creating = ref(false);

function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, idx)).toFixed(1)} ${units[idx]}`;
}

async function loadBackups() {
  try {
    const res = await apiFetch<{ backupDir: string; backups: BackupFile[] }>("/api/ops/backups");
    backupDir.value = res.backupDir;
    backups.value = res.backups;
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function createBackup() {
  creating.value = true;
  try {
    const res = await apiFetch<{ ok: boolean; fileName?: string; error?: string }>(
      "/api/ops/backups",
      {
        method: "POST",
        body: JSON.stringify({ sourcePath: sourcePath.value, label: label.value }),
      }
    );
    if (!res.ok) {
      toast.push(res.error || "Backup failed", "danger");
    } else {
      toast.push(`Created ${res.fileName}`, "success");
    }
    await loadBackups();
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  } finally {
    creating.value = false;
  }
}

async function deleteBackup(name: string) {
  if (!confirm(`Delete backup "${name}"?`)) return;
  try {
    await apiFetch(`/api/ops/backups/${encodeURIComponent(name)}`, { method: "DELETE" });
    toast.push(t("common.success"), "success");
    await loadBackups();
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

onMounted(loadBackups);
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-3">
      <h2 class="page-title d-flex align-items-center gap-2">
        <IconArchive :size="22" />
        {{ t("backups.title") }}
      </h2>
      <div class="text-secondary small font-monospace">{{ backupDir }}</div>
    </div>

    <div class="card mb-3">
      <div class="card-body">
        <div class="row g-2 align-items-end">
          <div class="col-md-5">
            <label class="form-label">{{ t("backups.sourcePath") }}</label>
            <input v-model="sourcePath" type="text" class="form-control font-monospace" />
          </div>
          <div class="col-md-4">
            <label class="form-label">{{ t("backups.label") }}</label>
            <input v-model="label" type="text" class="form-control" />
          </div>
          <div class="col-md-3">
            <button
              type="button"
              class="btn btn-primary w-100"
              :disabled="creating || !sourcePath"
              @click="createBackup"
            >
              <IconPlus :size="16" class="me-1" />
              {{ creating ? t("common.loading") : t("backups.createBackup") }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="table-responsive">
        <table class="table table-vcenter card-table">
          <thead>
            <tr>
              <th>Filename</th>
              <th>Size</th>
              <th>Created</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in backups" :key="b.name">
              <td class="font-monospace fw-bold">{{ b.name }}</td>
              <td>{{ formatBytes(b.size) }}</td>
              <td class="text-secondary small">{{ new Date(b.createdAt).toLocaleString() }}</td>
              <td class="text-end">
                <div class="btn-group btn-group-sm">
                  <a
                    :href="`/api/ops/backups/download/${encodeURIComponent(b.name)}`"
                    class="btn btn-outline-primary"
                  >
                    <IconDownload :size="15" />
                  </a>
                  <button
                    type="button"
                    class="btn btn-outline-danger"
                    @click="deleteBackup(b.name)"
                  >
                    <IconTrash :size="15" />
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="backups.length === 0">
              <td colspan="4" class="text-center text-secondary py-4">No backups yet.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
