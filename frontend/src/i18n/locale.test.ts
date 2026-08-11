import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOCALE,
  isSupportedLocale,
  normalizeLocale,
  SUPPORTED_LOCALES,
} from "@/i18n/locale";

describe("locale configuration", () => {
  it("uses Vietnamese as the default and exposes one typed supported-locale list", () => {
    expect(DEFAULT_LOCALE).toBe("vi");
    expect(SUPPORTED_LOCALES).toEqual(["vi", "en"]);
  });

  it.each([
    ["vi", "vi"],
    ["VI", "vi"],
    ["vi-VN", "vi"],
    ["Vi-vN", "vi"],
    ["en", "en"],
    ["EN", "en"],
    ["en-US", "en"],
    ["en-GB", "en"],
    [" En-gB ", "en"],
  ] as const)("normalizes %s to %s", (input, expected) => {
    expect(normalizeLocale(input)).toBe(expected);
  });

  it.each([undefined, null, "", " ", "fr", "vi-US", "en-AU", "../en", "en_US"])(
    "falls back for unsupported or malformed value %s",
    (input) => {
      expect(normalizeLocale(input)).toBe(DEFAULT_LOCALE);
    },
  );

  it("only accepts canonical supported locale values", () => {
    expect(isSupportedLocale("vi")).toBe(true);
    expect(isSupportedLocale("en")).toBe(true);
    expect(isSupportedLocale("EN")).toBe(false);
    expect(isSupportedLocale("en-US")).toBe(false);
    expect(isSupportedLocale(null)).toBe(false);
  });
});
