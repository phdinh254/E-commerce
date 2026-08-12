import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adminProductImagesApi } from "@/lib/api/admin-product-images";
import { useAdminProductImages } from "./use-admin-product-images";

vi.mock("@/lib/api/admin-product-images", () => ({ adminProductImagesApi: { list: vi.fn() } }));

beforeEach(() => {
  vi.clearAllMocks();
});

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const IMAGE = {
  id: "img1",
  productId: "p1",
  variantId: null,
  url: "https://signed.example/a.jpg",
  urlExpiresInSeconds: 300,
  mimeType: "image/jpeg",
  sizeBytes: 1024,
  altText: null,
  displayOrder: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("useAdminProductImages", () => {
  it("fetches the admin image list for the given productId", async () => {
    vi.mocked(adminProductImagesApi.list).mockResolvedValue([IMAGE]);
    const { result } = renderHook(() => useAdminProductImages("p1"), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(adminProductImagesApi.list).toHaveBeenCalledWith("p1", expect.anything());
    expect(result.current.data).toEqual([IMAGE]);
  });

  it("does not fetch when productId is empty", () => {
    renderHook(() => useAdminProductImages(""), { wrapper });
    expect(adminProductImagesApi.list).not.toHaveBeenCalled();
  });

  it("uses staleTime 0 so a stale signed URL is never served from cache", async () => {
    vi.mocked(adminProductImagesApi.list).mockResolvedValue([IMAGE]);
    const { result } = renderHook(() => useAdminProductImages("p1"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.isStale).toBe(true);
  });
});
