import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adminApi } from "@/lib/api/admin";
import { useAdminDashboardMetrics } from "./use-admin-dashboard-metrics";

vi.mock("@/lib/api/admin", () => ({ adminApi: { getDashboardMetrics: vi.fn() } }));
vi.mock("next-intl", () => ({ useLocale: () => "vi" }));

beforeEach(() => {
  vi.clearAllMocks();
});

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const metrics = {
  totalProducts: 12345,
  activeProducts: 100,
  inactiveProducts: 0,
  featuredProducts: 5,
};

describe("useAdminDashboardMetrics", () => {
  it("fetches dashboard metrics with the current locale", async () => {
    vi.mocked(adminApi.getDashboardMetrics).mockResolvedValue(metrics);

    const { result } = renderHook(() => useAdminDashboardMetrics(), { wrapper });

    await waitFor(() => expect(result.current.data).toEqual(metrics));
    expect(adminApi.getDashboardMetrics).toHaveBeenCalledWith("vi", expect.anything());
  });

  it("surfaces a genuine zero value rather than treating it as missing", async () => {
    vi.mocked(adminApi.getDashboardMetrics).mockResolvedValue(metrics);

    const { result } = renderHook(() => useAdminDashboardMetrics(), { wrapper });

    await waitFor(() => expect(result.current.data?.inactiveProducts).toBe(0));
  });

  it("surfaces an error so the caller can render a retry action", async () => {
    vi.mocked(adminApi.getDashboardMetrics).mockRejectedValue(new Error("network down"));

    const { result } = renderHook(() => useAdminDashboardMetrics(), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it("refetches on demand (retry action)", async () => {
    vi.mocked(adminApi.getDashboardMetrics).mockResolvedValue(metrics);

    const { result } = renderHook(() => useAdminDashboardMetrics(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(metrics));

    await result.current.refetch();
    expect(adminApi.getDashboardMetrics).toHaveBeenCalledTimes(2);
  });
});
