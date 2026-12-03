<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { DESKTOP_APPS } from "../desktop/appRegistry";
import { useBowlsStore } from "../stores/bowls";
import { useDesktopStore } from "../stores/desktop";
import DesktopAppIcon from "./DesktopAppIcon.vue";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ (e: "close"): void }>();

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const bowlsStore = useBowlsStore();
const desktop = useDesktopStore();
const query = ref("");
const inputEl = ref<HTMLInputElement | null>(null);

interface PaletteEntry {
  id: string;
  appId: string;
  label: string;
  group: string;
  iconName: string;
  isSimpleIcon?: boolean;
  bowlSlug?: string;
  width?: number;
  height?: number;
}

const items = computed<PaletteEntry[]>(() => {
  const base: PaletteEntry[] = [
    ...DESKTOP_APPS.map((a) => ({
      id: a.id,
      appId: a.id,
      label: t(a.titleKey),
      group: a.category,
      iconName: a.iconName,
      width: a.defaultWidth,
      height: a.defaultHeight,
    })),
    ...bowlsStore.sidebarBowls.map((b) => ({
      id: `bowl:${b.slug}`,
      appId: "bowl-runner",
      label: `Bowl: ${b.name}`,
      group: "Bowls",
      iconName: b.icon,
      isSimpleIcon: true,
      bowlSlug: b.slug,
      width: 920,
      height: 600,
    })),
  ];

  const q = query.value.trim().toLowerCase();
  if (!q) return base;
  return base.filter(
    (i) => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q)
  );
});

async function launch(item: PaletteEntry) {
  emit("close");
  query.value = "";
  if (route.name === "desktop") {
    desktop.openWindow({
      id: item.id,
      appId: item.appId,
      title: item.label.replace(/^Bowl:\s*/, ""),
      iconName: item.iconName,
      isSimpleIcon: item.isSimpleIcon,
      bowlSlug: item.bowlSlug,
      width: item.width,
      height: item.height,
    });
    return;
  }
  const path = item.bowlSlug ? `/bowls/${item.bowlSlug}` : item.id === "dashboard" ? "/" : `/${item.id}`;
  await router.push(path);
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape" && props.open) {
    emit("close");
  }
}

watch(
  () => props.open,
  async (val) => {
    if (val) {
      await nextTick();
      inputEl.value?.focus();
    }
  }
);

onMounted(() => window.addEventListener("keydown", onKeydown));
onUnmounted(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <div v-if="open" class="dp-cmd-backdrop" @click.self="emit('close')">
    <div class="card dp-cmd-box">
      <div class="p-3 border-bottom">
        <input
          ref="inputEl"
          v-model="query"
          type="text"
          class="form-control form-control-lg border-0 shadow-none"
          :placeholder="t('common.search')"
          @keydown.enter="items[0] && launch(items[0])"
        />
      </div>
      <div class="list-group list-group-flush" style="max-height: 360px; overflow-y: auto">
        <button
          v-for="item in items"
          :key="item.id"
          type="button"
          class="list-group-item list-group-item-action d-flex justify-content-between align-items-center"
          @click="launch(item)"
        >
          <span class="d-flex align-items-center gap-2">
            <DesktopAppIcon
              :name="item.iconName"
              :is-simple-icon="item.isSimpleIcon"
              :size="17"
            />
            <span>{{ item.label }}</span>
          </span>
          <span class="badge bg-secondary-lt">{{ item.group }}</span>
        </button>
      </div>
    </div>
  </div>
</template>
