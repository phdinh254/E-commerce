import { describe, it, expect, vi, afterEach } from "vitest";
import { apiClient } from "./client";
import { adminApi } from "./admin";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("adminApi.getDashboardMetrics", () => {
  it("calls GET /products/admin/metrics with the Accept-Language header and returns the response data", async () => {
    const metrics = { totalProducts: 12345, activeProducts: 100, inactiveProducts: 0, featuredProducts: 5 };
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: metrics });

    const result = await adminApi.getDashboardMetrics("en");

    expect(get).toHaveBeenCalledWith("/products/admin/metrics", {
      signal: undefined,
      headers: { "Accept-Language": "en" },
    });
    expect(result).toBe(metrics);
  });

  it("forwards the AbortSignal to the underlying request", async () => {
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({
      data: { totalProducts: 0, activeProducts: 0, inactiveProducts: 0, featuredProducts: 0 },
    });
    const controller = new AbortController();

    await adminApi.getDashboardMetrics("vi", controller.signal);

    expect(get).toHaveBeenCalledWith(
      "/products/admin/metrics",
      expect.objectContaining({ signal: controller.signal }),
    );
  });

  it("does not swallow errors — rejects when the request fails", async () => {
    vi.spyOn(apiClient, "get").mockRejectedValue(new Error("forbidden"));
    await expect(adminApi.getDashboardMetrics("vi")).rejects.toThrow("forbidden");
  });
});
