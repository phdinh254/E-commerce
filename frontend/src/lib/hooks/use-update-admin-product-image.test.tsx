import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adminProductImagesApi } from "@/lib/api/admin-product-images";
import { queryKeys } from "@/lib/api/query-keys";
import { useUpdateAdminProductImage } from "./use-update-admin-product-image";

vi.mock("@/lib/api/admin-product-images", () => ({ adminProductImagesApi: { update: vi.fn() } }));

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

describe("useUpdateAdminProductImage", () => {
  it("sends only the given altText/displayOrder payload to PATCH", async () => {
    vi.mocked(adminProductImagesApi.update).mockResolvedValue({ id: "img1" } as never);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useUpdateAdminProductImage(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ productId: "p1", imageId: "img1", payload: { altText: "New alt" } });
    });

    expect(adminProductImagesApi.update).toHaveBeenCalledWith("p1", "img1", { altText: "New alt" });
  });

  it("invalidates the image list, admin products, and public products caches on success", async () => {
    vi.mocked(adminProductImagesApi.update).mockResolvedValue({ id: "img1" } as never);
    const { wrapper, client } = makeWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useUpdateAdminProductImage(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ productId: "p1", imageId: "img1", payload: { displayOrder: 5 } });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.products.images("p1") });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.products.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.products.all });
  });
});
