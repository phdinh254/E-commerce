import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import type { AbstractIntlMessages } from "next-intl";
import {
  LOCALE_COOKIE_NAME,
  normalizeLocale,
  type AppLocale,
} from "@/i18n/locale";

const MESSAGE_LOADERS: Record<AppLocale, () => Promise<AbstractIntlMessages>> = {
  vi: async () => (await import("../../messages/vi.json")).default,
  en: async () => (await import("../../messages/en.json")).default,
};

export async function loadMessages(locale: AppLocale): Promise<AbstractIntlMessages> {
  return MESSAGE_LOADERS[locale]();
}

export async function createRequestConfig(rawLocale: string | null | undefined) {
  const locale = normalizeLocale(rawLocale);

  return {
    locale,
    messages: await loadMessages(locale),
  };
}

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  return createRequestConfig(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
});
