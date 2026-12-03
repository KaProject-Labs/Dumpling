/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */

import { defineStore } from "pinia";
import { ref, watchEffect } from "vue";

export type ThemeMode = "light" | "dark";
export type AccentPreset = "indigo" | "emerald" | "sky" | "rose" | "amber";

export const ACCENT_COLORS: Record<AccentPreset, { hex: string; soft: string }> = {
  indigo: { hex: "#6366f1", soft: "rgba(99, 102, 241, 0.14)" },
  emerald: { hex: "#10b981", soft: "rgba(16, 185, 129, 0.14)" },
  sky: { hex: "#0ea5e9", soft: "rgba(14, 165, 233, 0.14)" },
  rose: { hex: "#f43f5e", soft: "rgba(244, 63, 94, 0.14)" },
  amber: { hex: "#f59e0b", soft: "rgba(245, 158, 11, 0.14)" },
};

function detectInitialTheme(): ThemeMode {
  const saved = localStorage.getItem("dumpling_theme");
  if (saved === "dark" || saved === "light") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function detectInitialAccent(): AccentPreset {
  const saved = localStorage.getItem("dumpling_accent") as AccentPreset | null;
  if (saved && saved in ACCENT_COLORS) return saved;
  return "indigo";
}

export const useThemeStore = defineStore("theme", () => {
  const mode = ref<ThemeMode>(detectInitialTheme());
  const accent = ref<AccentPreset>(detectInitialAccent());
  const compactMode = ref<boolean>(localStorage.getItem("dumpling_compact") === "true");

  watchEffect(() => {
    document.documentElement.setAttribute("data-bs-theme", mode.value);
    localStorage.setItem("dumpling_theme", mode.value);
  });

  watchEffect(() => {
    const preset = ACCENT_COLORS[accent.value];
    document.documentElement.style.setProperty("--dp-accent", preset.hex);
    document.documentElement.style.setProperty("--dp-accent-soft", preset.soft);
    document.documentElement.style.setProperty("--tblr-primary", preset.hex);
    localStorage.setItem("dumpling_accent", accent.value);
  });

  watchEffect(() => {
    document.documentElement.classList.toggle("dp-compact", compactMode.value);
    localStorage.setItem("dumpling_compact", String(compactMode.value));
  });

  function toggle(): void {
    mode.value = mode.value === "dark" ? "light" : "dark";
  }

  function setAccent(next: AccentPreset): void {
    accent.value = next;
  }

  return { mode, accent, compactMode, toggle, setAccent };
});
