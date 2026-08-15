import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { CatalogProductGrid } from "./catalog-product-grid";
import type { CatalogProduct } from "@/types/catalog";

function buildProduct(overrides: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    id: "prod-1",
    name: "Áo thun basic đen",
    slug: "ao-thun-basic-den",
    sku: "TSHIRT-BASIC-BLACK",
    shortDescription: null,
    description: null,
    price: 150000,
    thumbnailUrl: null,
    isActive: true,
    isFeatured: false,
    category: { id: "cat-1", name: "Áo thun", slug: "ao-thun" },
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("CatalogProductGrid", () => {
  it("renders one card per product", () => {
    const products = [buildProduct({ id: "a", name: "Áo A", slug: "ao-a" }), buildProduct({ id: "b", name: "Áo B", slug: "ao-b" })];
    render(<CatalogProductGrid products={products} />);
    expect(screen.getByText("Áo A")).toBeInTheDocument();
    expect(screen.getByText("Áo B")).toBeInTheDocument();
  });
});
