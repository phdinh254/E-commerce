import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const { getTranslations } = vi.hoisted(() => ({
  getTranslations: vi.fn(async () => {
    const messages: Record<string, string> = {
      metadataNotFoundTitle: "Product not found",
      notFoundDescription: "The product is unavailable.",
      backToCatalog: "Back to products",
    };
    return (key: string) => messages[key] ?? key;
  }),
}));

vi.mock("next-intl/server", () => ({ getTranslations }));

import ProductNotFound from "./not-found";

describe("product not-found route", () => {
  it("uses localized copy and keeps the catalog destination stable", async () => {
    render(await ProductNotFound());

    expect(screen.getByRole("heading", { name: "Product not found" })).toBeInTheDocument();
    expect(screen.getByText("The product is unavailable.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to products" })).toHaveAttribute("href", "/products");
    expect(getTranslations).toHaveBeenCalledWith("Product");
  });
});
