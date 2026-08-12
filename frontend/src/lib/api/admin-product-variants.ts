import { apiClient, localeRequestConfig } from "@/lib/api/client";
import type { AppLocale } from "@/i18n/locale";

/**
 * Mirrors `ProductOptionValueResponseDto` / `ProductOptionResponseDto`
 * (backend/src/modules/products/variants/dto/product-option-response.dto.ts)
 * exactly, including `resolvedLocale` — like `AdminProduct`, option/value
 * `name`/`value` text IS resolved through the Ch20 i18n translation pipeline,
 * so (unlike image `altText`) these responses genuinely differ per locale and
 * belong in a locale-keyed cache entry.
 */
export interface AdminOptionValue {
  id: string;
  value: string;
  displayOrder: number;
  resolvedLocale: string;
}

export interface AdminOption {
  id: string;
  name: string;
  displayOrder: number;
  values: AdminOptionValue[];
  resolvedLocale: string;
}

/** Mirrors `VariantOptionValueRefDto` — always the localized, already-joined
 * label pair, never re-derived client-side from raw option/value ids. */
export interface VariantOptionValueRef {
  optionId: string;
  optionName: string;
  valueId: string;
  value: string;
}

/** Mirrors `ProductVariantResponseDto` exactly. `price`/`stock` are plain
 * admin-set snapshots, not live-linked to `Product.price` (see
 * docs/product-variant-business-rules.md's "Giá và tồn kho" section). */
export interface AdminVariant {
  id: string;
  sku: string;
  price: number;
  stock: number;
  isActive: boolean;
  optionValues: VariantOptionValueRef[];
  createdAt: string;
  updatedAt: string;
}

/** Mirrors `CreateProductOptionDto` — `translations` intentionally omitted
 * (the service treats a missing `translations` array as "no additional
 * per-locale rows", see `assertValueTranslationsPresent`'s early return);
 * this admin UI only ever writes the fallback-locale (`vi`) `name`/`value`
 * text, matching the scope of this task. */
export interface CreateOptionPayload {
  name: string;
  values: Array<{ value: string }>;
}

export interface AddOptionValuePayload {
  value: string;
}

/** Mirrors `CreateProductVariantDto`. `optionValueIds` is always exactly one
 * id per Option the Product has — never a Cartesian product, never more than
 * one value from the same Option (the backend itself would 400 on either
 * mistake, see MULTIPLE_VALUES_SAME_OPTION/MISSING_OPTION). */
export interface CreateVariantPayload {
  sku: string;
  price?: number;
  stock?: number;
  optionValueIds: string[];
  isActive?: boolean;
}

/** Mirrors `UpdateProductVariantDto`. Never `sku`/`optionValueIds` — the DTO
 * doesn't accept them; this is a PATCH of price/stock/isActive plus the
 * mandatory audit `reason`, never a variant-recreation. */
export interface UpdateVariantPayload {
  price?: number;
  stock?: number;
  isActive?: boolean;
  reason: string;
}

export type VariantChangeType = "PRICE" | "STOCK";

/** Mirrors `VariantAuditLogResponseDto`. Read-only audit trail — no fields
 * here are ever sent back to the server. */
export interface VariantAuditLog {
  id: string;
  changeType: VariantChangeType;
  oldValue: number;
  newValue: number;
  delta: number;
  reason: string;
  actorUserId: string;
  mutationId: string;
  createdAt: string;
}

export interface PaginatedVariantAuditLogs {
  items: VariantAuditLog[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export const adminProductOptionsApi = {
  /** GET /products/:productId/options/admin — @AdminOnly(). Works for
   * inactive products too, unlike the public GET .../options. */
  async list(productId: string, locale: AppLocale, signal?: AbortSignal): Promise<AdminOption[]> {
    const response = await apiClient.get<AdminOption[]>(
      `/products/${encodeURIComponent(productId)}/options/admin`,
      { signal, ...localeRequestConfig(locale) },
    );
    return response.data;
  },

  /** POST /products/:productId/options — @AdminOnly(). 409 if the product
   * already has >=1 variant, or on duplicate name/value. */
  async create(productId: string, payload: CreateOptionPayload, locale: AppLocale): Promise<AdminOption> {
    const response = await apiClient.post<AdminOption>(
      `/products/${encodeURIComponent(productId)}/options`,
      payload,
      localeRequestConfig(locale),
    );
    return response.data;
  },

  /** POST /products/:productId/options/:optionId/values — @AdminOnly().
   * Always allowed regardless of variant state. 409 on duplicate value. */
  async addValue(
    productId: string,
    optionId: string,
    payload: AddOptionValuePayload,
    locale: AppLocale,
  ): Promise<AdminOptionValue> {
    const response = await apiClient.post<AdminOptionValue>(
      `/products/${encodeURIComponent(productId)}/options/${encodeURIComponent(optionId)}/values`,
      payload,
      localeRequestConfig(locale),
    );
    return response.data;
  },
};

export const adminProductVariantsApi = {
  /** GET /products/:productId/variants/admin — @AdminOnly(). Includes
   * inactive variants, unlike the public GET .../variants. */
  async list(productId: string, locale: AppLocale, signal?: AbortSignal): Promise<AdminVariant[]> {
    const response = await apiClient.get<AdminVariant[]>(
      `/products/${encodeURIComponent(productId)}/variants/admin`,
      { signal, ...localeRequestConfig(locale) },
    );
    return response.data;
  },

  /** POST /products/:productId/variants — @AdminOnly(). 400 on an
   * invalid/incomplete combination, 409 on duplicate SKU or combination. */
  async create(productId: string, payload: CreateVariantPayload, locale: AppLocale): Promise<AdminVariant> {
    const response = await apiClient.post<AdminVariant>(
      `/products/${encodeURIComponent(productId)}/variants`,
      payload,
      localeRequestConfig(locale),
    );
    return response.data;
  },

  /** PATCH /products/:productId/variants/:variantId — @AdminOnly(). Absolute
   * set of price/stock/isActive; `reason` is always required by the DTO. */
  async update(
    productId: string,
    variantId: string,
    payload: UpdateVariantPayload,
    locale: AppLocale,
  ): Promise<AdminVariant> {
    const response = await apiClient.patch<AdminVariant>(
      `/products/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}`,
      payload,
      localeRequestConfig(locale),
    );
    return response.data;
  },

  /** GET /products/:productId/variants/:variantId/audit-logs — @AdminOnly(),
   * paginated. Read-only — no locale needed in the response (reason is
   * plain admin-entered text, changeType/actorUserId are not i18n-resolved),
   * mirroring the images-manager precedent's locale-exclusion reasoning. */
  async auditLogs(
    productId: string,
    variantId: string,
    query: { page?: number; limit?: number },
    signal?: AbortSignal,
  ): Promise<PaginatedVariantAuditLogs> {
    const response = await apiClient.get<PaginatedVariantAuditLogs>(
      `/products/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}/audit-logs`,
      { params: query, signal },
    );
    return response.data;
  },
};
