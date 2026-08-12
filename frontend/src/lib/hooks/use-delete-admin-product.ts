"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { adminProductsApi } from "@/lib/api/admin-products";
import { queryKeys } from "@/lib/api/query-keys";

/**
 * Soft-delete. On success invalidates the admin product list/detail cache,
 * dashboard metrics (product counts changed), and every public product
 * query variant (the deleted product must disappear from the storefront
 * catalog too) — same targeted, key-prefix-matching approach as
 * useCreateAdminProduct/useUpdateAdminProduct, never a blanket
 * `queryClient.clear()`.
 */
export function useDeleteAdminProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => adminProductsApi.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.dashboardMetrics });
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
    },
  });
}
