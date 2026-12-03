<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { onErrorCaptured, onMounted, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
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
  IconLayoutGrid,
  IconLogout,
  IconMoon,
  IconNetwork,
  IconPackage,
  IconSearch,
  IconServer,
  IconSettings,
  IconShieldCheck,
  IconSun,
  IconTerminal2,
  IconWifi,
  IconWorldWww,
} from "@tabler/icons-vue";
import { setLocale, type SupportedLocale } from "../i18n";
import { useAuthStore } from "../stores/auth";
import { useBowlsStore } from "../stores/bowls";
import { useThemeStore } from "../stores/theme";
import CommandPalette from "./CommandPalette.vue";
import SimpleIcon from "./SimpleIcon.vue";

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const bowlsStore = useBowlsStore();
const theme = useThemeStore();
const cmdOpen = ref(false);
const viewError = ref("");

watch(
  () => route.fullPath,
  () => {
    viewError.value = "";
  }
);

onErrorCaptured((err) => {
  viewError.value = err instanceof Error ? err.message : "Failed to render view";
  return false;
});

function onGlobalKey(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    cmdOpen.value = !cmdOpen.value;
  }
}

onMounted(() => {
  void bowlsStore.fetchBowls();
  window.addEventListener("keydown", onGlobalKey);
});

onUnmounted(() => {
  window.removeEventListener("keydown", onGlobalKey);
});

function switchLang(lang: SupportedLocale) {
  setLocale(lang);
}

async function handleLogout() {
  await auth.logout();
  await router.push({ name: "login" });
}
</script>

<template>
  <div class="page">
    <aside class="navbar navbar-vertical navbar-expand-lg" data-bs-theme="dark">
      <div class="container-fluid">
        <button
          class="navbar-toggler"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#sidebar-menu"
        >
          <span class="navbar-toggler-icon"></span>
        </button>

        <h1 class="navbar-brand navbar-brand-autodark">
          <RouterLink to="/" class="text-decoration-none d-flex align-items-center gap-2">
            <span style="font-size: 1.45rem">🥟</span>
            <span>{{ t("app.name") }}</span>
          </RouterLink>
        </h1>

        <div class="collapse navbar-collapse" id="sidebar-menu">
          <ul class="navbar-nav pt-lg-2 pb-4">
            <li class="nav-item">
              <RouterLink class="nav-link" to="/menu" active-class="active">
                <span class="nav-link-icon"><IconLayoutGrid :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.mainMenu") }}</span>
              </RouterLink>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/" exact-active-class="active">
                <span class="nav-link-icon"><IconActivity :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.dashboard") }}</span>
              </RouterLink>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/multi-vps" active-class="active">
                <span class="nav-link-icon"><IconServer :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.multiVps") }}</span>
              </RouterLink>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/terminal" active-class="active">
                <span class="nav-link-icon"><IconTerminal2 :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.terminal") }}</span>
              </RouterLink>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link text-primary fw-semibold" to="/desktop">
                <span class="nav-link-icon"><IconDeviceDesktop :size="18" /></span>
                <span class="nav-link-title">Desktop UI</span>
              </RouterLink>
            </li>

            <li class="nav-item mt-3">
              <div class="px-3 text-uppercase text-secondary fw-bold dp-section-label">
                Server
              </div>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/processes" active-class="active">
                <span class="nav-link-icon"><IconCpu :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.processes") }}</span>
              </RouterLink>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/docker" active-class="active">
                <span class="nav-link-icon"><IconBrandDocker :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.docker") }}</span>
              </RouterLink>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/files" active-class="active">
                <span class="nav-link-icon"><IconFolder :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.files") }}</span>
              </RouterLink>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/cron" active-class="active">
                <span class="nav-link-icon"><IconClock :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.cron") }}</span>
              </RouterLink>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/databases" active-class="active">
                <span class="nav-link-icon"><IconDatabase :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.databases") }}</span>
              </RouterLink>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/backups" active-class="active">
                <span class="nav-link-icon"><IconArchive :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.backups") }}</span>
              </RouterLink>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/packages" active-class="active">
                <span class="nav-link-icon"><IconPackage :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.packages") }}</span>
              </RouterLink>
            </li>

            <li class="nav-item mt-3">
              <div class="px-3 text-uppercase text-secondary fw-bold dp-section-label">
                Network &amp; Security
              </div>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/caddy" active-class="active">
                <span class="nav-link-icon"><IconWorldWww :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.caddy") }}</span>
              </RouterLink>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/ports" active-class="active">
                <span class="nav-link-icon"><IconNetwork :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.ports") }}</span>
              </RouterLink>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/network-tools" active-class="active">
                <span class="nav-link-icon"><IconWifi :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.networkTools") }}</span>
              </RouterLink>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/ssh-keys" active-class="active">
                <span class="nav-link-icon"><IconKey :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.sshKeys") }}</span>
              </RouterLink>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/audit" active-class="active">
                <span class="nav-link-icon"><IconShieldCheck :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.audit") }}</span>
              </RouterLink>
            </li>

            <li class="nav-item mt-3">
              <div class="px-3 text-uppercase text-secondary fw-bold dp-section-label">
                {{ t("nav.bowlsSection") }}
              </div>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/bowls" active-class="active">
                <span class="nav-link-icon"><IconApps :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.bowlsManager") }}</span>
              </RouterLink>
            </li>
            <li v-for="bowl in bowlsStore.sidebarBowls" :key="bowl.id" class="nav-item">
              <RouterLink
                class="nav-link"
                :to="`/bowls/${bowl.slug}`"
                active-class="active"
              >
                <span class="nav-link-icon">
                  <SimpleIcon :name="bowl.icon" :size="18" />
                </span>
                <span class="nav-link-title text-truncate">{{ bowl.name }}</span>
              </RouterLink>
            </li>

            <li class="nav-item mt-3">
              <div class="px-3 text-uppercase text-secondary fw-bold dp-section-label">
                System
              </div>
            </li>
            <li class="nav-item">
              <RouterLink class="nav-link" to="/settings" active-class="active">
                <span class="nav-link-icon"><IconSettings :size="18" /></span>
                <span class="nav-link-title">{{ t("nav.settings") }}</span>
              </RouterLink>
            </li>
          </ul>
        </div>
      </div>
    </aside>

    <div class="page-wrapper">
      <header class="navbar navbar-expand-md d-print-none dp-glass-header sticky-top">
        <div class="container-xl">
          <div class="d-flex align-items-center gap-2">
            <button
              type="button"
              class="btn btn-outline-secondary btn-sm d-flex align-items-center gap-2"
              @click="cmdOpen = true"
            >
              <IconSearch :size="15" />
              <span class="d-none d-sm-inline">{{ t("nav.cmdPalette") }}</span>
            </button>
            <RouterLink
              to="/desktop"
              class="btn btn-primary btn-sm d-flex align-items-center gap-1"
            >
              <IconDeviceDesktop :size="15" />
              <span>Desktop UI</span>
            </RouterLink>
          </div>

          <div class="navbar-nav flex-row order-md-last align-items-center gap-2">
            <div class="btn-group btn-group-sm" role="group" aria-label="Language">
              <button
                type="button"
                class="btn"
                :class="locale === 'en' ? 'btn-primary' : 'btn-outline-secondary'"
                @click="switchLang('en')"
              >
                EN
              </button>
              <button
                type="button"
                class="btn"
                :class="locale === 'id' ? 'btn-primary' : 'btn-outline-secondary'"
                @click="switchLang('id')"
              >
                ID
              </button>
            </div>

            <button
              type="button"
              class="btn btn-icon btn-outline-secondary btn-sm"
              :title="t('common.darkMode')"
              @click="theme.toggle()"
            >
              <IconSun v-if="theme.mode === 'dark'" :size="16" />
              <IconMoon v-else :size="16" />
            </button>

            <RouterLink
              to="/settings"
              class="badge bg-primary-lt text-decoration-none d-none d-sm-inline-flex align-items-center gap-1 py-2 px-2"
            >
              <span>{{ auth.user?.username }}</span>
              <span class="text-secondary">({{ auth.user?.role }})</span>
            </RouterLink>

            <button
              type="button"
              class="btn btn-outline-danger btn-sm"
              @click="handleLogout"
            >
              <IconLogout :size="16" class="me-1" />
              <span class="d-none d-sm-inline">{{ t("nav.logout") }}</span>
            </button>
          </div>
        </div>
      </header>

      <div class="page-body">
        <div class="container-xl">
          <div v-if="viewError" class="alert alert-danger mb-3">
            {{ viewError }}
          </div>
          <RouterView v-slot="{ Component, route: currentRoute }">
            <div :key="currentRoute.fullPath" class="dp-route-enter">
              <component :is="Component" />
            </div>
          </RouterView>
        </div>
      </div>

      <footer class="footer footer-transparent d-print-none py-3">
        <div class="container-xl">
          <div class="row text-center align-items-center flex-row-reverse">
            <div class="col-lg-auto ms-lg-auto">
              <span class="text-secondary small">{{ t("app.gplNotice") }}</span>
            </div>
            <div class="col-12 col-lg-auto mt-2 mt-lg-0">
              <span class="text-secondary small d-inline-flex align-items-center gap-1">
                <SimpleIcon name="bun" :size="14" />
                DumplingPanel v1.0.0 &bull; Copyright &copy; 2026 KaProject Labs (GPL-3.0)
              </span>
            </div>
          </div>
        </div>
      </footer>
    </div>

    <CommandPalette :open="cmdOpen" @close="cmdOpen = false" />
  </div>
</template>
