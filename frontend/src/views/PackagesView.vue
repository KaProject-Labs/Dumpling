<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { IconPackage, IconRefresh } from "@tabler/icons-vue";
import { apiFetch } from "../api/client";
import SimpleIcon from "../components/SimpleIcon.vue";
import { useToastStore } from "../stores/toast";

const { t } = useI18n();
const toast = useToastStore();

const runtimes = ref<Record<string, string | null>>({});
const upgradable = ref<string[]>([]);
const packageManager = ref("unknown");
const aptOutput = ref("");
const updating = ref(false);

const iconMap: Record<string, string> = {
  bun: "bun",
  node: "nodedotjs",
  caddy: "caddy",
  docker: "docker",
  git: "git",
  pm2: "pm2",
};

async function loadPackages() {
  try {
    const res = await apiFetch<{
      runtimes: Record<string, string | null>;
      upgradable: string[];
      packageManager?: string;
    }>("/api/ops/packages");
    runtimes.value = res.runtimes;
    upgradable.value = res.upgradable;
    packageManager.value = res.packageManager || "unknown";
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function runAptUpdate() {
  updating.value = true;
  aptOutput.value = `Running ${packageManager.value !== "unknown" ? packageManager.value : "package"} index update...`;
  try {
    const res = await apiFetch<{ ok: boolean; output: string }>("/api/ops/packages/update", {
      method: "POST",
    });
    aptOutput.value = res.output || (res.ok ? "Done." : "Failed.");
    await loadPackages();
  } catch (err) {
    aptOutput.value = err instanceof Error ? err.message : "Error";
  } finally {
    updating.value = false;
  }
}

onMounted(loadPackages);
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-3">
      <div class="row align-items-center">
        <div class="col">
          <h2 class="page-title d-flex align-items-center gap-2">
            <IconPackage :size="22" />
            {{ t("packages.title") }}
          </h2>
        </div>
        <div class="col-auto">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="updating"
            @click="runAptUpdate"
          >
            <IconRefresh :size="15" class="me-1" />
            {{ t("packages.aptUpdate") }}
          </button>
        </div>
      </div>
    </div>

    <h3 class="mb-2">{{ t("packages.runtimes") }}</h3>
    <div class="row row-cards mb-4">
      <div v-for="(ver, name) in runtimes" :key="name" class="col-sm-6 col-md-4">
        <div class="card dp-hover-lift">
          <div class="card-body d-flex align-items-center gap-3">
            <div class="avatar bg-primary-lt">
              <SimpleIcon :name="iconMap[name] || 'linux'" :size="22" />
            </div>
            <div class="min-w-0">
              <div class="fw-bold text-uppercase small">{{ name }}</div>
              <div class="text-secondary small font-monospace text-truncate">
                {{ ver || "Not installed" }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="aptOutput" class="card mb-4">
      <div class="card-header">
        <h3 class="card-title">APT Output</h3>
      </div>
      <div class="card-body">
        <pre class="dp-terminal-output mb-0">{{ aptOutput }}</pre>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">{{ t("packages.upgradable") }} ({{ upgradable.length }})</h3>
      </div>
      <div class="list-group list-group-flush" style="max-height: 320px; overflow-y: auto">
        <div v-for="(pkg, idx) in upgradable" :key="idx" class="list-group-item font-monospace small">
          {{ pkg }}
        </div>
        <div v-if="upgradable.length === 0" class="p-4 text-center text-secondary">
          No upgradable APT packages detected (or host is not Debian/Ubuntu).
        </div>
      </div>
    </div>
  </div>
</template>
