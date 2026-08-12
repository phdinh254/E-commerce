import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adminProductVariantsApi } from "@/lib/api/admin-product-variants";
import { queryKeys } from "@/lib/api/query-keys";
import { useCreateAdminProductVariant } from "./use-create-admin-product-variant";

vi.mock("@/lib/api/admin-product-variants", () => ({
  adminProductVariantsApi: { create: vi.fn() },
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

const CREATED = {
  id: "v1",
  sku: "TSHIRT-RED-M",
  price: 199000,
  stock: 0,
  isActive: true,
  optionValues: [
    { optionId: "o1", optionName: "Màu sắc", valueId: "val1", value: "Đỏ" },
    { optionId: "o2", optionName: "Kích thước", valueId: "val3", value: "M" },
  ],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("useCreateAdminProductVariant", () => {
  it("sends exactly one value per option, omitting price/stock when not provided", async () => {
    vi.mocked(adminProductVariantsApi.create).mockResolvedValue(CREATED);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useCreateAdminProductVariant(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        productId: "p1",
        payload: { sku: "TSHIRT-RED-M", optionValueIds: ["val1", "val3"], isActive: true },
      });
    });

    expect(adminProductVariantsApi.create).toHaveBeenCalledWith(
      "p1",
      { sku: "TSHIRT-RED-M", optionValueIds: ["val1", "val3"], isActive: true },
      "vi",
    );
  });

  it("invalidates ONLY this product's variant-list query — never admin product list/detail, dashboard metrics, or public product queries", async () => {
    vi.mocked(adminProductVariantsApi.create).mockResolvedValue(CREATED);
    const { wrapper, client } = makeWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useCreateAdminProductVariant(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        productId: "p1",
        payload: { sku: "TSHIRT-RED-M", optionValueIds: ["val1", "val3"], isActive: true },
      });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.products.variants("vi", "p1") });
    expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: queryKeys.admin.products.all });
    expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: queryKeys.admin.dashboardMetrics });
    expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: queryKeys.products.all });
  });
});
