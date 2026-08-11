export const SUPPORTED_LOCALES = ["vi", "en"] as const;

export type AppLocale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: AppLocale = "vi";

export const LOCALE_COOKIE_NAME = "NEXT_LOCALE";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
export const LOCALE_COOKIE_PATH = "/";
export const LOCALE_COOKIE_SAME_SITE = "lax" as const;

const NORMALIZED_LOCALES: Readonly<Record<string, AppLocale>> = {
  vi: "vi",
  "vi-vn": "vi",
  en: "en",
  "en-us": "en",
  "en-gb": "en",
};

export function isSupportedLocale(value: unknown): value is AppLocale {
  return typeof value === "string" && SUPPORTED_LOCALES.includes(value as AppLocale);
}

export function normalizeLocale(value: string | null | undefined): AppLocale {
  if (typeof value !== "string") return DEFAULT_LOCALE;

  return NORMALIZED_LOCALES[value.trim().toLowerCase()] ?? DEFAULT_LOCALE;
}
