import { apiClient, localeRequestConfig } from "@/lib/api/client";
import type { AppLocale } from "@/i18n/locale";

/**
 * Mirrors `ProductAttributeResponseDto` exactly
 * (backend/src/modules/products/attributes/dto/product-attribute-response.dto.ts).
 * `name`/`value` ARE resolved through the Ch20 i18n translation pipeline (see
 * `resolvedLocale`), same reasoning as `AdminOption`/`AdminVariant` — unlike
 * `unit`, which is never localized (see `ProductAttributesService`'s doc
 * comment on `resolveLocalizedFields`).
 *
 * Ch22-B221 — ProductAttribute is a flat, independent, per-product
 * `{name, value, unit}` row. It is NOT a ProductOption/Value: it never
 * participates in variant combination keys and creating/editing/removing one
 * never creates or affects any variant (see
 * docs/product-variant-business-rules.md's "Khái niệm" section). There is no
 * shared/reusable attribute-definitions table in this codebase.
 */
export interface AdminAttribute {
  id: string;
  name: string;
  value: string;
  unit: string | null;
  displayOrder: number;
  isVisible: boolean;
  createdAt: string;
  updatedAt: string;
  resolvedLocale: string;
}

/** Mirrors `CreateProductAttributeDto`. `translations` intentionally omitted
 * — mirrors `CreateOptionPayload`'s identical decision in
 * admin-product-variants.ts: this admin UI only ever writes the
 * fallback-locale (`vi`) `name`/`value` text, matching this chapter's scope
 * (product-form.tsx made the same choice for Product's own translations). */
export interface CreateAttributePayload {
  name: string;
  value: string;
  unit?: string;
  displayOrder?: number;
  isVisible?: boolean;
}

/** Mirrors `UpdateProductAttributeDto` (`PartialType(CreateProductAttributeDto)`). */
export interface UpdateAttributePayload {
  name?: string;
  value?: string;
  unit?: string;
  displayOrder?: number;
  isVisible?: boolean;
}

export const adminProductAttributesApi = {
  /** GET /products/:productId/attributes/admin — @AdminOnly(). Includes
   * isVisible=false rows and works for inactive products, unlike the public
   * GET .../attributes. Already sorted server-side by
   * `displayOrder ASC, name ASC, id ASC` (see
   * ProductAttributesRepository.findByProductId) — no client-side re-sort. */
  async list(productId: string, locale: AppLocale, signal?: AbortSignal): Promise<AdminAttribute[]> {
    const response = await apiClient.get<AdminAttribute[]>(
      `/products/${encodeURIComponent(productId)}/attributes/admin`,
      { signal, ...localeRequestConfig(locale) },
    );
    return response.data;
  },

  /** POST /products/:productId/attributes — @AdminOnly(). 409 on duplicate
   * name (case-insensitive) within the same product. */
  async create(productId: string, payload: CreateAttributePayload, locale: AppLocale): Promise<AdminAttribute> {
    const response = await apiClient.post<AdminAttribute>(
      `/products/${encodeURIComponent(productId)}/attributes`,
      payload,
      localeRequestConfig(locale),
    );
    return response.data;
  },

  /** PATCH /products/:productId/attributes/:attributeId — @AdminOnly(). 409
   * on rename-to-duplicate-name. */
  async update(
    productId: string,
    attributeId: string,
    payload: UpdateAttributePayload,
    locale: AppLocale,
  ): Promise<AdminAttribute> {
    const response = await apiClient.patch<AdminAttribute>(
      `/products/${encodeURIComponent(productId)}/attributes/${encodeURIComponent(attributeId)}`,
      payload,
      localeRequestConfig(locale),
    );
    return response.data;
  },

  /** DELETE /products/:productId/attributes/:attributeId — @AdminOnly().
   * Soft-delete, 204 No Content. */
  async remove(productId: string, attributeId: string): Promise<void> {
    await apiClient.delete(
      `/products/${encodeURIComponent(productId)}/attributes/${encodeURIComponent(attributeId)}`,
    );
  },
};
