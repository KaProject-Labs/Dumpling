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

const username = ref("");
const password = ref("");
const errorMsg = ref("");
const submitting = ref(false);
const postLoginLoading = ref(false);

async function submitLogin() {
  errorMsg.value = "";
  submitting.value = true;
  try {
    await auth.login(username.value, password.value);
    postLoginLoading.value = true;
    await new Promise((resolve) => setTimeout(resolve, 900));
    await router.push({ name: "main-menu" });
  } catch {
    postLoginLoading.value = false;
    errorMsg.value = t("auth.invalidCredentials");
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="page page-center min-vh-100">
    <div v-if="postLoginLoading" class="container container-tight py-4 text-center">
      <div class="card card-md">
        <div class="card-body py-5">
          <div class="mb-3" style="font-size: 2.75rem">🥟</div>
          <div class="spinner-border text-primary mb-3" role="status"></div>
          <h3 class="mb-1">{{ t("auth.loadingMenu") }}</h3>
          <div class="text-secondary small">{{ t("app.name") }} &bull; KaProject Labs</div>
        </div>
      </div>
    </div>

    <div v-else class="container container-tight py-4">
      <div class="text-center mb-4">
        <span style="font-size: 2.5rem">🥟</span>
        <h1 class="h2 mt-2">{{ t("app.name") }}</h1>
      </div>
      <form class="card card-md" @submit.prevent="submitLogin">
        <div class="card-body">
          <h2 class="card-title text-center mb-4">{{ t("auth.loginTitle") }}</h2>

          <div v-if="errorMsg" class="alert alert-danger">{{ errorMsg }}</div>

          <div class="mb-3">
            <label class="form-label">{{ t("auth.username") }}</label>
            <input v-model="username" type="text" class="form-control" required autofocus />
          </div>
          <div class="mb-4">
            <label class="form-label">{{ t("auth.password") }}</label>
            <input v-model="password" type="password" class="form-control" required />
          </div>
          <button type="submit" class="btn btn-primary w-100" :disabled="submitting">
            {{ t("auth.signIn") }}
          </button>
        </div>
      </form>
      <div class="text-center text-secondary small mt-3">
        {{ t("app.gplNotice") }}
      </div>
    </div>
  </div>
</template>
