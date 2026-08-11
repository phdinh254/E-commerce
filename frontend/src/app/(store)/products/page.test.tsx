import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const { getTranslations } = vi.hoisted(() => {
  const messages: Record<string, string> = {
    "Catalog.metadataTitle": "Products",
    "Catalog.metadataDescription": "English catalog description",
    "Accessibility.loadingProducts": "Loading products",
  };
  return {
    getTranslations: vi.fn(async (namespace: string) =>
      (key: string) => messages[`${namespace}.${key}`] ?? key,
    ),
  };
});

vi.mock("next-intl/server", () => ({ getTranslations }));
vi.mock("@/components/catalog/catalog-page", () => ({
  CatalogPage: () => <div>catalog client</div>,
}));
vi.mock("@/components/catalog/catalog-states", () => ({
  CatalogProductGridSkeleton: () => <div>catalog skeleton</div>,
}));

import ProductsPage, { generateMetadata } from "./page";

describe("products server page i18n", () => {
  it("builds localized metadata through getTranslations", async () => {
    await expect(generateMetadata()).resolves.toEqual({
      title: "Products",
      description: "English catalog description",
    });
    expect(getTranslations).toHaveBeenCalledWith("Catalog");
  });

  it("keeps the page as an async Server Component and localizes its fallback shell", async () => {
    render(await ProductsPage());
    expect(screen.getByText("catalog client")).toBeInTheDocument();
    expect(getTranslations).toHaveBeenCalledWith("Accessibility");
  });
});
