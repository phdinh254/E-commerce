import { beforeEach, describe, expect, it, vi } from "vitest";
import { LOCALE_COOKIE_NAME } from "@/i18n/locale";

const { cookiesMock } = vi.hoisted(() => ({
  cookiesMock: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: cookiesMock,
}));

vi.mock("next-intl/server", () => ({
  getRequestConfig: (factory: unknown) => factory,
}));

import requestConfig, { createRequestConfig, loadMessages } from "@/i18n/request";

describe("next-intl request configuration", () => {
  beforeEach(() => {
    cookiesMock.mockReset();
  });

  it("loads messages through the canonical locale allowlist", async () => {
    await expect(loadMessages("vi")).resolves.toMatchObject({
      LanguageSwitcher: { label: "Ngôn ngữ" },
    });
    await expect(loadMessages("en")).resolves.toMatchObject({
      LanguageSwitcher: { label: "Language" },
    });
  });

  it("normalizes an unsupported raw value before selecting messages", async () => {
    const config = await createRequestConfig("../../en.json");
    expect(config.locale).toBe("vi");
    expect(config.messages.Catalog).toMatchObject({ title: "Tất cả sản phẩm" });
  });

  it("awaits cookies(), reads NEXT_LOCALE, and returns the matching request messages", async () => {
    const get = vi.fn().mockReturnValue({ value: "EN-gb" });
    cookiesMock.mockResolvedValue({ get });

    const config = await requestConfig({
      requestLocale: Promise.resolve(undefined),
    });

    expect(cookiesMock).toHaveBeenCalledOnce();
    expect(get).toHaveBeenCalledWith(LOCALE_COOKIE_NAME);
    expect(config.locale).toBe("en");
    expect(config.messages).toMatchObject({
      Catalog: { title: "All products" },
    });
  });

  it("falls back to Vietnamese when the locale cookie is absent", async () => {
    cookiesMock.mockResolvedValue({ get: vi.fn().mockReturnValue(undefined) });

    const config = await requestConfig({
      requestLocale: Promise.resolve(undefined),
    });

    expect(config.locale).toBe("vi");
    expect(config.messages).toMatchObject({
      Catalog: { title: "Tất cả sản phẩm" },
    });
  });
});
