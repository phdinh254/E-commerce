"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { adminProductsApi, type CreateProductPayload } from "@/lib/api/admin-products";
import { queryKeys } from "@/lib/api/query-keys";

/**
 * Targeted invalidation on success:
 * - `admin.products.all` (covers every list-filter variant and every
 *   cached detail entry, via TanStack's key-prefix matching).
 * - `admin.dashboardMetrics` — a new product changes totalProducts/
 *   activeProducts/featuredProducts.
 * - `products.all` — the public storefront catalog may now show this
 *   product too (if created active), same key-prefix-matching approach
 *   `useCreateAddress`/`useUpdateAddress` already use for `addresses.all`.
 * Never `queryClient.clear()` / a blanket invalidate — cart/auth/other
 * domains must stay untouched.
 */
export function useCreateAdminProduct() {
  const queryClient = useQueryClient();
  const locale = normalizeLocale(useLocale());

  return useMutation({
    mutationFn: (payload: CreateProductPayload) => adminProductsApi.create(payload, locale),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.dashboardMetrics });
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
    },
  });
}
