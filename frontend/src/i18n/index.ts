/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */

import { createI18n } from "vue-i18n";
import en from "./en";
import id from "./id";

export type SupportedLocale = "en" | "id";

const savedLocale = (localStorage.getItem("dumpling_locale") as SupportedLocale | null) ?? "en";

export const i18n = createI18n({
  legacy: false,
  locale: savedLocale === "id" ? "id" : "en",
  fallbackLocale: "en",
  messages: {
    en,
    id,
  },
});

export function setLocale(locale: SupportedLocale): void {
  i18n.global.locale.value = locale;
  localStorage.setItem("dumpling_locale", locale);
}
