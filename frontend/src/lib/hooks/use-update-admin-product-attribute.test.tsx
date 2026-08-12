import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adminProductAttributesApi } from "@/lib/api/admin-product-attributes";
import { queryKeys } from "@/lib/api/query-keys";
import { useUpdateAdminProductAttribute } from "./use-update-admin-product-attribute";

vi.mock("@/lib/api/admin-product-attributes", () => ({
  adminProductAttributesApi: { update: vi.fn() },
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
  id: "a1",
  name: "Xuất xứ",
  value: "Nhật Bản",
  unit: null,
  displayOrder: 0,
  isVisible: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
  resolvedLocale: "vi",
};

describe("useUpdateAdminProductAttribute", () => {
  it("sends only the intended fields to PATCH", async () => {
    vi.mocked(adminProductAttributesApi.update).mockResolvedValue(UPDATED);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useUpdateAdminProductAttribute(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        productId: "p1",
        attributeId: "a1",
        payload: { value: "Nhật Bản", isVisible: false },
      });
    });

    expect(adminProductAttributesApi.update).toHaveBeenCalledWith(
      "p1",
      "a1",
      { value: "Nhật Bản", isVisible: false },
      "vi",
    );
  });

  it("invalidates both the admin attribute list AND the public attribute list", async () => {
    vi.mocked(adminProductAttributesApi.update).mockResolvedValue(UPDATED);
    const { wrapper, client } = makeWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useUpdateAdminProductAttribute(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        productId: "p1",
        attributeId: "a1",
        payload: { value: "Nhật Bản", isVisible: false },
      });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(invalidateSpy).toHaveBeenCalledTimes(2);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.products.attributes("vi", "p1") });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.products.attributes("vi", "p1") });
  });
});
