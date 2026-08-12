"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { adminProductVariantsApi, type UpdateVariantPayload } from "@/lib/api/admin-product-variants";
import { queryKeys } from "@/lib/api/query-keys";

/**
 * PATCH /products/:productId/variants/:variantId — @AdminOnly().
 *
 * Cache-invalidation scope is deliberately narrow: only this product's
 * variant-list query. Per docs/product-variant-business-rules.md's "Quan hệ
 * với cache Chương 9" section, `ProductsCacheService` (the search/featured
 * cache from Chương 9) only ever caches plain `Product` fields — it never
 * includes option/variant/attribute data, and Chương 10 does not change that
 * schema. A variant's price/stock/isActive change therefore can never make
 * the cached Product payload stale, so unlike `useUpdateAdminProduct` this
 * hook does NOT invalidate `queryKeys.admin.products.*` (list/detail),
 * `queryKeys.admin.dashboardMetrics`, or `queryKeys.products.*` (public) —
 * doing so would be a no-op cache thrash, not a correctness fix.
 */
export function useUpdateAdminProductVariant() {
  const queryClient = useQueryClient();
  const locale = normalizeLocale(useLocale());

  return useMutation({
    mutationFn: ({
      productId,
      variantId,
      payload,
    }: {
      productId: string;
      variantId: string;
      payload: UpdateVariantPayload;
    }) => adminProductVariantsApi.update(productId, variantId, payload, locale),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.variants(locale, variables.productId) });
    },
  });
}
