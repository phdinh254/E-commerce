import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adminProductImagesApi } from "@/lib/api/admin-product-images";
import { queryKeys } from "@/lib/api/query-keys";
import { useUploadAdminProductImages } from "./use-upload-admin-product-images";

vi.mock("@/lib/api/admin-product-images", () => ({
  adminProductImagesApi: { uploadSingle: vi.fn(), uploadBulk: vi.fn() },
}));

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

function makeFile(name = "a.jpg", type = "image/jpeg") {
  return new File(["x"], name, { type });
}

const IMAGE = { id: "img1" } as never;

describe("useUploadAdminProductImages", () => {
  it("uses the single-file endpoint (with metadata) when exactly one file is given", async () => {
    vi.mocked(adminProductImagesApi.uploadSingle).mockResolvedValue(IMAGE);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useUploadAdminProductImages(), { wrapper });
    const file = makeFile();

    await act(async () => {
      await result.current.mutateAsync({ productId: "p1", files: [file], altText: "Front", displayOrder: 1 });
    });

    expect(adminProductImagesApi.uploadSingle).toHaveBeenCalledWith("p1", file, { altText: "Front", displayOrder: 1 });
    expect(adminProductImagesApi.uploadBulk).not.toHaveBeenCalled();
  });

  it("uses the bulk endpoint when more than one file is given", async () => {
    vi.mocked(adminProductImagesApi.uploadBulk).mockResolvedValue([IMAGE, IMAGE]);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useUploadAdminProductImages(), { wrapper });
    const files = [makeFile("a.jpg"), makeFile("b.png", "image/png")];

    await act(async () => {
      await result.current.mutateAsync({ productId: "p1", files });
    });

    expect(adminProductImagesApi.uploadBulk).toHaveBeenCalledWith("p1", files);
    expect(adminProductImagesApi.uploadSingle).not.toHaveBeenCalled();
  });

  it("invalidates the image list, admin products, and public products caches on success", async () => {
    vi.mocked(adminProductImagesApi.uploadSingle).mockResolvedValue(IMAGE);
    const { wrapper, client } = makeWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useUploadAdminProductImages(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ productId: "p1", files: [makeFile()] });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.products.images("p1") });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.products.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.products.all });
  });

  it("propagates upload errors (400/413/503) without invalidating caches", async () => {
    const error = Object.assign(new Error("too large"), {
      isAxiosError: true,
      response: { status: 413, data: {} },
      toJSON: () => ({}),
    });
    vi.mocked(adminProductImagesApi.uploadSingle).mockRejectedValue(error);
    const { wrapper, client } = makeWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useUploadAdminProductImages(), { wrapper });

    await act(async () => {
      await expect(result.current.mutateAsync({ productId: "p1", files: [makeFile()] })).rejects.toThrow();
    });

    expect(invalidateSpy).not.toHaveBeenCalled();
  });
});
