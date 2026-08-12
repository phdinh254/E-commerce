import { describe, it, expect, vi, afterEach } from "vitest";
import { apiClient } from "./client";
import { adminProductsApi, buildAdminProductListParams } from "./admin-products";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("buildAdminProductListParams", () => {
  it("includes only defined, valid fields — never a raw isActive/isFeatured filter (QueryProductDto has no such param)", () => {
    expect(buildAdminProductListParams({ page: 2, limit: 20, search: "áo", categoryId: "c1", sortBy: "name", sortOrder: "ASC" })).toEqual({
      page: 2,
      limit: 20,
      search: "áo",
      categoryId: "c1",
      sortBy: "name",
      sortOrder: "ASC",
    });
  });

  it("omits undefined/blank fields entirely", () => {
    expect(buildAdminProductListParams({ page: 1 })).toEqual({ page: 1 });
    expect(buildAdminProductListParams({ search: "   " })).toEqual({});
  });
});

describe("adminProductsApi", () => {
  it("list() calls GET /products/admin with the whitelisted params and Accept-Language header", async () => {
    const getSpy = vi.spyOn(apiClient, "get").mockResolvedValue({ data: { items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } } });

    await adminProductsApi.list({ page: 1, limit: 20 }, "vi");

    expect(getSpy).toHaveBeenCalledWith(
      "/products/admin",
      expect.objectContaining({ params: { page: 1, limit: 20 }, headers: { "Accept-Language": "vi" } }),
    );
  });

  it("get() calls GET /products/admin/:id", async () => {
    const getSpy = vi.spyOn(apiClient, "get").mockResolvedValue({ data: {} });
    await adminProductsApi.get("p1", "vi");
    expect(getSpy).toHaveBeenCalledWith("/products/admin/p1", expect.objectContaining({ headers: { "Accept-Language": "vi" } }));
  });

  it("create() posts to /products with exactly the given payload", async () => {
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValue({ data: {} });
    const payload = { name: "Áo", sku: "SKU1", price: 1000, categoryId: "c1" };
    await adminProductsApi.create(payload, "vi");
    expect(postSpy).toHaveBeenCalledWith("/products", payload, expect.objectContaining({ headers: { "Accept-Language": "vi" } }));
  });

  it("update() patches /products/:id with exactly the given payload", async () => {
    const patchSpy = vi.spyOn(apiClient, "patch").mockResolvedValue({ data: {} });
    const payload = { name: "Áo mới" };
    await adminProductsApi.update("p1", payload, "vi");
    expect(patchSpy).toHaveBeenCalledWith("/products/p1", payload, expect.objectContaining({ headers: { "Accept-Language": "vi" } }));
  });

  it("remove() deletes /products/:id", async () => {
    const deleteSpy = vi.spyOn(apiClient, "delete").mockResolvedValue({ data: undefined });
    await adminProductsApi.remove("p1");
    expect(deleteSpy).toHaveBeenCalledWith("/products/p1");
  });
});
