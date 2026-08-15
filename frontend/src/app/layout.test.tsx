import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

const { getLocaleMock, getMessagesMock } = vi.hoisted(() => ({
  getLocaleMock: vi.fn(),
  getMessagesMock: vi.fn(),
}));

vi.mock("next/font/google", () => ({
  Fraunces: () => ({ variable: "font-fraunces" }),
  Geist: () => ({ variable: "font-sans" }),
  Geist_Mono: () => ({ variable: "font-mono" }),
}));

vi.mock("next-intl/server", () => ({
  getLocale: getLocaleMock,
  getMessages: getMessagesMock,
}));

vi.mock("@/components/providers/app-providers", () => ({
  AppProviders: ({ children }: { children: React.ReactNode }) => children,
}));

import { NextIntlClientProvider } from "next-intl";
import RootLayout from "@/app/layout";

describe("RootLayout i18n boundary", () => {
  it("keeps the root as a Server Component and passes one request locale to html and the client provider", async () => {
    const messages = { Common: { retry: "Try again" } };
    getLocaleMock.mockResolvedValue("en");
    getMessagesMock.mockResolvedValue(messages);

    const html = (await RootLayout({ children: <main>Content</main> })) as ReactElement<{
      lang: string;
      children: ReactElement<{ children: ReactElement<{ locale: string; messages: unknown; children: ReactElement }> }>;
    }>;
    const body = html.props.children;
    const intlProvider = body.props.children;
    const appProviders = intlProvider.props.children as ReactElement<{
      children: ReactElement;
    }>;

    expect(html.type).toBe("html");
    expect(html.props.lang).toBe("en");
    expect(intlProvider.type).toBe(NextIntlClientProvider);
    expect(intlProvider.props.locale).toBe("en");
    expect(intlProvider.props.messages).toBe(messages);
    expect(appProviders.props.children.type).toBe("main");
    expect(getLocaleMock).toHaveBeenCalledOnce();
    expect(getMessagesMock).toHaveBeenCalledOnce();
  });
});
