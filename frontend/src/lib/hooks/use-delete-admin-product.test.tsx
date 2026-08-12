import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adminProductsApi } from "@/lib/api/admin-products";
import { queryKeys } from "@/lib/api/query-keys";
import { useDeleteAdminProduct } from "./use-delete-admin-product";

vi.mock("@/lib/api/admin-products", () => ({ adminProductsApi: { remove: vi.fn() } }));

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

describe("useDeleteAdminProduct", () => {
  it("calls remove(id) and invalidates admin products, dashboard metrics, and public products on success", async () => {
    vi.mocked(adminProductsApi.remove).mockResolvedValue(undefined);
    const { wrapper, client } = makeWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useDeleteAdminProduct(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync("p1");
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(adminProductsApi.remove).toHaveBeenCalledWith("p1");
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.products.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.admin.dashboardMetrics });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.products.all });
  });

  it("does not invalidate anything when the delete fails", async () => {
    vi.mocked(adminProductsApi.remove).mockRejectedValue(new Error("network"));
    const { wrapper, client } = makeWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useDeleteAdminProduct(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync("p1").catch(() => {});
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(invalidateSpy).not.toHaveBeenCalled();
  });
});
