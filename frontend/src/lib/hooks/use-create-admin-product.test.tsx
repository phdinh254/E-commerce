import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adminProductsApi } from "@/lib/api/admin-products";
import { queryKeys } from "@/lib/api/query-keys";
import { useCreateAdminProduct } from "./use-create-admin-product";

vi.mock("@/lib/api/admin-products", () => ({ adminProductsApi: { create: vi.fn() } }));
vi.mock("next-intl", () => ({ useLocale: () => "vi" }));

beforeEach(() => {
  vi.clearAllMocks();
});

function makeWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }
  return { wrapper, client };
}

const CREATED = {
  id: "p1",
  name: "Áo",
  slug: "ao",
  sku: "SKU1",
  shortDescription: null,
  description: null,
  price: 1000,
  thumbnailUrl: null,
  isActive: true,
  isFeatured: false,
  featuredOrder: 0,
  category: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  resolvedLocale: "vi",
};

describe("useCreateAdminProduct", () => {
  it("invalidates admin products, dashboard metrics, and public products caches on success", async () => {
    vi.mocked(adminProductsApi.create).mockResolvedValue(CREATED);
    const { wrapper, client } = makeWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useCreateAdminProduct(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ name: "Áo", sku: "SKU1", price: 1000, categoryId: "c1" });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.products.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.dashboardMetrics });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.products.all });
  });

  it("sends exactly the given payload, nothing more", async () => {
    vi.mocked(adminProductsApi.create).mockResolvedValue(CREATED);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useCreateAdminProduct(), { wrapper });
    const payload = { name: "Áo", sku: "SKU1", price: 1000, categoryId: "c1" };

    await act(async () => {
      await result.current.mutateAsync(payload);
    });

    expect(adminProductsApi.create).toHaveBeenCalledWith(payload, "vi");
  });
});
