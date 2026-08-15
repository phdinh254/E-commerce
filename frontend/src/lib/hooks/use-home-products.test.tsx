import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { useHomeProducts } from "./use-home-products";
import { productsApi } from "@/lib/api/products";
import type { CatalogProduct, FeaturedProduct, PaginatedProducts } from "@/types/catalog";

vi.mock("@/lib/api/products", () => ({ productsApi: { list: vi.fn(), featured: vi.fn() } }));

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

function buildFeaturedProduct(overrides: Partial<FeaturedProduct> = {}): FeaturedProduct {
  return {
    id: "feat-1",
    name: "Áo thun basic đen",
    slug: "ao-thun-basic-den",
    price: 150000,
    thumbnailUrl: null,
    shortDescription: null,
    category: { id: "cat-1", name: "Áo thun", slug: "ao-thun" },
    ...overrides,
  };
}

function paginated(items: CatalogProduct[]): PaginatedProducts {
  return { items, meta: { page: 1, limit: items.length, total: items.length, totalPages: 1 } };
}

function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <NextIntlClientProvider locale="vi" messages={{}}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </NextIntlClientProvider>
  );
}

describe("useHomeProducts", () => {
  beforeEach(() => {
    vi.mocked(productsApi.list).mockReset();
    vi.mocked(productsApi.featured).mockReset();
  });

  it("returns the newest products and the featured products from the dedicated endpoint", async () => {
    const newest = [buildProduct({ id: "n1" }), buildProduct({ id: "n2" })];
    const featured = [buildFeaturedProduct({ id: "f1" }), buildFeaturedProduct({ id: "f3" })];
    vi.mocked(productsApi.list).mockResolvedValue(paginated(newest));
    vi.mocked(productsApi.featured).mockResolvedValue(featured);

    const { result } = renderHook(() => useHomeProducts(), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.newest.map((p) => p.id)).toEqual(["n1", "n2"]);
    expect(result.current.featured.map((p) => p.id)).toEqual(["f1", "f3"]);
  });

  it("reports isError when either query fails", async () => {
    // Axios-shaped with a 4xx status, not a plain Error — isRetryableError
    // treats a plain (non-Axios) error as retryable, and the hook's retry
    // option overrides the QueryClient wrapper's retry:false default, so a
    // plain Error here would trigger a real ~1000ms backoff retry and race
    // past waitFor's default timeout. Same convention already used in
    // use-product-detail.test.tsx for this exact reason.
    vi.mocked(productsApi.list).mockResolvedValue(paginated([]));
    vi.mocked(productsApi.featured).mockRejectedValue({ isAxiosError: true, response: { status: 400 } });

    const { result } = renderHook(() => useHomeProducts(), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
