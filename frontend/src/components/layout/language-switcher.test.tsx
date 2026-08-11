import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  LanguageSwitcher,
  serializeLocaleCookie,
} from "@/components/layout/language-switcher";
import { LOCALE_COOKIE_MAX_AGE } from "@/i18n/locale";

const { refresh, push, replace, useLocaleMock } = vi.hoisted(() => ({
  refresh: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  useLocaleMock: vi.fn(() => "vi"),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push, replace }),
}));
vi.mock("next-intl", () => ({
  useLocale: useLocaleMock,
  useTranslations: () => (key: string) => ({
    label: "Language",
    vietnamese: "Tiếng Việt",
    english: "English",
    updating: "Changing language...",
  })[key] ?? key,
}));

beforeEach(() => {
  vi.clearAllMocks();
  useLocaleMock.mockReturnValue("vi");
});

describe("LanguageSwitcher", () => {
  it("shows the current vi/en provider locale", () => {
    const { rerender } = render(<LanguageSwitcher />);
    expect(screen.getByRole("combobox", { name: "Language" })).toHaveValue("vi");

    useLocaleMock.mockReturnValue("en");
    rerender(<LanguageSwitcher />);
    expect(screen.getByRole("combobox", { name: "Language" })).toHaveValue("en");
  });

  it("writes the allowlisted cookie and refreshes without navigating", () => {
    const cookieSetter = vi.spyOn(Document.prototype, "cookie", "set");
    render(<LanguageSwitcher />);

    fireEvent.change(screen.getByRole("combobox", { name: "Language" }), {
      target: { value: "en" },
    });

    expect(cookieSetter).toHaveBeenCalledWith(
      `NEXT_LOCALE=en; Path=/; SameSite=Lax; Max-Age=${LOCALE_COOKIE_MAX_AGE}`,
    );
    expect(refresh).toHaveBeenCalledOnce();
    expect(push).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("ignores unsupported and already-current selections", () => {
    const cookieSetter = vi.spyOn(Document.prototype, "cookie", "set");
    render(<LanguageSwitcher />);
    const select = screen.getByRole("combobox", { name: "Language" });

    fireEvent.change(select, { target: { value: "fr" } });
    fireEvent.change(select, { target: { value: "vi" } });

    expect(cookieSetter).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("serializes production-safe attributes without HttpOnly or unrelated data", () => {
    const cookie = serializeLocaleCookie("en", true);
    expect(cookie).toBe(
      `NEXT_LOCALE=en; Path=/; SameSite=Lax; Max-Age=${LOCALE_COOKIE_MAX_AGE}; Secure`,
    );
    expect(cookie).not.toContain("HttpOnly");
    expect(cookie).not.toContain("redirect");
  });
});
