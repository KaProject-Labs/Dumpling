<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { IconDownload, IconKey, IconPalette, IconTrash, IconUserPlus } from "@tabler/icons-vue";
import { apiFetch } from "../api/client";
import { setLocale } from "../i18n";
import { useAuthStore } from "../stores/auth";
import { ACCENT_COLORS, type AccentPreset, useThemeStore } from "../stores/theme";
import { useDesktopStore, WALLPAPERS, type WallpaperPreset } from "../stores/desktop";
import { useToastStore } from "../stores/toast";

interface PanelUser {
  id: number;
  username: string;
  role: "admin" | "operator";
  created_at: string;
}

const { t } = useI18n();
const auth = useAuthStore();
const desktop = useDesktopStore();
const theme = useThemeStore();
const toast = useToastStore();

const panelTitle = ref("DumplingPanel");
const defaultLocale = ref<"en" | "id">("en");
const telemetryIntervalSec = ref(2);

const currentPassword = ref("");
const newPassword = ref("");

const users = ref<PanelUser[]>([]);
const newUsername = ref("");
const newUserPassword = ref("");
const newUserRole = ref<"admin" | "operator">("operator");

async function loadSettings() {
  try {
    const res = await apiFetch<{
      settings: {
        panelTitle: string;
        defaultLocale: "en" | "id";
        telemetryIntervalSec: number;
      };
      users: PanelUser[];
    }>("/api/settings");
    panelTitle.value = res.settings.panelTitle;
    defaultLocale.value = res.settings.defaultLocale;
    telemetryIntervalSec.value = res.settings.telemetryIntervalSec;
    users.value = res.users;
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function saveGeneral() {
  try {
    await apiFetch("/api/settings", {
      method: "PUT",
      body: JSON.stringify({
        panelTitle: panelTitle.value,
        defaultLocale: defaultLocale.value,
        telemetryIntervalSec: Number(telemetryIntervalSec.value),
      }),
    });
    setLocale(defaultLocale.value);
    toast.push(t("common.success"), "success");
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function updatePassword() {
  try {
    await apiFetch("/api/settings/password", {
      method: "POST",
      body: JSON.stringify({
        currentPassword: currentPassword.value,
        newPassword: newPassword.value,
      }),
    });
    currentPassword.value = "";
    newPassword.value = "";
    toast.push(t("common.success"), "success");
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function createUser() {
  try {
    await apiFetch("/api/settings/users", {
      method: "POST",
      body: JSON.stringify({
        username: newUsername.value,
        password: newUserPassword.value,
        role: newUserRole.value,
      }),
    });
    newUsername.value = "";
    newUserPassword.value = "";
    await loadSettings();
    toast.push(t("common.success"), "success");
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function removeUser(u: PanelUser) {
  if (!confirm(`Delete user "${u.username}"?`)) return;
  try {
    await apiFetch(`/api/settings/users/${u.id}`, { method: "DELETE" });
    await loadSettings();
    toast.push(t("common.success"), "success");
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

onMounted(loadSettings);
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-3">
      <h2 class="page-title">{{ t("settings.title") }}</h2>
      <div class="text-secondary small">{{ t("settings.subtitle") }}</div>
    </div>

    <div class="row row-cards">
      <!-- General Preferences -->
      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">
            <h3 class="card-title">{{ t("settings.general") }}</h3>
          </div>
          <div class="card-body">
            <div class="mb-3">
              <label class="form-label">{{ t("settings.panelTitle") }}</label>
              <input v-model="panelTitle" type="text" class="form-control" />
            </div>
            <div class="mb-3">
              <label class="form-label">{{ t("settings.defaultLocale") }}</label>
              <select v-model="defaultLocale" class="form-select">
                <option value="en">English (EN)</option>
                <option value="id">Bahasa Indonesia (ID)</option>
              </select>
            </div>
            <div class="mb-3">
              <label class="form-label">{{ t("settings.telemetryInterval") }}</label>
              <input
                v-model.number="telemetryIntervalSec"
                type="number"
                min="1"
                max="30"
                class="form-control"
              />
            </div>
            <button type="button" class="btn btn-primary" @click="saveGeneral">
              {{ t("settings.saveGeneral") }}
            </button>
          </div>
        </div>
      </div>

      <!-- UI Appearance & Theme -->
      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">
            <h3 class="card-title d-flex align-items-center gap-2">
              <IconPalette :size="18" />
              UI Appearance &amp; Theme
            </h3>
          </div>
          <div class="card-body">
            <div class="mb-3">
              <label class="form-label">Color Mode</label>
              <div class="btn-group w-100">
                <button
                  type="button"
                  class="btn"
                  :class="theme.mode === 'light' ? 'btn-primary' : 'btn-outline-secondary'"
                  @click="theme.mode = 'light'"
                >
                  Light
                </button>
                <button
                  type="button"
                  class="btn"
                  :class="theme.mode === 'dark' ? 'btn-primary' : 'btn-outline-secondary'"
                  @click="theme.mode = 'dark'"
                >
                  Dark
                </button>
              </div>
            </div>

            <div class="mb-3">
              <label class="form-label">Accent Color</label>
              <div class="d-flex flex-wrap gap-2">
                <button
                  v-for="(val, key) in ACCENT_COLORS"
                  :key="key"
                  type="button"
                  class="btn btn-sm d-flex align-items-center gap-2"
                  :class="theme.accent === key ? 'btn-dark' : 'btn-outline-secondary'"
                  @click="theme.setAccent(key as AccentPreset)"
                >
                  <span
                    class="rounded-circle d-inline-block"
                    :style="{ width: '12px', height: '12px', backgroundColor: val.hex }"
                  ></span>
                  <span class="text-capitalize">{{ key }}</span>
                </button>
              </div>
            </div>

            <label class="form-check form-switch mt-3">
              <input v-model="theme.compactMode" class="form-check-input" type="checkbox" />
              <span class="form-check-label">Compact Density Mode</span>
            </label>

            <div class="border-top pt-3 mt-3">
              <label class="form-label">Desktop Environment Style</label>
              <div class="btn-group w-100 mb-2">
                <button
                  type="button"
                  class="btn btn-sm"
                  :class="desktop.desktopStyle === 'kstyle' ? 'btn-primary' : 'btn-outline-secondary'"
                  @click="desktop.setDesktopStyle('kstyle')"
                >
                  K-Style (KDE Plasma)
                </button>
                <button
                  type="button"
                  class="btn btn-sm"
                  :class="desktop.desktopStyle === 'mac' ? 'btn-primary' : 'btn-outline-secondary'"
                  @click="desktop.setDesktopStyle('mac')"
                >
                  Mac-Style (macOS)
                </button>
              </div>
              <label class="form-label mt-2">Desktop Wallpaper</label>
              <select v-model="desktop.wallpaper" class="form-select form-select-sm mb-2">
                <option v-for="(wp, key) in WALLPAPERS" :key="key" :value="key as WallpaperPreset">
                  {{ wp.label }}
                </option>
              </select>

              <div class="d-flex flex-wrap gap-3 mt-2">
                <label class="form-check form-switch mb-0">
                  <input v-model="desktop.showSystemWidget" class="form-check-input" type="checkbox" />
                  <span class="form-check-label small">System Monitor Widget</span>
                </label>
                <label class="form-check form-switch mb-0">
                  <input v-model="desktop.showNotesWidget" class="form-check-input" type="checkbox" />
                  <span class="form-check-label small">Sticky Notes Widget</span>
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Change Password -->
      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">
            <h3 class="card-title d-flex align-items-center gap-2">
              <IconKey :size="18" />
              {{ t("settings.passwordTitle") }}
            </h3>
          </div>
          <div class="card-body">
            <div class="mb-3">
              <label class="form-label">{{ t("settings.currentPassword") }}</label>
              <input v-model="currentPassword" type="password" class="form-control" />
            </div>
            <div class="mb-3">
              <label class="form-label">{{ t("settings.newPassword") }}</label>
              <input v-model="newPassword" type="password" class="form-control" minlength="8" />
              <div class="form-hint">Minimum 8 characters (Argon2id hashed)</div>
            </div>
            <button
              type="button"
              class="btn btn-warning"
              :disabled="!currentPassword || newPassword.length < 8"
              @click="updatePassword"
            >
              {{ t("settings.updatePassword") }}
            </button>
          </div>
        </div>
      </div>

      <!-- Database Backup -->
      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">
            <h3 class="card-title">{{ t("settings.dbBackupTitle") }}</h3>
          </div>
          <div class="card-body d-flex flex-column justify-content-between">
            <p class="text-secondary">
              Export the internal DumplingPanel SQLite database (users, bowls, settings, and audit logs)
              as a single portable <code>.db</code> file.
            </p>
            <div>
              <a href="/api/settings/db-backup" class="btn btn-outline-primary">
                <IconDownload :size="16" class="me-1" />
                {{ t("settings.downloadDb") }}
              </a>
            </div>
          </div>
        </div>
      </div>

      <!-- Panel Users -->
      <div class="col-12">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">{{ t("settings.usersTitle") }}</h3>
          </div>
          <div class="card-body border-bottom" v-if="auth.user?.role === 'admin'">
            <div class="row g-2 align-items-end">
              <div class="col-md-3">
                <label class="form-label">{{ t("auth.username") }}</label>
                <input v-model="newUsername" type="text" class="form-control" placeholder="operator1" />
              </div>
              <div class="col-md-4">
                <label class="form-label">{{ t("auth.password") }}</label>
                <input v-model="newUserPassword" type="password" class="form-control" placeholder="Min 8 chars" />
              </div>
              <div class="col-md-3">
                <label class="form-label">{{ t("settings.role") }}</label>
                <select v-model="newUserRole" class="form-select">
                  <option value="operator">operator</option>
                  <option value="admin">admin</option>
                </select>
              </div>
              <div class="col-md-2">
                <button
                  type="button"
                  class="btn btn-success w-100"
                  :disabled="newUsername.length < 3 || newUserPassword.length < 8"
                  @click="createUser"
                >
                  <IconUserPlus :size="16" class="me-1" />
                  {{ t("settings.addUser") }}
                </button>
              </div>
            </div>
          </div>

          <div class="table-responsive">
            <table class="table table-vcenter card-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>{{ t("auth.username") }}</th>
                  <th>{{ t("settings.role") }}</th>
                  <th>Created</th>
                  <th class="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="u in users" :key="u.id">
                  <td>{{ u.id }}</td>
                  <td class="fw-bold">{{ u.username }}</td>
                  <td>
                    <span class="badge" :class="u.role === 'admin' ? 'bg-purple-lt' : 'bg-azure-lt'">
                      {{ u.role }}
                    </span>
                  </td>
                  <td class="text-secondary small">{{ u.created_at }}</td>
                  <td class="text-end">
                    <button
                      v-if="auth.user?.role === 'admin' && u.id !== auth.user?.id"
                      type="button"
                      class="btn btn-sm btn-outline-danger"
                      @click="removeUser(u)"
                    >
                      <IconTrash :size="15" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
