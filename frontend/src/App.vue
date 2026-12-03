<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import ToastContainer from "./components/ToastContainer.vue";
import { useThemeStore } from "./stores/theme";

useThemeStore();
</script>

<template>
  <RouterView />
  <ToastContainer />
</template>
