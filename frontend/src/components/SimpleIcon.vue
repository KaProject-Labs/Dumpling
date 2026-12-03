<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { computed } from "vue";
import {
  siBun,
  siCaddy,
  siDebian,
  siDiscord,
  siDocker,
  siGit,
  siGnubash,
  siLinux,
  siNginx,
  siNodedotjs,
  siPm2,
  siSteam,
  siUbuntu,
  siWhatsapp,
} from "simple-icons";

interface SimpleIconData {
  title: string;
  hex: string;
  path: string;
}

const ICON_MAP: Record<string, SimpleIconData> = {
  debian: siDebian,
  ubuntu: siUbuntu,
  bun: siBun,
  nodejs: siNodedotjs,
  nodedotjs: siNodedotjs,
  pm2: siPm2,
  caddy: siCaddy,
  docker: siDocker,
  git: siGit,
  whatsapp: siWhatsapp,
  discord: siDiscord,
  steam: siSteam,
  game: siSteam,
  linux: siLinux,
  bash: siGnubash,
  terminal: siGnubash,
  nginx: siNginx,
};

const props = withDefaults(
  defineProps<{
    name: string;
    size?: number;
    colored?: boolean;
  }>(),
  {
    size: 18,
    colored: true,
  }
);

const icon = computed<SimpleIconData | undefined>(() => {
  return ICON_MAP[props.name.toLowerCase()];
});
</script>

<template>
  <svg
    v-if="icon"
    role="img"
    viewBox="0 0 24 24"
    :width="size"
    :height="size"
    :fill="colored ? `#${icon.hex}` : 'currentColor'"
    class="simple-icon flex-shrink-0"
    :aria-label="icon.title"
  >
    <path :d="icon.path" />
  </svg>
  <span v-else class="badge bg-secondary-lt text-uppercase" style="font-size: 0.65rem">
    {{ name.slice(0, 2) }}
  </span>
</template>
