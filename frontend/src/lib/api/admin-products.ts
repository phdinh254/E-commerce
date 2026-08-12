import { apiClient, localeRequestConfig } from "@/lib/api/client";
import type { AppLocale } from "@/i18n/locale";
import type { CategoryRef, PaginationMeta, ProductApiSortField, ProductApiSortOrder } from "@/types/catalog";

/**
 * Mirrors `ProductResponseDto` (backend/src/modules/products/dto/product-response.dto.ts)
 * exactly, including `resolvedLocale` — unlike `CatalogProduct` (the public
 * storefront shape), the admin list/detail response also needs to be
 * distinguishable across locales in the query cache (see
 * `queryKeys.admin.products`), so this type is kept separate rather than
 * reused, even though the fields largely overlap.
 */
export interface AdminProduct {
  id: string;
  name: string;
  slug: string;
  sku: string;
  shortDescription: string | null;
  description: string | null;
  price: number;
  thumbnailUrl: string | null;
  isActive: boolean;
  isFeatured: boolean;
  featuredOrder: number;
  category: CategoryRef | null;
  createdAt: string;
  updatedAt: string;
  resolvedLocale: string;
}

export interface PaginatedAdminProducts {
  items: AdminProduct[];
  meta: PaginationMeta;
}

/** Whitelisted to exactly what QueryProductDto accepts — no `isActive`/
 * `isFeatured` filter param exists on the backend (verified against
 * query-product.dto.ts), so those are NOT sent as request params; any
 * active-status filtering the admin UI offers is applied client-side to
 * the fetched page only. */
export interface AdminProductListQuery {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  sortBy?: ProductApiSortField;
  sortOrder?: ProductApiSortOrder;
  minPrice?: number;
  maxPrice?: number;
}

/** Only the fields CreateProductDto actually accepts (see create-product.dto.ts).
 * Never `id`/`createdAt`/`updatedAt`/`resolvedLocale`/a raw entity. */
export interface CreateProductPayload {
  name: string;
  slug?: string;
  sku: string;
  shortDescription?: string;
  description?: string;
  price: number;
  categoryId: string;
  isActive?: boolean;
  isFeatured?: boolean;
  featuredOrder?: number;
}

/** UpdateProductDto = PartialType(CreateProductDto) — same field set, all optional. */
export type UpdateProductPayload = Partial<CreateProductPayload>;

export function buildAdminProductListParams(query: AdminProductListQuery): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  if (typeof query.page === "number" && Number.isFinite(query.page)) params.page = query.page;
  if (typeof query.limit === "number" && Number.isFinite(query.limit)) params.limit = query.limit;
  if (typeof query.search === "string" && query.search.trim() !== "") params.search = query.search.trim();
  if (query.categoryId) params.categoryId = query.categoryId;
  if (query.sortBy) params.sortBy = query.sortBy;
  if (query.sortOrder) params.sortOrder = query.sortOrder;
  if (typeof query.minPrice === "number" && Number.isFinite(query.minPrice)) params.minPrice = query.minPrice;
  if (typeof query.maxPrice === "number" && Number.isFinite(query.maxPrice)) params.maxPrice = query.maxPrice;
  return params;
}

export const adminProductsApi = {
  /** GET /products/admin — @AdminOnly(). Returns ALL products, including inactive. */
  async list(query: AdminProductListQuery, locale: AppLocale, signal?: AbortSignal): Promise<PaginatedAdminProducts> {
    const response = await apiClient.get<PaginatedAdminProducts>("/products/admin", {
      params: buildAdminProductListParams(query),
      signal,
      ...localeRequestConfig(locale),
    });
    return response.data;
  },

  /** GET /products/admin/:id — @AdminOnly(). 404 if genuinely missing/soft-deleted. */
  async get(id: string, locale: AppLocale, signal?: AbortSignal): Promise<AdminProduct> {
    const response = await apiClient.get<AdminProduct>(`/products/admin/${encodeURIComponent(id)}`, {
      signal,
      ...localeRequestConfig(locale),
    });
    return response.data;
  },

  /** POST /products — @AdminOnly(). 201 -> AdminProduct, 409 on duplicate slug/SKU. */
  async create(payload: CreateProductPayload, locale: AppLocale): Promise<AdminProduct> {
    const response = await apiClient.post<AdminProduct>("/products", payload, localeRequestConfig(locale));
    return response.data;
  },

  /** PATCH /products/:id — @AdminOnly(). 200 -> AdminProduct, 409 on duplicate slug/SKU. */
  async update(id: string, payload: UpdateProductPayload, locale: AppLocale): Promise<AdminProduct> {
    const response = await apiClient.patch<AdminProduct>(`/products/${encodeURIComponent(id)}`, payload, localeRequestConfig(locale));
    return response.data;
  },

  /** DELETE /products/:id — @AdminOnly(). Soft-delete, 204 No Content. */
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/products/${encodeURIComponent(id)}`);
  },
};
