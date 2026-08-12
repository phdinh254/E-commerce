"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { adminProductVariantsApi, type CreateVariantPayload } from "@/lib/api/admin-product-variants";
import { queryKeys } from "@/lib/api/query-keys";

/** POST /products/:productId/variants — @AdminOnly(). Only invalidates this
 * product's own variant-list query — see docs/product-variant-business-rules.md's
 * "Quan hệ với cache Chương 9" section: `ProductsCacheService` never caches
 * variant data, so the admin product list/detail, dashboard metrics, and
 * public product queries are all deliberately left untouched here. */
export function useCreateAdminProductVariant() {
  const queryClient = useQueryClient();
  const locale = normalizeLocale(useLocale());

  return useMutation({
    mutationFn: ({ productId, payload }: { productId: string; payload: CreateVariantPayload }) =>
      adminProductVariantsApi.create(productId, payload, locale),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.variants(locale, variables.productId) });
    },
  });
}
