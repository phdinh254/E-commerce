import { apiClient } from "@/lib/api/client";
import type { ProductImage } from "@/types/product-detail";

/** Mirrors `UpdateProductImageDto` exactly — metadata-only, never the binary. */
export interface UpdateProductImagePayload {
  altText?: string;
  displayOrder?: number;
}

/**
 * Admin-only image management for a single product, backed by the
 * backend-proxy multipart upload flow in
 * `backend/src/modules/products/images/product-images.controller.ts`. The
 * browser never talks to storage directly — every call here goes through
 * this NestJS controller, which performs the real upload/delete against the
 * private bucket server-side and only ever hands back a freshly-signed,
 * short-lived `url` (see `ProductImageResponseDto` doc comment). Nothing
 * returned by these calls should be persisted (localStorage, etc.) or kept
 * in a long-lived cache beyond the normal in-memory TanStack Query cache
 * for this session.
 */
export const adminProductImagesApi = {
  /** GET /products/:productId/images/admin — @AdminOnly(). Includes images
   * of inactive variants, unlike the public list. */
  async list(productId: string, signal?: AbortSignal): Promise<ProductImage[]> {
    const response = await apiClient.get<ProductImage[]>(
      `/products/${encodeURIComponent(productId)}/images/admin`,
      { signal },
    );
    return response.data;
  },

  /** POST /products/:productId/images — single-file multipart upload.
   * `Content-Type` is deliberately NOT set here: axios detects a `FormData`
   * body and strips the instance's default `application/json` header itself
   * so the browser can set `multipart/form-data; boundary=...` correctly. */
  async uploadSingle(
    productId: string,
    file: File,
    metadata: { altText?: string; displayOrder?: number } = {},
  ): Promise<ProductImage> {
    const formData = new FormData();
    formData.append("file", file);
    if (metadata.altText !== undefined) formData.append("altText", metadata.altText);
    if (metadata.displayOrder !== undefined) formData.append("displayOrder", String(metadata.displayOrder));

    const response = await apiClient.post<ProductImage>(
      `/products/${encodeURIComponent(productId)}/images`,
      formData,
    );
    return response.data;
  },

  /** POST /products/:productId/images/bulk — up to MAX_IMAGES_PER_BULK_UPLOAD
   * files, all-or-nothing. No per-file altText/displayOrder (see
   * `BulkCreateProductImageDto` doc comment) — set those afterward via
   * `update`. */
  async uploadBulk(productId: string, files: File[]): Promise<ProductImage[]> {
    const formData = new FormData();
    for (const file of files) formData.append("files", file);

    const response = await apiClient.post<ProductImage[]>(
      `/products/${encodeURIComponent(productId)}/images/bulk`,
      formData,
    );
    return response.data;
  },

  /** PATCH /products/:productId/images/:imageId — metadata only. */
  async update(productId: string, imageId: string, payload: UpdateProductImagePayload): Promise<ProductImage> {
    const response = await apiClient.patch<ProductImage>(
      `/products/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}`,
      payload,
    );
    return response.data;
  },

  /** DELETE /products/:productId/images/:imageId — soft-delete + storage
   * object deletion request. 204 No Content. */
  async remove(productId: string, imageId: string): Promise<void> {
    await apiClient.delete(`/products/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}`);
  },
};
