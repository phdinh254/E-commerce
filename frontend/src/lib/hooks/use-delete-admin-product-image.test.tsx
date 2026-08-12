import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adminProductImagesApi } from "@/lib/api/admin-product-images";
import { queryKeys } from "@/lib/api/query-keys";
import { useDeleteAdminProductImage } from "./use-delete-admin-product-image";

vi.mock("@/lib/api/admin-product-images", () => ({ adminProductImagesApi: { remove: vi.fn() } }));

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

describe("useDeleteAdminProductImage", () => {
  it("calls remove with productId/imageId and invalidates the correct caches on success", async () => {
    vi.mocked(adminProductImagesApi.remove).mockResolvedValue(undefined);
    const { wrapper, client } = makeWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useDeleteAdminProductImage(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ productId: "p1", imageId: "img1" });
    });

    expect(adminProductImagesApi.remove).toHaveBeenCalledWith("p1", "img1");
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.products.images("p1") });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.products.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.products.all });
  });

  it("does not invalidate caches on failure", async () => {
    vi.mocked(adminProductImagesApi.remove).mockRejectedValue(new Error("boom"));
    const { wrapper, client } = makeWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useDeleteAdminProductImage(), { wrapper });

    await act(async () => {
      await expect(result.current.mutateAsync({ productId: "p1", imageId: "img1" })).rejects.toThrow("boom");
    });

    expect(invalidateSpy).not.toHaveBeenCalled();
  });
});
