<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  IconArrowUp,
  IconDownload,
  IconFile,
  IconFolder,
  IconFolderPlus,
  IconTrash,
  IconUpload,
} from "@tabler/icons-vue";
import { apiFetch } from "../api/client";

interface FileEntry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  modifiedAt: string;
}

const { t } = useI18n();
const currentPath = ref("");
const parentPath = ref("");
const entries = ref<FileEntry[]>([]);
const editingFile = ref<{ path: string; name: string; content: string } | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);

async function loadDir(path?: string) {
  const q = path ? `?path=${encodeURIComponent(path)}` : "";
  const res = await apiFetch<{
    currentPath: string;
    parentPath: string;
    entries: FileEntry[];
  }>(`/api/files/list${q}`);
  currentPath.value = res.currentPath;
  parentPath.value = res.parentPath;
  entries.value = res.entries;
}

async function openEntry(entry: FileEntry) {
  if (entry.isDir) {
    await loadDir(entry.path);
    return;
  }
  const res = await apiFetch<{ path: string; name: string; content: string }>(
    `/api/files/read?path=${encodeURIComponent(entry.path)}`
  );
  editingFile.value = res;
}

async function saveFile() {
  if (!editingFile.value) return;
  await apiFetch("/api/files/write", {
    method: "POST",
    body: JSON.stringify({
      path: editingFile.value.path,
      content: editingFile.value.content,
    }),
  });
  editingFile.value = null;
}

async function createFolder() {
  const name = window.prompt(t("files.newFolder"));
  if (!name) return;
  const sep = currentPath.value.includes("\\") ? "\\" : "/";
  await apiFetch("/api/files/mkdir", {
    method: "POST",
    body: JSON.stringify({ path: `${currentPath.value}${sep}${name}` }),
  });
  await loadDir(currentPath.value);
}

async function deleteEntry(entry: FileEntry) {
  if (!window.confirm(`Delete ${entry.name}?`)) return;
  await apiFetch(`/api/files/delete?path=${encodeURIComponent(entry.path)}`, {
    method: "DELETE",
  });
  await loadDir(currentPath.value);
}

async function extractEntry(entry: FileEntry) {
  await apiFetch("/api/files/extract", {
    method: "POST",
    body: JSON.stringify({ path: entry.path, destination: currentPath.value }),
  });
  await loadDir(currentPath.value);
}

async function handleUpload(ev: Event) {
  const target = ev.target as HTMLInputElement;
  const file = target.files?.[0];
  if (!file) return;
  const form = new FormData();
  form.append("path", currentPath.value);
  form.append("file", file);
  await apiFetch("/api/files/upload", { method: "POST", body: form });
  target.value = "";
  await loadDir(currentPath.value);
}

onMounted(() => loadDir());
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-3">
      <div class="row align-items-center">
        <div class="col">
          <h2 class="page-title">{{ t("files.title") }}</h2>
          <div class="text-secondary small font-monospace">{{ currentPath }}</div>
        </div>
        <div class="col-auto d-flex gap-2">
          <button class="btn btn-outline-secondary btn-sm" @click="loadDir(parentPath)">
            <IconArrowUp :size="16" />
          </button>
          <button class="btn btn-outline-primary btn-sm" @click="createFolder">
            <IconFolderPlus :size="16" class="me-1" />
            {{ t("files.newFolder") }}
          </button>
          <button class="btn btn-primary btn-sm" @click="fileInput?.click()">
            <IconUpload :size="16" class="me-1" />
            {{ t("files.upload") }}
          </button>
          <input ref="fileInput" type="file" class="d-none" @change="handleUpload" />
        </div>
      </div>
    </div>

    <div class="card">
      <div class="table-responsive">
        <table class="table table-vcenter card-table table-hover">
          <thead>
            <tr>
              <th>Name</th>
              <th>Size</th>
              <th>Modified</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="entry in entries" :key="entry.path">
              <td>
                <a href="#" class="text-decoration-none d-flex align-items-center gap-2" @click.prevent="openEntry(entry)">
                  <IconFolder v-if="entry.isDir" :size="18" class="text-warning" />
                  <IconFile v-else :size="18" class="text-secondary" />
                  <span>{{ entry.name }}</span>
                </a>
              </td>
              <td class="text-secondary small">{{ entry.isDir ? "-" : `${entry.size} B` }}</td>
              <td class="text-secondary small">{{ entry.modifiedAt.slice(0, 19).replace("T", " ") }}</td>
              <td class="text-end">
                <div class="btn-group btn-group-sm">
                  <button
                    v-if="!entry.isDir && (entry.name.endsWith('.zip') || entry.name.endsWith('.tar.gz') || entry.name.endsWith('.tgz'))"
                    class="btn btn-outline-info"
                    @click="extractEntry(entry)"
                  >
                    {{ t("files.extract") }}
                  </button>
                  <a
                    v-if="!entry.isDir"
                    :href="`/api/files/download?path=${encodeURIComponent(entry.path)}`"
                    class="btn btn-outline-secondary"
                  >
                    <IconDownload :size="14" />
                  </a>
                  <button class="btn btn-outline-danger" @click="deleteEntry(entry)">
                    <IconTrash :size="14" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Built-in Code Editor Modal -->
    <div v-if="editingFile" class="modal modal-blur fade show d-block" style="background: rgba(0, 0, 0, 0.5)">
      <div class="modal-dialog modal-xl">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title font-monospace">{{ t("files.editing") }}: {{ editingFile.path }}</h5>
            <button type="button" class="btn-close" @click="editingFile = null"></button>
          </div>
          <div class="modal-body p-0">
            <textarea
              v-model="editingFile.content"
              class="form-control border-0 rounded-0 font-monospace small"
              style="height: 65vh; background: #0f172a; color: #e2e8f0; resize: none"
              spellcheck="false"
            ></textarea>
          </div>
          <div class="modal-footer">
            <button class="btn btn-link link-secondary" @click="editingFile = null">{{ t("bowls.cancel") }}</button>
            <button class="btn btn-primary" @click="saveFile">{{ t("files.saveFile") }}</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
