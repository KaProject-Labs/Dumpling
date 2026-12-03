/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */

import { defineStore } from "pinia";
import { ref } from "vue";

export interface ToastItem {
  id: number;
  message: string;
  variant: "success" | "danger" | "info";
}

export const useToastStore = defineStore("toast", () => {
  const items = ref<ToastItem[]>([]);
  let nextId = 1;

  function push(message: string, variant: ToastItem["variant"] = "info") {
    const id = nextId++;
    items.value.push({ id, message, variant });
    setTimeout(() => {
      dismiss(id);
    }, 3500);
  }

  function dismiss(id: number) {
    items.value = items.value.filter((t) => t.id !== id);
  }

  return { items, push, dismiss };
});
