<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { IconKey, IconPlus, IconTrash } from "@tabler/icons-vue";
import { apiFetch } from "../api/client";
import { useToastStore } from "../stores/toast";

interface SshKeyItem {
  index: number;
  type: string;
  fingerprint: string;
  comment: string;
  raw: string;
}

const { t } = useI18n();
const toast = useToastStore();

const keysPath = ref("");
const keys = ref<SshKeyItem[]>([]);
const newKey = ref("");

async function loadKeys() {
  try {
    const res = await apiFetch<{ path: string; keys: SshKeyItem[] }>("/api/ops/ssh-keys");
    keysPath.value = res.path;
    keys.value = res.keys;
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function addKey() {
  try {
    await apiFetch("/api/ops/ssh-keys", {
      method: "POST",
      body: JSON.stringify({ publicKey: newKey.value }),
    });
    newKey.value = "";
    toast.push(t("common.success"), "success");
    await loadKeys();
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function deleteKey(idx: number) {
  if (!confirm("Remove this SSH public key?")) return;
  try {
    await apiFetch(`/api/ops/ssh-keys/${idx}`, { method: "DELETE" });
    toast.push(t("common.success"), "success");
    await loadKeys();
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

onMounted(loadKeys);
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-3">
      <h2 class="page-title d-flex align-items-center gap-2">
        <IconKey :size="22" />
        {{ t("sshKeys.title") }}
      </h2>
      <div class="text-secondary small font-monospace">{{ keysPath }}</div>
    </div>

    <div class="card mb-3">
      <div class="card-header">
        <h3 class="card-title">{{ t("sshKeys.addKey") }}</h3>
      </div>
      <div class="card-body">
        <textarea
          v-model="newKey"
          rows="3"
          class="form-control font-monospace mb-2"
          :placeholder="t('sshKeys.placeholder')"
        ></textarea>
        <button type="button" class="btn btn-primary" :disabled="!newKey.trim()" @click="addKey">
          <IconPlus :size="16" class="me-1" />
          {{ t("sshKeys.addKey") }}
        </button>
      </div>
    </div>

    <div class="card">
      <div class="table-responsive">
        <table class="table table-vcenter card-table">
          <thead>
            <tr>
              <th>Type</th>
              <th>Key Preview</th>
              <th>Comment</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="k in keys" :key="k.index">
              <td><span class="badge bg-purple-lt font-monospace">{{ k.type }}</span></td>
              <td class="font-monospace small">{{ k.fingerprint }}</td>
              <td>{{ k.comment }}</td>
              <td class="text-end">
                <button
                  type="button"
                  class="btn btn-sm btn-outline-danger"
                  @click="deleteKey(k.index)"
                >
                  <IconTrash :size="15" />
                </button>
              </td>
            </tr>
            <tr v-if="keys.length === 0">
              <td colspan="4" class="text-center text-secondary py-4">No authorized SSH keys found.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
