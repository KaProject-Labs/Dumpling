/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */

import { defineStore } from "pinia";
import { ref } from "vue";
import { apiFetch } from "../api/client";

export interface AuthUser {
  id: number;
  username: string;
  role: "admin" | "operator";
}

export const useAuthStore = defineStore("auth", () => {
  const user = ref<AuthUser | null>(null);
  const needsSetup = ref<boolean>(false);
  const initialized = ref<boolean>(false);

  async function checkStatus(): Promise<void> {
    const status = await apiFetch<{ needsSetup: boolean }>("/api/auth/status");
    needsSetup.value = status.needsSetup;
    if (!status.needsSetup) {
      try {
        const me = await apiFetch<{ user: AuthUser }>("/api/auth/me");
        user.value = me.user;
      } catch {
        user.value = null;
      }
    }
    initialized.value = true;
  }

  async function setupAdmin(username: string, password: string): Promise<void> {
    const res = await apiFetch<{ user: AuthUser }>("/api/auth/setup", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    user.value = res.user;
    needsSetup.value = false;
  }

  async function login(username: string, password: string): Promise<void> {
    const res = await apiFetch<{ user: AuthUser }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    user.value = res.user;
  }

  async function logout(): Promise<void> {
    await apiFetch("/api/auth/logout", { method: "POST" });
    user.value = null;
  }

  return { user, needsSetup, initialized, checkStatus, setupAdmin, login, logout };
});
