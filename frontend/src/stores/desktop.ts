/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */

import { defineStore } from "pinia";
import { computed, ref, watchEffect } from "vue";

export type DesktopStyle = "kstyle" | "mac";
export type WallpaperPreset = "aurora" | "midnight" | "ocean" | "sunset" | "slate";

export interface DesktopWindowState {
  id: string;
  appId: string;
  title: string;
  iconName: string;
  isSimpleIcon?: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  minimized: boolean;
  maximized: boolean;
  bowlSlug?: string;
  initialCommand?: string;
  serverAppExec?: string;
}

export interface DetectedServerApp {
  name: string;
  exec: string;
  category: string;
  interactive: boolean;
}

export interface DetectedOsInfo {
  platform: string;
  hostname: string;
  osName: string;
  osSlug: string;
  detectedEnvs: string[];
  installedApps: DetectedServerApp[];
}

export const WALLPAPERS: Record<WallpaperPreset, { label: string; css: string }> = {
  aurora: {
    label: "Aurora Plasma",
    css: "radial-gradient(circle at 18% 20%, rgba(99, 102, 241, 0.42), transparent 45%), radial-gradient(circle at 82% 25%, rgba(16, 185, 129, 0.28), transparent 45%), radial-gradient(circle at 50% 85%, rgba(56, 189, 248, 0.25), transparent 50%), linear-gradient(135deg, #0b1120 0%, #1e1b4b 55%, #0f172a 100%)",
  },
  midnight: {
    label: "Midnight Carbon",
    css: "radial-gradient(circle at 75% 15%, rgba(139, 92, 246, 0.28), transparent 40%), linear-gradient(145deg, #090d16 0%, #111827 50%, #1f2937 100%)",
  },
  ocean: {
    label: "Deep Ocean",
    css: "radial-gradient(circle at 20% 80%, rgba(14, 165, 233, 0.35), transparent 45%), linear-gradient(135deg, #082f49 0%, #0f172a 60%, #064e3b 100%)",
  },
  sunset: {
    label: "Big Sur Sunset",
    css: "radial-gradient(circle at 30% 25%, rgba(244, 63, 94, 0.38), transparent 45%), radial-gradient(circle at 75% 75%, rgba(245, 158, 11, 0.32), transparent 45%), linear-gradient(135deg, #1e1b4b 0%, #4c1d95 50%, #831843 100%)",
  },
  slate: {
    label: "Minimal Slate",
    css: "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)",
  },
};

function loadSavedStyle(): DesktopStyle {
  const saved = localStorage.getItem("dumpling_desktop_style");
  return saved === "mac" ? "mac" : "kstyle";
}

function loadSavedWallpaper(): WallpaperPreset {
  const saved = localStorage.getItem("dumpling_wallpaper") as WallpaperPreset | null;
  return saved && saved in WALLPAPERS ? saved : "aurora";
}

export const useDesktopStore = defineStore("desktop", () => {
  const desktopStyle = ref<DesktopStyle>(loadSavedStyle());
  const wallpaper = ref<WallpaperPreset>(loadSavedWallpaper());
  const showSystemWidget = ref<boolean>(localStorage.getItem("dumpling_sys_widget") !== "false");
  const showNotesWidget = ref<boolean>(localStorage.getItem("dumpling_notes_widget") === "true");
  const stickyNote = ref<string>(
    localStorage.getItem("dumpling_sticky_note") ??
      "Welcome to DumplingPanel Desktop!\n• Click icons or use Start Menu / Dock\n• Drag window headers to move\n• Resize from bottom-right corner"
  );

  const windows = ref<DesktopWindowState[]>([]);
  const topZ = ref(100);
  const osInfo = ref<DetectedOsInfo | null>(null);

  watchEffect(() => {
    localStorage.setItem("dumpling_desktop_style", desktopStyle.value);
  });

  watchEffect(() => {
    localStorage.setItem("dumpling_wallpaper", wallpaper.value);
  });

  watchEffect(() => {
    localStorage.setItem("dumpling_sys_widget", String(showSystemWidget.value));
  });

  watchEffect(() => {
    localStorage.setItem("dumpling_notes_widget", String(showNotesWidget.value));
  });

  watchEffect(() => {
    localStorage.setItem("dumpling_sticky_note", stickyNote.value);
  });

  const activeWindowId = computed(() => {
    const visible = windows.value.filter((w) => !w.minimized);
    if (visible.length === 0) return null;
    return visible.reduce((a, b) => (a.zIndex >= b.zIndex ? a : b)).id;
  });

  function setDesktopStyle(style: DesktopStyle) {
    desktopStyle.value = style;
  }

  function toggleDesktopStyle() {
    desktopStyle.value = desktopStyle.value === "kstyle" ? "mac" : "kstyle";
  }

  function focusWindow(id: string) {
    const win = windows.value.find((w) => w.id === id);
    if (!win) return;
    win.minimized = false;
    topZ.value += 1;
    win.zIndex = topZ.value;
  }

  function openWindow(params: {
    id: string;
    appId: string;
    title: string;
    iconName: string;
    isSimpleIcon?: boolean;
    width?: number;
    height?: number;
    bowlSlug?: string;
    initialCommand?: string;
    serverAppExec?: string;
  }) {
    const existing = windows.value.find((w) => w.id === params.id);
    if (existing) {
      existing.title = params.title;
      focusWindow(existing.id);
      return;
    }

    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const width = Math.min(params.width ?? 960, Math.max(360, vw - 48));
    const height = Math.min(params.height ?? 620, Math.max(320, vh - 120));

    const offset = (windows.value.length % 6) * 28;
    const x = Math.max(24, Math.min(vw - width - 24, Math.round((vw - width) / 2) + offset - 40));
    const y = Math.max(44, Math.min(vh - height - 72, 56 + offset));

    topZ.value += 1;
    windows.value.push({
      id: params.id,
      appId: params.appId,
      title: params.title,
      iconName: params.iconName,
      isSimpleIcon: params.isSimpleIcon,
      x,
      y,
      width,
      height,
      zIndex: topZ.value,
      minimized: false,
      maximized: vw < 768,
      bowlSlug: params.bowlSlug,
      initialCommand: params.initialCommand,
      serverAppExec: params.serverAppExec,
    });
  }

  function closeWindow(id: string) {
    windows.value = windows.value.filter((w) => w.id !== id);
  }

  function toggleMinimize(id: string) {
    const win = windows.value.find((w) => w.id === id);
    if (!win) return;
    if (win.minimized) {
      focusWindow(id);
    } else if (activeWindowId.value === id) {
      win.minimized = true;
    } else {
      focusWindow(id);
    }
  }

  function toggleMaximize(id: string) {
    const win = windows.value.find((w) => w.id === id);
    if (!win) return;
    win.maximized = !win.maximized;
    focusWindow(id);
  }

  function minimizeAll() {
    for (const w of windows.value) {
      w.minimized = true;
    }
  }

  function updateWindowRect(
    id: string,
    rect: Partial<Pick<DesktopWindowState, "x" | "y" | "width" | "height">>
  ) {
    const win = windows.value.find((w) => w.id === id);
    if (!win) return;
    if (rect.x !== undefined) win.x = rect.x;
    if (rect.y !== undefined) win.y = rect.y;
    if (rect.width !== undefined) win.width = rect.width;
    if (rect.height !== undefined) win.height = rect.height;
  }

  return {
    desktopStyle,
    wallpaper,
    showSystemWidget,
    showNotesWidget,
    stickyNote,
    windows,
    osInfo,
    activeWindowId,
    setDesktopStyle,
    toggleDesktopStyle,
    openWindow,
    closeWindow,
    focusWindow,
    toggleMinimize,
    toggleMaximize,
    minimizeAll,
    updateWindowRect,
  };
});
