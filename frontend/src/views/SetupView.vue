<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { useAuthStore } from "../stores/auth";

const { t } = useI18n();
const router = useRouter();
const auth = useAuthStore();

const username = ref("admin");
const password = ref("");
const confirmPassword = ref("");
const errorMsg = ref("");
const submitting = ref(false);

async function submitSetup() {
  errorMsg.value = "";
  if (password.value !== confirmPassword.value) {
    errorMsg.value = t("auth.passwordMismatch");
    return;
  }
  submitting.value = true;
  try {
    await auth.setupAdmin(username.value, password.value);
    await router.push({ name: "dashboard" });
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : t("common.error");
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="page page-center min-vh-100">
    <div class="container container-tight py-4">
      <div class="text-center mb-4">
        <span style="font-size: 2.5rem">🥟</span>
        <h1 class="h2 mt-2">{{ t("app.name") }}</h1>
      </div>
      <form class="card card-md" @submit.prevent="submitSetup">
        <div class="card-body">
          <h2 class="card-title text-center mb-1">{{ t("auth.setupTitle") }}</h2>
          <p class="text-secondary text-center small mb-4">{{ t("auth.setupSubtitle") }}</p>

          <div v-if="errorMsg" class="alert alert-danger">{{ errorMsg }}</div>

          <div class="mb-3">
            <label class="form-label">{{ t("auth.username") }}</label>
            <input v-model="username" type="text" class="form-control" required minlength="3" />
          </div>
          <div class="mb-3">
            <label class="form-label">{{ t("auth.password") }}</label>
            <input v-model="password" type="password" class="form-control" required minlength="8" />
          </div>
          <div class="mb-4">
            <label class="form-label">{{ t("auth.confirmPassword") }}</label>
            <input v-model="confirmPassword" type="password" class="form-control" required minlength="8" />
          </div>
          <button type="submit" class="btn btn-primary w-100" :disabled="submitting">
            {{ t("auth.createAdmin") }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
