import { normalizeLocale } from "@/i18n/locale";

export const queryKeys = {
  auth: { me: ["auth", "me"] as const },
  products: {
    all: ["products"] as const,
    list: (locale: string, filters: Record<string, unknown>) => ["products", "list", normalizeLocale(locale), filters] as const,
    featured: (locale: string, limit: number) => ["products", "featured", normalizeLocale(locale), limit] as const,
    detail: (locale: string, slug: string) => ["products", "detail", normalizeLocale(locale), slug] as const,
    variants: (locale: string, productId: string) => ["products", "variants", normalizeLocale(locale), productId] as const,
    images: (productId: string) => ["products", "images", productId] as const,
    options: (locale: string, productId: string) => ["products", "options", normalizeLocale(locale), productId] as const,
    attributes: (locale: string, productId: string) => ["products", "attributes", normalizeLocale(locale), productId] as const,
    related: (locale: string, categoryId: string) => ["products", "related", normalizeLocale(locale), categoryId] as const,
  },
  categories: {
    all: (locale: string) => ["categories", normalizeLocale(locale)] as const,
  },
  orders: {
    all: ["orders"] as const,
    detail: (id: string) => ["orders", "detail", id] as const,
  },
  cart: {
    detail: ["cart"] as const,
  },
  coupons: {
    featured: (limit?: number) => ["coupons", "featured", limit ?? null] as const,
  },
  payments: {
    status: (orderId: string) => ["payments", "status", orderId] as const,
  },
  addresses: {
    all: ["addresses"] as const,
  },
  admin: {
    resource: (name: string) => ["admin", name] as const,
    // Aggregate product counts only — no localized text in the response
    // (see `adminApi.getDashboardMetrics`), so unlike `products.*`/
    // `categories.*` this key intentionally omits `locale`: including it
    // would fragment the cache across vi/en for data that is identical
    // either way, and would leave a stale vi-locale entry behind after a
    // user switches locale instead of reusing what's already cached.
    dashboardMetrics: ["admin", "dashboard-metrics"] as const,
    // Opposite locale-inclusion decision from dashboardMetrics above, on
    // purpose: admin product data DOES carry locale-resolved text (`name`,
    // `shortDescription`, `description`), so — exactly like
    // `queryKeys.products.list`/`.detail` — locale is normalized into the
    // key so vi/en never collide in the cache.
    products: {
      all: ["admin", "products"] as const,
      list: (locale: string, filters: Record<string, unknown>) =>
        ["admin", "products", "list", normalizeLocale(locale), filters] as const,
      detail: (locale: string, id: string) =>
        ["admin", "products", "detail", normalizeLocale(locale), id] as const,
      // No locale, same reasoning as `queryKeys.products.images` (the public
      // equivalent): `altText` is plain admin-entered text, never resolved
      // through the Ch20 backend-i18n translation-entity pipeline the way
      // Product `name`/`description` are, so there is no vi/en variant of
      // this response to keep separate in the cache.
      images: (productId: string) => ["admin", "products", "images", productId] as const,
      // Same locale-inclusion decision as `.detail`/`.list` above, opposite of
      // `.images`: `AdminOption.name`/`AdminOptionValue.value` (and
      // `AdminVariant.optionValues[].optionName`/`.value`) ARE resolved
      // through the Ch20 i18n translation pipeline (see
      // `ProductOptionResponseDto.resolvedLocale`), so vi/en must not share a
      // cache entry.
      options: (locale: string, productId: string) =>
        ["admin", "products", "options", normalizeLocale(locale), productId] as const,
      variants: (locale: string, productId: string) =>
        ["admin", "products", "variants", normalizeLocale(locale), productId] as const,
      // Same locale-inclusion decision as `.options`/`.variants`, opposite of
      // `.images`: `ProductAttributeResponseDto.name`/`.value` ARE resolved
      // through the Ch20 i18n translation pipeline (see `resolvedLocale`), so
      // vi/en must not share a cache entry.
      attributes: (locale: string, productId: string) =>
        ["admin", "products", "attributes", normalizeLocale(locale), productId] as const,
      // No locale, same reasoning as `.images`: `VariantAuditLogResponseDto`
      // carries no i18n-resolved text (`reason` is plain admin-entered
      // input, `changeType`/`actorUserId` are not translated).
      variantAuditLogs: (productId: string, variantId: string, page: number) =>
        ["admin", "products", "variant-audit-logs", productId, variantId, page] as const,
    },
  },
};
