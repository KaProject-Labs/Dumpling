<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { useToastStore } from "../stores/toast";

const toast = useToastStore();
</script>

<template>
  <div
    class="toast-container position-fixed bottom-0 end-0 p-3"
    style="z-index: 1090"
  >
    <div
      v-for="item in toast.items"
      :key="item.id"
      class="toast show align-items-center border-0 mb-2 text-white"
      :class="{
        'bg-success': item.variant === 'success',
        'bg-danger': item.variant === 'danger',
        'bg-primary': item.variant === 'info',
      }"
      role="alert"
    >
      <div class="d-flex">
        <div class="toast-body">{{ item.message }}</div>
        <button
          type="button"
          class="btn-close btn-close-white me-2 m-auto"
          @click="toast.dismiss(item.id)"
        ></button>
      </div>
    </div>
  </div>
</template>
