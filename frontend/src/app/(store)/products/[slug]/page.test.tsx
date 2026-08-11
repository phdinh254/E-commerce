import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const state = { locale: "vi" };
  const messages: Record<string, Record<string, string>> = {
    vi: {
      "Product.metadataNotFoundTitle": "Không tìm thấy sản phẩm",
      "Product.metadataFallbackTitle": "Sản phẩm",
    },
    en: {
      "Product.metadataNotFoundTitle": "Product not found",
      "Product.metadataFallbackTitle": "Product",
    },
  };
  return {
    state,
    getLocale: vi.fn(async () => state.locale),
    getTranslations: vi.fn(async (namespace: string) =>
      (key: string) => messages[state.locale][`${namespace}.${key}`] ?? key,
    ),
    getBySlug: vi.fn(),
  };
});

vi.mock("next-intl/server", () => ({
  getLocale: mocks.getLocale,
  getTranslations: mocks.getTranslations,
}));
vi.mock("@/lib/api/products", () => ({ productsApi: { getBySlug: mocks.getBySlug } }));
vi.mock("axios", async (importOriginal) => {
  const actual = await importOriginal<typeof import("axios")>();
  return {
    ...actual,
    isAxiosError: (error: unknown) =>
      Boolean(error && typeof error === "object" && "isAxiosError" in error),
  };
});

import { generateMetadata } from "./page";

describe("product metadata i18n", () => {
  beforeEach(() => {
    mocks.state.locale = "vi";
    vi.clearAllMocks();
  });

  it("requests localized business content and keeps the backend fields verbatim", async () => {
    mocks.state.locale = "en";
    mocks.getBySlug.mockResolvedValue({
      name: "Tên sản phẩm do API trả về",
      shortDescription: "Mô tả do API trả về",
      description: "Fallback API",
    });

    await expect(generateMetadata({ params: Promise.resolve({ slug: "stable-slug" }) })).resolves.toEqual({
      title: "Tên sản phẩm do API trả về",
      description: "Mô tả do API trả về",
    });
    expect(mocks.getBySlug).toHaveBeenCalledWith("stable-slug", "en");
    expect(mocks.getTranslations).toHaveBeenCalledWith("Product");
  });

  it("uses the localized not-found title for a 404", async () => {
    mocks.state.locale = "en";
    mocks.getBySlug.mockRejectedValue({ isAxiosError: true, response: { status: 404 } });

    await expect(generateMetadata({ params: Promise.resolve({ slug: "missing" }) })).resolves.toEqual({
      title: "Product not found",
    });
  });

  it("uses the localized generic fallback for a transient API failure", async () => {
    mocks.state.locale = "en";
    mocks.getBySlug.mockRejectedValue(new Error("offline"));

    await expect(generateMetadata({ params: Promise.resolve({ slug: "stable-slug" }) })).resolves.toEqual({
      title: "Product",
    });
  });
});
