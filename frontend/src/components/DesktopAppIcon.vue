<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { computed } from "vue";
import {
  IconActivity,
  IconApps,
  IconArchive,
  IconBrandDocker,
  IconClock,
  IconCpu,
  IconDatabase,
  IconDeviceDesktop,
  IconFolder,
  IconKey,
  IconNetwork,
  IconPackage,
  IconServer,
  IconSettings,
  IconShieldCheck,
  IconTerminal2,
  IconWifi,
  IconWorldWww,
} from "@tabler/icons-vue";
import SimpleIcon from "./SimpleIcon.vue";

const props = withDefaults(
  defineProps<{
    name: string;
    isSimpleIcon?: boolean;
    size?: number;
  }>(),
  {
    isSimpleIcon: false,
    size: 20,
  }
);

const tablerMap = {
  activity: IconActivity,
  terminal: IconTerminal2,
  folder: IconFolder,
  cpu: IconCpu,
  docker: IconBrandDocker,
  clock: IconClock,
  database: IconDatabase,
  "vps-desktop": IconDeviceDesktop,
  archive: IconArchive,
  package: IconPackage,
  world: IconWorldWww,
  network: IconNetwork,
  wifi: IconWifi,
  key: IconKey,
  shield: IconShieldCheck,
  apps: IconApps,
  server: IconServer,
  settings: IconSettings,
} as const;

const resolvedTabler = computed(
  () => tablerMap[props.name as keyof typeof tablerMap] ?? IconApps
);
</script>

<template>
  <SimpleIcon v-if="isSimpleIcon" :name="name" :size="size" />
  <component :is="resolvedTabler" v-else :size="size" />
</template>
