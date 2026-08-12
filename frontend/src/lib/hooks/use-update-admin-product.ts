"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { adminProductsApi, type AdminProduct, type UpdateProductPayload } from "@/lib/api/admin-products";
import { queryKeys } from "@/lib/api/query-keys";

/**
 * On success: writes the fresh product straight into this product's own
 * detail cache entry (`setQueryData`, avoids an extra round-trip for the
 * page that's already showing it) and invalidates the admin list (row data
 * may have changed), dashboard metrics (isActive/isFeatured may have
 * changed — always safe to invalidate on any update per the Ch22 spec), and
 * the public product queries (the storefront may now show different data).
 */
export function useUpdateAdminProduct() {
  const queryClient = useQueryClient();
  const locale = normalizeLocale(useLocale());

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateProductPayload }) =>
      adminProductsApi.update(id, payload, locale),
    onSuccess: (product: AdminProduct, variables) => {
      queryClient.setQueryData(queryKeys.admin.products.detail(locale, variables.id), product);
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.dashboardMetrics });
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
    },
  });
}
