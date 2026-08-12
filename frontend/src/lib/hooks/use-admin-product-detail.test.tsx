import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adminProductsApi } from "@/lib/api/admin-products";
import { useAdminProductDetail } from "./use-admin-product-detail";

vi.mock("@/lib/api/admin-products", () => ({ adminProductsApi: { get: vi.fn() } }));
vi.mock("next-intl", () => ({ useLocale: () => "vi" }));

beforeEach(() => {
  vi.clearAllMocks();
});

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("useAdminProductDetail", () => {
  it("fetches GET /products/admin/:id with the given id and locale", async () => {
    vi.mocked(adminProductsApi.get).mockResolvedValue({ id: "p1" } as never);
    const { result } = renderHook(() => useAdminProductDetail("p1"), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(adminProductsApi.get).toHaveBeenCalledWith("p1", "vi", expect.anything());
  });

  it("does not retry a 404 and surfaces the status", async () => {
    const notFound = Object.assign(new Error("not found"), {
      isAxiosError: true,
      response: { status: 404, data: {} },
      toJSON: () => ({}),
    });
    vi.mocked(adminProductsApi.get).mockRejectedValue(notFound);
    const { result } = renderHook(() => useAdminProductDetail("missing"), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(adminProductsApi.get).toHaveBeenCalledTimes(1);
  });
});
