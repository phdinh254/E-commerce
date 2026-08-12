import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adminProductAttributesApi } from "@/lib/api/admin-product-attributes";
import { queryKeys } from "@/lib/api/query-keys";
import { useDeleteAdminProductAttribute } from "./use-delete-admin-product-attribute";

vi.mock("@/lib/api/admin-product-attributes", () => ({
  adminProductAttributesApi: { remove: vi.fn() },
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

describe("useDeleteAdminProductAttribute", () => {
  it("calls DELETE with productId/attributeId", async () => {
    vi.mocked(adminProductAttributesApi.remove).mockResolvedValue(undefined);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useDeleteAdminProductAttribute(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ productId: "p1", attributeId: "a1" });
    });

    expect(adminProductAttributesApi.remove).toHaveBeenCalledWith("p1", "a1");
  });

  it("invalidates both the admin attribute list AND the public attribute list — a visible attribute's removal changes what the public product page shows", async () => {
    vi.mocked(adminProductAttributesApi.remove).mockResolvedValue(undefined);
    const { wrapper, client } = makeWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useDeleteAdminProductAttribute(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ productId: "p1", attributeId: "a1" });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(invalidateSpy).toHaveBeenCalledTimes(2);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.products.attributes("vi", "p1") });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.products.attributes("vi", "p1") });
  });
});
