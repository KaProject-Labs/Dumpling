<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { computed } from "vue";
import { IconMaximize, IconMinimize, IconMinus, IconX } from "@tabler/icons-vue";
import {
  BOWL_RUNNER_COMPONENT,
  findDesktopApp,
  SERVER_APP_COMPONENT,
} from "../desktop/appRegistry";
import { useDesktopStore, type DesktopWindowState } from "../stores/desktop";
import DesktopAppIcon from "./DesktopAppIcon.vue";

const props = defineProps<{
  win: DesktopWindowState;
}>();

const desktop = useDesktopStore();

const isActive = computed(() => desktop.activeWindowId === props.win.id);

const resolvedComponent = computed(() => {
  if (props.win.serverAppExec) return SERVER_APP_COMPONENT;
  if (props.win.bowlSlug) return BOWL_RUNNER_COMPONENT;
  return findDesktopApp(props.win.appId)?.component ?? null;
});

const windowStyle = computed(() => {
  if (props.win.maximized) {
    const topOffset = desktop.desktopStyle === "mac" ? 34 : 0;
    const bottomOffset = desktop.desktopStyle === "mac" ? 78 : 50;
    return {
      left: "0px",
      top: `${topOffset}px`,
      width: "100vw",
      height: `calc(100vh - ${topOffset + bottomOffset}px)`,
      zIndex: props.win.zIndex,
    };
  }
  return {
    left: `${props.win.x}px`,
    top: `${props.win.y}px`,
    width: `${props.win.width}px`,
    height: `${props.win.height}px`,
    zIndex: props.win.zIndex,
  };
});

function startDrag(e: PointerEvent) {
  if (props.win.maximized) return;
  if ((e.target as HTMLElement).closest("button")) return;
  desktop.focusWindow(props.win.id);

  const startX = e.clientX;
  const startY = e.clientY;
  const origX = props.win.x;
  const origY = props.win.y;

  function onMove(ev: PointerEvent) {
    const minTop = desktop.desktopStyle === "mac" ? 34 : 0;
    const maxX = Math.max(0, window.innerWidth - 120);
    const maxY = Math.max(minTop, window.innerHeight - 90);
    const nextX = Math.max(-props.win.width + 120, Math.min(maxX, origX + (ev.clientX - startX)));
    const nextY = Math.max(minTop, Math.min(maxY, origY + (ev.clientY - startY)));
    desktop.updateWindowRect(props.win.id, { x: nextX, y: nextY });
  }

  function onUp() {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
  }

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
}

function startResize(e: PointerEvent) {
  if (props.win.maximized) return;
  e.stopPropagation();
  desktop.focusWindow(props.win.id);

  const startX = e.clientX;
  const startY = e.clientY;
  const origW = props.win.width;
  const origH = props.win.height;

  function onMove(ev: PointerEvent) {
    const nextW = Math.max(380, origW + (ev.clientX - startX));
    const nextH = Math.max(280, origH + (ev.clientY - startY));
    desktop.updateWindowRect(props.win.id, { width: nextW, height: nextH });
  }

  function onUp() {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
  }

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
}
</script>

<template>
  <div
    v-show="!win.minimized"
    class="dp-window card shadow-lg"
    :class="{
      'dp-window-active': isActive,
      'dp-window-maximized': win.maximized,
      'dp-window-mac': desktop.desktopStyle === 'mac',
    }"
    :style="windowStyle"
    @pointerdown="desktop.focusWindow(win.id)"
  >
    <!-- Window Title Bar -->
    <div
      class="dp-window-titlebar d-flex align-items-center justify-content-between px-3 user-select-none"
      @pointerdown="startDrag"
      @dblclick="desktop.toggleMaximize(win.id)"
    >
      <!-- Mac-style traffic lights on left -->
      <div v-if="desktop.desktopStyle === 'mac'" class="d-flex align-items-center gap-2">
        <button
          type="button"
          class="dp-mac-dot dp-mac-close"
          title="Close"
          @click.stop="desktop.closeWindow(win.id)"
        ></button>
        <button
          type="button"
          class="dp-mac-dot dp-mac-min"
          title="Minimize"
          @click.stop="desktop.toggleMinimize(win.id)"
        ></button>
        <button
          type="button"
          class="dp-mac-dot dp-mac-max"
          title="Maximize"
          @click.stop="desktop.toggleMaximize(win.id)"
        ></button>
      </div>

      <!-- Title + Icon -->
      <div
        class="d-flex align-items-center gap-2 text-truncate"
        :class="desktop.desktopStyle === 'mac' ? 'mx-auto' : ''"
      >
        <DesktopAppIcon :name="win.iconName" :is-simple-icon="win.isSimpleIcon" :size="16" />
        <span class="fw-semibold small text-truncate">{{ win.title }}</span>
      </div>

      <!-- Spacer for Mac centered title -->
      <div v-if="desktop.desktopStyle === 'mac'" style="width: 52px"></div>

      <!-- K-Style controls on right -->
      <div v-else class="d-flex align-items-center gap-1">
        <button
          type="button"
          class="btn btn-icon btn-sm btn-ghost-secondary dp-win-btn"
          title="Minimize"
          @click.stop="desktop.toggleMinimize(win.id)"
        >
          <IconMinus :size="14" />
        </button>
        <button
          type="button"
          class="btn btn-icon btn-sm btn-ghost-secondary dp-win-btn"
          title="Maximize"
          @click.stop="desktop.toggleMaximize(win.id)"
        >
          <IconMinimize v-if="win.maximized" :size="14" />
          <IconMaximize v-else :size="14" />
        </button>
        <button
          type="button"
          class="btn btn-icon btn-sm btn-ghost-danger dp-win-btn"
          title="Close"
          @click.stop="desktop.closeWindow(win.id)"
        >
          <IconX :size="14" />
        </button>
      </div>
    </div>

    <!-- Window Body -->
    <div class="dp-window-body p-3">
      <component
        :is="resolvedComponent"
        v-if="resolvedComponent"
        :slug="win.bowlSlug"
        :initial-command="win.initialCommand"
        :server-app-exec="win.serverAppExec"
        :app-title="win.title"
      />
    </div>

    <!-- Bottom-right resize grip -->
    <div
      v-if="!win.maximized"
      class="dp-window-resize"
      @pointerdown="startResize"
    ></div>
  </div>
</template>
