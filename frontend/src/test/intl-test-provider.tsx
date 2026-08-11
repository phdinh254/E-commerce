import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import viMessages from "../../messages/vi.json";
import enMessages from "../../messages/en.json";

export type TestLocale = "vi" | "en";

export function IntlTestProvider({
  children,
  locale = "vi",
}: {
  children: ReactNode;
  locale?: TestLocale;
}) {
  return (
    <NextIntlClientProvider locale={locale} messages={locale === "vi" ? viMessages : enMessages}>
      {children}
    </NextIntlClientProvider>
  );
}
