import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adminProductsApi } from "@/lib/api/admin-products";
import { queryKeys } from "@/lib/api/query-keys";
import { useUpdateAdminProduct } from "./use-update-admin-product";

vi.mock("@/lib/api/admin-products", () => ({ adminProductsApi: { update: vi.fn() } }));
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

const UPDATED = {
  id: "p1",
  name: "Áo mới",
  slug: "ao",
  sku: "SKU1",
  shortDescription: null,
  description: null,
  price: 2000,
  thumbnailUrl: null,
  isActive: false,
  isFeatured: false,
  featuredOrder: 0,
  category: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
  resolvedLocale: "vi",
};

describe("useUpdateAdminProduct", () => {
  it("writes the fresh product into the detail cache and invalidates list/metrics/public caches", async () => {
    vi.mocked(adminProductsApi.update).mockResolvedValue(UPDATED);
    const { wrapper, client } = makeWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useUpdateAdminProduct(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: "p1", payload: { name: "Áo mới" } });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.getQueryData(queryKeys.admin.products.detail("vi", "p1"))).toEqual(UPDATED);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.products.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.dashboardMetrics });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.products.all });
  });

  it("sends exactly the given payload to PATCH", async () => {
    vi.mocked(adminProductsApi.update).mockResolvedValue(UPDATED);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useUpdateAdminProduct(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: "p1", payload: { name: "Áo mới", slug: "ao" } });
    });

    expect(adminProductsApi.update).toHaveBeenCalledWith("p1", { name: "Áo mới", slug: "ao" }, "vi");
  });
});
