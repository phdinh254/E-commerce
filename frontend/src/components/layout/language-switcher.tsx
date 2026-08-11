"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  isSupportedLocale,
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_COOKIE_NAME,
  LOCALE_COOKIE_PATH,
  LOCALE_COOKIE_SAME_SITE,
  normalizeLocale,
  type AppLocale,
} from "@/i18n/locale";
import { cn } from "@/lib/utils";

export function serializeLocaleCookie(locale: AppLocale, secure: boolean): string {
  return [
    `${LOCALE_COOKIE_NAME}=${locale}`,
    `Path=${LOCALE_COOKIE_PATH}`,
    `SameSite=${LOCALE_COOKIE_SAME_SITE[0].toUpperCase()}${LOCALE_COOKIE_SAME_SITE.slice(1)}`,
    `Max-Age=${LOCALE_COOKIE_MAX_AGE}`,
    secure ? "Secure" : null,
  ].filter(Boolean).join("; ");
}

export function LanguageSwitcher({ className }: { className?: string }) {
  const currentLocale = normalizeLocale(useLocale());
  const t = useTranslations("LanguageSwitcher");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function switchLocale(candidate: string) {
    if (isPending || !isSupportedLocale(candidate) || candidate === currentLocale) return;

    document.cookie = serializeLocaleCookie(candidate, process.env.NODE_ENV === "production");
    startTransition(() => {
      // Refresh the existing URL in place: pathname, query and hash remain
      // untouched, while the server locale/provider are read again.
      router.refresh();
    });
  }

  return (
    <label className={cn("flex items-center gap-2 text-sm", className)}>
      <span className="text-muted-foreground">{t("label")}</span>
      <select
        aria-label={t("label")}
        value={currentLocale}
        disabled={isPending}
        onChange={(event) => switchLocale(event.target.value)}
        className="h-10 rounded-lg border bg-card px-2 text-sm font-medium disabled:cursor-wait disabled:opacity-60"
      >
        <option value="vi">{t("vietnamese")}</option>
        <option value="en">{t("english")}</option>
      </select>
      {isPending ? <span className="sr-only" aria-live="polite">{t("updating")}</span> : null}
    </label>
  );
}
