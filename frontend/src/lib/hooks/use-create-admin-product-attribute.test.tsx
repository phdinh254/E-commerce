import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adminProductAttributesApi } from "@/lib/api/admin-product-attributes";
import { queryKeys } from "@/lib/api/query-keys";
import { useCreateAdminProductAttribute } from "./use-create-admin-product-attribute";

vi.mock("@/lib/api/admin-product-attributes", () => ({
  adminProductAttributesApi: { create: vi.fn() },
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
  id: "a1",
  name: "Xuất xứ",
  value: "Việt Nam",
  unit: null,
  displayOrder: 0,
  isVisible: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  resolvedLocale: "vi",
};

describe("useCreateAdminProductAttribute", () => {
  it("sends exactly the allowlisted payload fields, never id/createdAt/updatedAt/resolvedLocale", async () => {
    vi.mocked(adminProductAttributesApi.create).mockResolvedValue(CREATED);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useCreateAdminProductAttribute(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        productId: "p1",
        payload: { name: "Xuất xứ", value: "Việt Nam" },
      });
    });

    expect(adminProductAttributesApi.create).toHaveBeenCalledWith(
      "p1",
      { name: "Xuất xứ", value: "Việt Nam" },
      "vi",
    );
  });

  it("invalidates both the admin attribute list AND the public attribute list, because a visible attribute affects the public product page", async () => {
    vi.mocked(adminProductAttributesApi.create).mockResolvedValue(CREATED);
    const { wrapper, client } = makeWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useCreateAdminProductAttribute(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        productId: "p1",
        payload: { name: "Xuất xứ", value: "Việt Nam" },
      });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(invalidateSpy).toHaveBeenCalledTimes(2);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.products.attributes("vi", "p1") });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.products.attributes("vi", "p1") });
  });
});
