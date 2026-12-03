/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */

import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { apiFetch } from "../api/client";

export type BowlType = "log_streamer" | "script_webhook" | "iframe_embed";

export interface LogStreamerConfig {
  logPath: string;
  rconHost?: string;
  rconPort?: number;
  rconPassword?: string;
  stdinTargetPm2?: string;
  defaultFilter?: string;
}

export interface ScriptActionItem {
  id: string;
  label: string;
  kind: "script" | "webhook";
  commandOrUrl: string;
  method?: "GET" | "POST";
  color?: string;
}

export interface ScriptWebhookConfig {
  actions: ScriptActionItem[];
}

export interface IframeEmbedConfig {
  url: string;
  allowFullscreen?: boolean;
  sandbox?: string;
}

export type BowlConfig =
  | LogStreamerConfig
  | ScriptWebhookConfig
  | IframeEmbedConfig;

export interface BowlDto {
  id: number;
  slug: string;
  name: string;
  description: string;
  type: BowlType;
  icon: string;
  config: BowlConfig;
  enabled: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export const useBowlsStore = defineStore("bowls", () => {
  const bowls = ref<BowlDto[]>([]);
  const loading = ref(false);

  const sidebarBowls = computed(() => bowls.value.filter((b) => b.enabled));

  async function fetchBowls(): Promise<void> {
    loading.value = true;
    try {
      const res = await apiFetch<{ bowls: BowlDto[] }>("/api/bowls");
      bowls.value = res.bowls;
    } finally {
      loading.value = false;
    }
  }

  async function createBowl(payload: {
    name: string;
    slug?: string;
    description?: string;
    type: BowlType;
    icon: string;
    config: BowlConfig;
    enabled?: boolean;
  }): Promise<BowlDto> {
    const res = await apiFetch<{ bowl: BowlDto }>("/api/bowls", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    await fetchBowls();
    return res.bowl;
  }

  async function updateBowl(
    id: number,
    payload: Partial<{
      name: string;
      description: string;
      type: BowlType;
      icon: string;
      config: BowlConfig;
      enabled: boolean;
      sortOrder: number;
    }>
  ): Promise<void> {
    await apiFetch(`/api/bowls/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    await fetchBowls();
  }

  async function deleteBowl(id: number): Promise<void> {
    await apiFetch(`/api/bowls/${id}`, { method: "DELETE" });
    await fetchBowls();
  }

  return { bowls, sidebarBowls, loading, fetchBowls, createBowl, updateBowl, deleteBowl };
});
