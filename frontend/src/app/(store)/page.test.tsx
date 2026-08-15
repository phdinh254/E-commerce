import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import HomePage from "./page";
import { useCategories } from "@/lib/hooks/use-categories";
import { useHomeProducts } from "@/lib/hooks/use-home-products";
import type { Category, CatalogProduct } from "@/types/catalog";

vi.mock("@/lib/hooks/use-categories");
vi.mock("@/lib/hooks/use-home-products");

function buildCategory(overrides: Partial<Category> = {}): Category {
  return {
    id: "cat-1",
    parentId: null,
    name: "Áo thun",
    slug: "ao-thun",
    description: "Áo thun nam các loại",
    imageUrl: null,
    displayOrder: 0,
    isActive: true,
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    ...overrides,
  };
}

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
    isFeatured: true,
    category: { id: "cat-1", name: "Áo thun", slug: "ao-thun" },
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function renderHomePage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <NextIntlClientProvider locale="vi" messages={{}}>
      <QueryClientProvider client={queryClient}>
        <HomePage />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("HomePage", () => {
  it("renders a category tile for each leaf category and a card for each product", () => {
    vi.mocked(useCategories).mockReturnValue({
      data: [buildCategory({ id: "1", slug: "ao-thun", name: "Áo thun" }), buildCategory({ id: "2", slug: "quan-jean", name: "Quần jean", displayOrder: 1 })],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useCategories>);
    vi.mocked(useHomeProducts).mockReturnValue({
      // category: null on both — CatalogProductCard renders product.category.name
      // as its own text label, and buildProduct's default category name
      // ("Áo thun") would otherwise collide with the leaf-category tile's
      // heading text above, making getByText("Áo thun") match multiple
      // elements and throw. Product names deliberately avoid every static
      // copy string in page.tsx (e.g. NOT "Sản phẩm nổi bật", which is the
      // featured section's own <h2> text) for the same exact-match reason.
      newest: [buildProduct({ id: "n1", name: "Áo thun kiểm thử A", slug: "ao-thun-kiem-thu-a", category: null })],
      featured: [buildProduct({ id: "f1", name: "Áo thun kiểm thử B", slug: "ao-thun-kiem-thu-b", category: null })],
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });

    renderHomePage();

    expect(screen.getByText("Áo thun")).toBeInTheDocument();
    expect(screen.getByText("Quần jean")).toBeInTheDocument();
    expect(screen.getByText("Áo thun kiểm thử A")).toBeInTheDocument();
    expect(screen.getByText("Áo thun kiểm thử B")).toBeInTheDocument();
  });

  it("excludes a parent category that has a child in the list", () => {
    vi.mocked(useCategories).mockReturnValue({
      data: [buildCategory({ id: "parent", slug: "thoi-trang-nam", name: "Thời trang nam" }), buildCategory({ id: "child", parentId: "parent", slug: "ao-thun", name: "Áo thun", displayOrder: 1 })],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useCategories>);
    vi.mocked(useHomeProducts).mockReturnValue({ newest: [], featured: [], isLoading: false, isError: false, refetch: vi.fn() });

    renderHomePage();

    expect(screen.queryByText("Thời trang nam")).not.toBeInTheDocument();
    expect(screen.getByText("Áo thun")).toBeInTheDocument();
  });
});
