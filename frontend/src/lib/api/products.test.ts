import { describe, it, expect, vi, afterEach } from "vitest";
import { apiClient } from "./client";
import { buildProductListParams, productsApi } from "./products";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("buildProductListParams", () => {
  it("includes only defined, valid fields", () => {
    expect(
      buildProductListParams({ page: 1, limit: 20, search: "áo thun" }),
    ).toEqual({ page: 1, limit: 20, search: "áo thun" });
  });

  it("omits undefined fields entirely (no literal 'undefined' strings)", () => {
    const params = buildProductListParams({ page: 1 });
    expect(params).toEqual({ page: 1 });
    expect(Object.values(params)).not.toContain("undefined");
  });

  it("omits NaN page/limit/minPrice/maxPrice", () => {
    const params = buildProductListParams({
      page: Number.NaN,
      limit: Number.NaN,
      minPrice: Number.NaN,
      maxPrice: Number.NaN,
    });
    expect(params).toEqual({});
  });

  it("trims search and omits it when blank after trim", () => {
    expect(buildProductListParams({ search: "  áo   " }).search).toBe("áo");
    expect(buildProductListParams({ search: "   " })).toEqual({});
  });

  it("includes categoryId, sortBy, sortOrder, minPrice, maxPrice when present", () => {
    expect(
      buildProductListParams({
        categoryId: "cat-1",
        sortBy: "price",
        sortOrder: "ASC",
        minPrice: 100000,
        maxPrice: 500000,
      }),
    ).toEqual({
      categoryId: "cat-1",
      sortBy: "price",
      sortOrder: "ASC",
      minPrice: 100000,
      maxPrice: 500000,
    });
  });

  it("omits zero-value minPrice/maxPrice only when not a finite number (0 itself is valid)", () => {
    expect(buildProductListParams({ minPrice: 0 }).minPrice).toBe(0);
  });
});

describe("productsApi.list", () => {
  it("calls GET /products with the built params and returns the response data", async () => {
    const paginated = {
      items: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    };
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: paginated });

    const result = await productsApi.list({ page: 1, search: "áo" }, "en");

    expect(get).toHaveBeenCalledWith("/products", {
      params: { page: 1, search: "áo" },
      signal: undefined,
      headers: { "Accept-Language": "en" },
    });
    expect(result).toBe(paginated);
  });

  it("forwards the AbortSignal to the underlying request", async () => {
    const get = vi
      .spyOn(apiClient, "get")
      .mockResolvedValue({ data: { items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } } });
    const controller = new AbortController();

    await productsApi.list({ page: 1 }, "vi", controller.signal);

    expect(get).toHaveBeenCalledWith(
      "/products",
      expect.objectContaining({ signal: controller.signal }),
    );
  });

  it("does not swallow errors — rejects when the request fails", async () => {
    vi.spyOn(apiClient, "get").mockRejectedValue(new Error("network down"));
    await expect(productsApi.list({}, "vi")).rejects.toThrow("network down");
  });
});

describe("productsApi.getBySlug", () => {
  it("calls GET /products/slug/:slug and returns the response data", async () => {
    const product = { id: "p1", slug: "tai-nghe" };
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: product });

    const result = await productsApi.getBySlug("tai-nghe", "en");

    expect(get).toHaveBeenCalledWith("/products/slug/tai-nghe", {
      signal: undefined,
      headers: { "Accept-Language": "en" },
    });
    expect(result).toBe(product);
  });

  it("percent-encodes the slug so it cannot escape the path segment", async () => {
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: {} });

    await productsApi.getBySlug("a/../b?x=1", "vi");

    expect(get).toHaveBeenCalledWith(
      `/products/slug/${encodeURIComponent("a/../b?x=1")}`,
      { signal: undefined, headers: { "Accept-Language": "vi" } },
    );
  });

  it("forwards the AbortSignal", async () => {
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: {} });
    const controller = new AbortController();

    await productsApi.getBySlug("tai-nghe", "vi", controller.signal);

    expect(get).toHaveBeenCalledWith("/products/slug/tai-nghe", {
      signal: controller.signal,
      headers: { "Accept-Language": "vi" },
    });
  });

  it("does not swallow errors", async () => {
    vi.spyOn(apiClient, "get").mockRejectedValue(new Error("not found"));
    await expect(productsApi.getBySlug("missing", "vi")).rejects.toThrow("not found");
  });
});

describe("productsApi.featured", () => {
  it("calls GET /products/featured with the limit and returns the response data", async () => {
    const featured = [{ id: "p1", name: "Áo thun", slug: "ao-thun", price: 150000, thumbnailUrl: null, shortDescription: null, category: null }];
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: featured });

    const result = await productsApi.featured(4, "en");

    expect(get).toHaveBeenCalledWith("/products/featured", {
      params: { limit: 4 },
      signal: undefined,
      headers: { "Accept-Language": "en" },
    });
    expect(result).toBe(featured);
  });

  it("forwards the AbortSignal", async () => {
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: [] });
    const controller = new AbortController();

    await productsApi.featured(4, "vi", controller.signal);

    expect(get).toHaveBeenCalledWith(
      "/products/featured",
      expect.objectContaining({ signal: controller.signal }),
    );
  });

  it("does not swallow errors", async () => {
    vi.spyOn(apiClient, "get").mockRejectedValue(new Error("network down"));
    await expect(productsApi.featured(4, "vi")).rejects.toThrow("network down");
  });
});
