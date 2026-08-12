"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { adminProductOptionsApi, type AddOptionValuePayload } from "@/lib/api/admin-product-variants";
import { queryKeys } from "@/lib/api/query-keys";

/** POST /products/:productId/options/:optionId/values — @AdminOnly(). Same
 * cache-invalidation scope as `useCreateAdminProductOption` (options query
 * only). */
export function useAddAdminOptionValue() {
  const queryClient = useQueryClient();
  const locale = normalizeLocale(useLocale());

  return useMutation({
    mutationFn: ({
      productId,
      optionId,
      payload,
    }: {
      productId: string;
      optionId: string;
      payload: AddOptionValuePayload;
    }) => adminProductOptionsApi.addValue(productId, optionId, payload, locale),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.options(locale, variables.productId) });
    },
  });
}
