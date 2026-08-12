import { describe, it, expect, vi, afterEach } from "vitest";
import { apiClient } from "./client";
import { adminProductImagesApi } from "./admin-product-images";

afterEach(() => {
  vi.restoreAllMocks();
});

function makeFile(name = "photo.jpg", type = "image/jpeg", content = "x") {
  return new File([content], name, { type });
}

describe("adminProductImagesApi.list", () => {
  it("calls GET /products/:productId/images/admin", async () => {
    const images = [{ id: "img1" }];
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: images });

    const result = await adminProductImagesApi.list("prod-1");

    expect(get).toHaveBeenCalledWith("/products/prod-1/images/admin", { signal: undefined });
    expect(result).toBe(images);
  });
});

describe("adminProductImagesApi.uploadSingle", () => {
  it("sends a FormData body with the file field and optional metadata", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { id: "img1" } });
    const file = makeFile();

    await adminProductImagesApi.uploadSingle("prod-1", file, { altText: "Front view", displayOrder: 2 });

    expect(post).toHaveBeenCalledTimes(1);
    const [url, body] = post.mock.calls[0];
    expect(url).toBe("/products/prod-1/images");
    expect(body).toBeInstanceOf(FormData);
    const formData = body as FormData;
    expect(formData.get("file")).toBe(file);
    expect(formData.get("altText")).toBe("Front view");
    expect(formData.get("displayOrder")).toBe("2");
  });

  it("omits altText/displayOrder fields entirely when not provided", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { id: "img1" } });
    const file = makeFile();

    await adminProductImagesApi.uploadSingle("prod-1", file);

    const formData = post.mock.calls[0][1] as FormData;
    expect(formData.get("altText")).toBeNull();
    expect(formData.get("displayOrder")).toBeNull();
  });
});

describe("adminProductImagesApi.uploadBulk", () => {
  it("sends every file under the 'files' field, no metadata fields", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: [] });
    const files = [makeFile("a.jpg"), makeFile("b.png", "image/png")];

    await adminProductImagesApi.uploadBulk("prod-1", files);

    const [url, body] = post.mock.calls[0];
    expect(url).toBe("/products/prod-1/images/bulk");
    const formData = body as FormData;
    expect(formData.getAll("files")).toEqual(files);
  });
});

describe("adminProductImagesApi.update", () => {
  it("PATCHes only the given metadata payload", async () => {
    const patch = vi.spyOn(apiClient, "patch").mockResolvedValue({ data: { id: "img1" } });

    await adminProductImagesApi.update("prod-1", "img1", { altText: "New alt", displayOrder: 3 });

    expect(patch).toHaveBeenCalledWith("/products/prod-1/images/img1", { altText: "New alt", displayOrder: 3 });
  });
});

describe("adminProductImagesApi.remove", () => {
  it("calls DELETE /products/:productId/images/:imageId", async () => {
    const del = vi.spyOn(apiClient, "delete").mockResolvedValue({ data: undefined });

    await adminProductImagesApi.remove("prod-1", "img1");

    expect(del).toHaveBeenCalledWith("/products/prod-1/images/img1");
  });
});
