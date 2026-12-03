<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { apiFetch } from "../api/client";
import SimpleIcon from "../components/SimpleIcon.vue";
import type {
  BowlDto,
  IframeEmbedConfig,
  ScriptWebhookConfig,
} from "../stores/bowls";
import GameLogBowl from "./GameLogBowl.vue";

const props = defineProps<{
  slug?: string;
}>();

const route = useRoute();
const bowl = ref<BowlDto | null>(null);
const actionOutput = ref("");
const runningActionId = ref<string | null>(null);

async function loadBowl() {
  const slug = String(props.slug ?? route.params.slug ?? "");
  if (!slug) return;
  const res = await apiFetch<{ bowl: BowlDto }>(`/api/bowls/${encodeURIComponent(slug)}`);
  bowl.value = res.bowl;
  actionOutput.value = "";
}

async function runAction(actionId: string) {
  if (!bowl.value) return;
  runningActionId.value = actionId;
  actionOutput.value = "";
  try {
    const res = await apiFetch<{ ok: boolean; output: string }>(
      `/api/bowls/${bowl.value.id}/execute`,
      {
        method: "POST",
        body: JSON.stringify({ actionId }),
      }
    );
    actionOutput.value = res.output || (res.ok ? "Done (exit 0)" : "Failed");
  } catch (err) {
    actionOutput.value = err instanceof Error ? err.message : "Error";
  } finally {
    runningActionId.value = null;
  }
}

watch(() => [props.slug, route.params.slug], loadBowl);
onMounted(loadBowl);
</script>

<template>
  <div v-if="bowl">
    <GameLogBowl v-if="bowl.type === 'log_streamer'" :bowl="bowl" />

    <div v-else-if="bowl.type === 'script_webhook'" class="card">
      <div class="card-header d-flex align-items-center gap-2">
        <SimpleIcon :name="bowl.icon" :size="22" />
        <div>
          <h3 class="card-title mb-0">{{ bowl.name }}</h3>
          <div class="text-secondary small">{{ bowl.description }}</div>
        </div>
      </div>
      <div class="card-body">
        <div class="d-flex flex-wrap gap-2 mb-3">
          <button
            v-for="act in (bowl.config as ScriptWebhookConfig).actions"
            :key="act.id"
            type="button"
            class="btn btn-primary"
            :disabled="runningActionId === act.id"
            @click="runAction(act.id)"
          >
            {{ act.label }}
          </button>
        </div>
        <pre
          v-if="actionOutput"
          class="p-3 rounded font-monospace small mb-0"
          style="background: #0f172a; color: #e2e8f0; max-height: 400px; overflow: auto"
        >{{ actionOutput }}</pre>
      </div>
    </div>

    <div v-else-if="bowl.type === 'iframe_embed'" class="card">
      <div class="card-header d-flex align-items-center gap-2">
        <SimpleIcon :name="bowl.icon" :size="22" />
        <h3 class="card-title mb-0">{{ bowl.name }}</h3>
      </div>
      <div class="card-body p-0">
        <iframe
          :src="(bowl.config as IframeEmbedConfig).url"
          style="width: 100%; height: 75vh; border: 0"
          allowfullscreen
        ></iframe>
      </div>
    </div>
  </div>
</template>
