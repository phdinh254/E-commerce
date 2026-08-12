import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adminProductsApi } from "@/lib/api/admin-products";
import { useAdminProducts } from "./use-admin-products";

const { useLocaleMock } = vi.hoisted(() => ({ useLocaleMock: vi.fn(() => "vi") }));
vi.mock("@/lib/api/admin-products", () => ({ adminProductsApi: { list: vi.fn() } }));
vi.mock("next-intl", () => ({ useLocale: useLocaleMock }));

beforeEach(() => {
  vi.clearAllMocks();
  useLocaleMock.mockReturnValue("vi");
});

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const RESULT = { items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } };

describe("useAdminProducts", () => {
  it("forwards the exact query object and locale to adminProductsApi.list", async () => {
    vi.mocked(adminProductsApi.list).mockResolvedValue(RESULT);
    const query = { page: 2, limit: 20, search: "áo", categoryId: "c1", sortBy: "name" as const, sortOrder: "ASC" as const };

    const { result } = renderHook(() => useAdminProducts(query), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(adminProductsApi.list).toHaveBeenCalledWith(query, "vi", expect.anything());
  });
});
