<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { IconEdit, IconPlus, IconTrash } from "@tabler/icons-vue";
import SimpleIcon from "../components/SimpleIcon.vue";
import {
  useBowlsStore,
  type BowlConfig,
  type BowlDto,
  type BowlType,
  type ScriptActionItem,
} from "../stores/bowls";

const { t } = useI18n();
const store = useBowlsStore();

const ICON_OPTIONS = [
  "steam",
  "discord",
  "whatsapp",
  "docker",
  "bun",
  "nodejs",
  "pm2",
  "caddy",
  "git",
  "linux",
  "bash",
  "debian",
  "ubuntu",
];

const showModal = ref(false);
const editingId = ref<number | null>(null);

const name = ref("");
const slug = ref("");
const description = ref("");
const type = ref<BowlType>("log_streamer");
const icon = ref("steam");
const enabled = ref(true);

// log_streamer fields
const logPath = ref("/var/log/syslog");
const rconHost = ref("");
const rconPort = ref<number | undefined>(undefined);
const rconPassword = ref("");
const stdinTargetPm2 = ref("");
const defaultFilter = ref("");

// iframe_embed fields
const embedUrl = ref("http://localhost:3000");

// script_webhook fields
const actions = ref<ScriptActionItem[]>([]);

onMounted(() => {
  void store.fetchBowls();
});

function openCreate() {
  editingId.value = null;
  name.value = "";
  slug.value = "";
  description.value = "";
  type.value = "log_streamer";
  icon.value = "steam";
  enabled.value = true;
  logPath.value = "";
  rconHost.value = "";
  rconPort.value = undefined;
  rconPassword.value = "";
  stdinTargetPm2.value = "";
  defaultFilter.value = "";
  embedUrl.value = "";
  actions.value = [
    {
      id: "run-1",
      label: "Run Action",
      kind: "script",
      commandOrUrl: "echo 'Hello DumplingPanel!'",
      color: "primary",
    },
  ];
  showModal.value = true;
}

function openEdit(bowl: BowlDto) {
  editingId.value = bowl.id;
  name.value = bowl.name;
  slug.value = bowl.slug;
  description.value = bowl.description;
  type.value = bowl.type;
  icon.value = bowl.icon;
  enabled.value = bowl.enabled;

  if (bowl.type === "log_streamer") {
    const cfg = bowl.config as {
      logPath?: string;
      rconHost?: string;
      rconPort?: number;
      rconPassword?: string;
      stdinTargetPm2?: string;
      defaultFilter?: string;
    };
    logPath.value = cfg.logPath ?? "";
    rconHost.value = cfg.rconHost ?? "";
    rconPort.value = cfg.rconPort;
    rconPassword.value = cfg.rconPassword ?? "";
    stdinTargetPm2.value = cfg.stdinTargetPm2 ?? "";
    defaultFilter.value = cfg.defaultFilter ?? "";
  } else if (bowl.type === "iframe_embed") {
    const cfg = bowl.config as { url?: string };
    embedUrl.value = cfg.url ?? "";
  } else if (bowl.type === "script_webhook") {
    const cfg = bowl.config as { actions?: ScriptActionItem[] };
    actions.value = structuredClone(cfg.actions ?? []);
  }

  showModal.value = true;
}

function addActionRow() {
  actions.value.push({
    id: `act-${Date.now()}`,
    label: "New Action",
    kind: "script",
    commandOrUrl: "",
    method: "POST",
    color: "primary",
  });
}

async function saveBowl() {
  let config: BowlConfig;
  if (type.value === "log_streamer") {
    config = {
      logPath: logPath.value,
      rconHost: rconHost.value || undefined,
      rconPort: rconPort.value || undefined,
      rconPassword: rconPassword.value || undefined,
      stdinTargetPm2: stdinTargetPm2.value || undefined,
      defaultFilter: defaultFilter.value || undefined,
    };
  } else if (type.value === "iframe_embed") {
    config = { url: embedUrl.value, allowFullscreen: true };
  } else {
    config = { actions: actions.value };
  }

  if (editingId.value) {
    await store.updateBowl(editingId.value, {
      name: name.value,
      description: description.value,
      type: type.value,
      icon: icon.value,
      enabled: enabled.value,
      config,
    });
  } else {
    await store.createBowl({
      name: name.value,
      slug: slug.value || undefined,
      description: description.value,
      type: type.value,
      icon: icon.value,
      enabled: enabled.value,
      config,
    });
  }
  showModal.value = false;
}
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-3">
      <div class="row align-items-center">
        <div class="col">
          <h2 class="page-title">{{ t("bowls.title") }}</h2>
          <div class="text-secondary small">{{ t("bowls.subtitle") }}</div>
        </div>
        <div class="col-auto">
          <button type="button" class="btn btn-primary" @click="openCreate">
            <IconPlus :size="18" class="me-1" />
            {{ t("bowls.createBtn") }}
          </button>
        </div>
      </div>
    </div>

    <div class="row row-cards">
      <div v-for="bowl in store.bowls" :key="bowl.id" class="col-md-6 col-lg-4">
        <div class="card">
          <div class="card-body">
            <div class="d-flex align-items-center gap-3 mb-2">
              <SimpleIcon :name="bowl.icon" :size="28" />
              <div class="flex-fill">
                <RouterLink :to="`/bowls/${bowl.slug}`" class="h3 mb-0 text-decoration-none">
                  {{ bowl.name }}
                </RouterLink>
                <div class="text-secondary small">{{ t(`bowls.types.${bowl.type}`) }}</div>
              </div>
              <span class="badge" :class="bowl.enabled ? 'bg-success-lt' : 'bg-secondary-lt'">
                {{ bowl.enabled ? "ON" : "OFF" }}
              </span>
            </div>
            <p class="text-secondary small mb-3">{{ bowl.description || bowl.slug }}</p>
            <div class="d-flex gap-2">
              <RouterLink :to="`/bowls/${bowl.slug}`" class="btn btn-sm btn-outline-primary flex-fill">
                Open
              </RouterLink>
              <button type="button" class="btn btn-sm btn-outline-secondary" @click="openEdit(bowl)">
                <IconEdit :size="15" />
              </button>
              <button type="button" class="btn btn-sm btn-outline-danger" @click="store.deleteBowl(bowl.id)">
                <IconTrash :size="15" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Create / Edit Modal -->
    <div v-if="showModal" class="modal modal-blur fade show d-block" style="background: rgba(0, 0, 0, 0.5)">
      <div class="modal-dialog modal-lg modal-dialog-scrollable">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title">{{ editingId ? t("bowls.editBtn") : t("bowls.createBtn") }}</h5>
            <button type="button" class="btn-close" @click="showModal = false"></button>
          </div>
          <form @submit.prevent="saveBowl">
            <div class="modal-body">
              <div class="row g-3">
                <div class="col-md-6">
                  <label class="form-label">{{ t("bowls.name") }}</label>
                  <input v-model="name" type="text" class="form-control" required />
                </div>
                <div class="col-md-6">
                  <label class="form-label">{{ t("bowls.slug") }}</label>
                  <input v-model="slug" type="text" class="form-control" :disabled="!!editingId" placeholder="auto-generated" />
                </div>
                <div class="col-md-6">
                  <label class="form-label">{{ t("bowls.type") }}</label>
                  <select v-model="type" class="form-select">
                    <option value="log_streamer">{{ t("bowls.types.log_streamer") }}</option>
                    <option value="script_webhook">{{ t("bowls.types.script_webhook") }}</option>
                    <option value="iframe_embed">{{ t("bowls.types.iframe_embed") }}</option>
                  </select>
                </div>
                <div class="col-md-6">
                  <label class="form-label">{{ t("bowls.icon") }}</label>
                  <select v-model="icon" class="form-select">
                    <option v-for="ic in ICON_OPTIONS" :key="ic" :value="ic">{{ ic }}</option>
                  </select>
                </div>
                <div class="col-12">
                  <label class="form-label">{{ t("bowls.description") }}</label>
                  <input v-model="description" type="text" class="form-control" />
                </div>

                <!-- Log Streamer Config -->
                <template v-if="type === 'log_streamer'">
                  <div class="col-md-8">
                    <label class="form-label">{{ t("bowls.logPath") }}</label>
                    <input v-model="logPath" type="text" class="form-control" placeholder="/opt/mc/logs/latest.log" required />
                  </div>
                  <div class="col-md-4">
                    <label class="form-label">{{ t("bowls.defaultFilter") }}</label>
                    <input v-model="defaultFilter" type="text" class="form-control" placeholder="CHAT" />
                  </div>
                  <div class="col-md-4">
                    <label class="form-label">{{ t("bowls.rconHost") }}</label>
                    <input v-model="rconHost" type="text" class="form-control" placeholder="127.0.0.1" />
                  </div>
                  <div class="col-md-4">
                    <label class="form-label">{{ t("bowls.rconPort") }}</label>
                    <input v-model.number="rconPort" type="number" class="form-control" placeholder="25575" />
                  </div>
                  <div class="col-md-4">
                    <label class="form-label">{{ t("bowls.rconPassword") }}</label>
                    <input v-model="rconPassword" type="password" class="form-control" />
                  </div>
                  <div class="col-12">
                    <label class="form-label">{{ t("bowls.stdinTargetPm2") }}</label>
                    <input v-model="stdinTargetPm2" type="text" class="form-control" placeholder="whatsapp-bot" />
                  </div>
                </template>

                <!-- Iframe Embed Config -->
                <template v-if="type === 'iframe_embed'">
                  <div class="col-12">
                    <label class="form-label">{{ t("bowls.embedUrl") }}</label>
                    <input v-model="embedUrl" type="url" class="form-control" required />
                  </div>
                </template>

                <!-- Script / Webhook Config -->
                <template v-if="type === 'script_webhook'">
                  <div class="col-12">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                      <label class="form-label mb-0">{{ t("bowls.actions") }}</label>
                      <button type="button" class="btn btn-sm btn-outline-primary" @click="addActionRow">
                        + {{ t("bowls.addAction") }}
                      </button>
                    </div>
                    <div v-for="(act, idx) in actions" :key="act.id" class="row g-2 mb-2 align-items-center">
                      <div class="col-md-3">
                        <input v-model="act.label" class="form-control form-control-sm" :placeholder="t('bowls.actionLabel')" required />
                      </div>
                      <div class="col-md-2">
                        <select v-model="act.kind" class="form-select form-select-sm">
                          <option value="script">Script</option>
                          <option value="webhook">Webhook</option>
                        </select>
                      </div>
                      <div class="col-md-6">
                        <input v-model="act.commandOrUrl" class="form-control form-control-sm" :placeholder="t('bowls.actionTarget')" required />
                      </div>
                      <div class="col-md-1">
                        <button type="button" class="btn btn-sm btn-outline-danger w-100" @click="actions.splice(idx, 1)">×</button>
                      </div>
                    </div>
                  </div>
                </template>

                <div class="col-12">
                  <label class="form-check form-switch">
                    <input v-model="enabled" class="form-check-input" type="checkbox" />
                    <span class="form-check-label">{{ t("bowls.enabled") }}</span>
                  </label>
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-link link-secondary" @click="showModal = false">
                {{ t("bowls.cancel") }}
              </button>
              <button type="submit" class="btn btn-primary">{{ t("bowls.save") }}</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </div>
</template>
