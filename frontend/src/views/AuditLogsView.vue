<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { apiFetch } from "../api/client";

interface AuditLog {
  id: number;
  username: string;
  action: string;
  target: string;
  details: string;
  ip_address: string;
  created_at: string;
}

const { t } = useI18n();
const logs = ref<AuditLog[]>([]);

onMounted(async () => {
  const res = await apiFetch<{ logs: AuditLog[] }>("/api/system/audit-logs?limit=150");
  logs.value = res.logs;
});
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-3">
      <h2 class="page-title">{{ t("audit.title") }}</h2>
    </div>

    <div class="card">
      <div class="table-responsive">
        <table class="table table-vcenter card-table">
          <thead>
            <tr>
              <th>{{ t("audit.time") }}</th>
              <th>{{ t("audit.user") }}</th>
              <th>{{ t("audit.action") }}</th>
              <th>{{ t("audit.target") }}</th>
              <th>{{ t("audit.details") }}</th>
              <th>{{ t("audit.ip") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="log in logs" :key="log.id">
              <td class="text-secondary small">{{ log.created_at }}</td>
              <td class="fw-bold">{{ log.username }}</td>
              <td><span class="badge bg-primary-lt">{{ log.action }}</span></td>
              <td class="font-monospace small">{{ log.target }}</td>
              <td class="text-secondary small">{{ log.details }}</td>
              <td class="font-monospace small">{{ log.ip_address }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
