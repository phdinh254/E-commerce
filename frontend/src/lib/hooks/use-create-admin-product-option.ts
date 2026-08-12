"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { adminProductOptionsApi, type CreateOptionPayload } from "@/lib/api/admin-product-variants";
import { queryKeys } from "@/lib/api/query-keys";

/** POST /products/:productId/options — @AdminOnly(). Only invalidates this
 * product's own options query; options/variants are never cached by
 * `ProductsCacheService` (see docs/product-variant-business-rules.md's
 * "Quan hệ với cache Chương 9" section), so there is nothing else to
 * invalidate — not the admin product list/detail, not dashboard metrics, not
 * the public product queries. */
export function useCreateAdminProductOption() {
  const queryClient = useQueryClient();
  const locale = normalizeLocale(useLocale());

  return useMutation({
    mutationFn: ({ productId, payload }: { productId: string; payload: CreateOptionPayload }) =>
      adminProductOptionsApi.create(productId, payload, locale),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.options(locale, variables.productId) });
    },
  });
}
