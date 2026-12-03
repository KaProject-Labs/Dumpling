<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { IconClock, IconPlus, IconTrash } from "@tabler/icons-vue";
import { apiFetch } from "../api/client";
import { useToastStore } from "../stores/toast";

interface CronJob {
  index: number;
  schedule: string;
  command: string;
  raw: string;
}

const { t } = useI18n();
const toast = useToastStore();

const available = ref(true);
const jobs = ref<CronJob[]>([]);
const schedule = ref("0 * * * *");
const command = ref("");

const presets = [
  { label: "Every Minute", value: "* * * * *" },
  { label: "Every 5 Mins", value: "*/5 * * * *" },
  { label: "Hourly", value: "0 * * * *" },
  { label: "Daily (00:00)", value: "0 0 * * *" },
  { label: "Weekly (Sun)", value: "0 0 * * 0" },
  { label: "Monthly (1st)", value: "0 0 1 * *" },
];

async function loadJobs() {
  try {
    const res = await apiFetch<{ available: boolean; jobs: CronJob[] }>("/api/cron");
    available.value = res.available;
    jobs.value = res.jobs;
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function addJob() {
  try {
    await apiFetch("/api/cron", {
      method: "POST",
      body: JSON.stringify({ schedule: schedule.value, command: command.value }),
    });
    command.value = "";
    toast.push(t("common.success"), "success");
    await loadJobs();
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function deleteJob(idx: number) {
  if (!confirm("Delete this cron job?")) return;
  try {
    await apiFetch(`/api/cron/${idx}`, { method: "DELETE" });
    toast.push(t("common.success"), "success");
    await loadJobs();
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

onMounted(loadJobs);
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-3">
      <h2 class="page-title d-flex align-items-center gap-2">
        <IconClock :size="22" />
        {{ t("cron.title") }}
      </h2>
    </div>

    <div v-if="!available" class="alert alert-warning mb-3">
      Crontab is only available on Linux/Unix hosts.
    </div>

    <div class="card mb-3">
      <div class="card-header">
        <h3 class="card-title">{{ t("cron.addJob") }}</h3>
      </div>
      <div class="card-body">
        <div class="mb-3">
          <div class="text-secondary small mb-2">{{ t("cron.presets") }}:</div>
          <div class="d-flex flex-wrap gap-2">
            <button
              v-for="p in presets"
              :key="p.value"
              type="button"
              class="btn btn-sm"
              :class="schedule === p.value ? 'btn-primary' : 'btn-outline-secondary'"
              @click="schedule = p.value"
            >
              {{ p.label }} (<code>{{ p.value }}</code>)
            </button>
          </div>
        </div>

        <div class="row g-2 align-items-end">
          <div class="col-md-3">
            <label class="form-label">{{ t("cron.schedule") }}</label>
            <input v-model="schedule" type="text" class="form-control font-monospace" />
          </div>
          <div class="col-md-7">
            <label class="form-label">{{ t("cron.command") }}</label>
            <input
              v-model="command"
              type="text"
              class="form-control font-monospace"
              placeholder="/usr/bin/backup.sh >> /var/log/backup.log 2>&1"
            />
          </div>
          <div class="col-md-2">
            <button
              type="button"
              class="btn btn-success w-100"
              :disabled="!available || !schedule || !command"
              @click="addJob"
            >
              <IconPlus :size="16" class="me-1" />
              Add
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
              <th>{{ t("cron.schedule") }}</th>
              <th>{{ t("cron.command") }}</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="job in jobs" :key="job.index">
              <td>
                <span class="badge bg-indigo-lt font-monospace">{{ job.schedule }}</span>
              </td>
              <td class="font-monospace small">{{ job.command }}</td>
              <td class="text-end">
                <button
                  type="button"
                  class="btn btn-sm btn-outline-danger"
                  @click="deleteJob(job.index)"
                >
                  <IconTrash :size="15" />
                </button>
              </td>
            </tr>
            <tr v-if="jobs.length === 0">
              <td colspan="3" class="text-center text-secondary py-4">No cron jobs configured.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
