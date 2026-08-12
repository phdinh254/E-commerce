import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adminProductVariantsApi } from "@/lib/api/admin-product-variants";
import { queryKeys } from "@/lib/api/query-keys";
import { useUpdateAdminProductVariant } from "./use-update-admin-product-variant";

vi.mock("@/lib/api/admin-product-variants", () => ({
  adminProductVariantsApi: { update: vi.fn() },
  adminProductOptionsApi: { list: vi.fn(), create: vi.fn(), addValue: vi.fn() },
}));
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
  id: "v1",
  sku: "TSHIRT-RED-M",
  price: 200000,
  stock: 5,
  isActive: false,
  optionValues: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
};

describe("useUpdateAdminProductVariant", () => {
  it("sends exactly {price, stock, isActive, reason} — never sku/optionValueIds", async () => {
    vi.mocked(adminProductVariantsApi.update).mockResolvedValue(UPDATED);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useUpdateAdminProductVariant(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        productId: "p1",
        variantId: "v1",
        payload: { price: 200000, stock: 5, isActive: false, reason: "Cập nhật sau kiểm kê" },
      });
    });

    expect(adminProductVariantsApi.update).toHaveBeenCalledWith(
      "p1",
      "v1",
      { price: 200000, stock: 5, isActive: false, reason: "Cập nhật sau kiểm kê" },
      "vi",
    );
  });

  it("invalidates ONLY this product's variant-list query — never admin product list/detail, dashboard metrics, or public product queries", async () => {
    vi.mocked(adminProductVariantsApi.update).mockResolvedValue(UPDATED);
    const { wrapper, client } = makeWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useUpdateAdminProductVariant(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        productId: "p1",
        variantId: "v1",
        payload: { price: 200000, stock: 5, isActive: false, reason: "Cập nhật sau kiểm kê" },
      });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.products.variants("vi", "p1") });
    expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: queryKeys.admin.products.all });
    expect(invalidateSpy).not.toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: expect.arrayContaining(["admin", "products", "detail"]) }),
    );
    expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: queryKeys.admin.dashboardMetrics });
    expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: queryKeys.products.all });
  });
});
