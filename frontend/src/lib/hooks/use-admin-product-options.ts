"use client";

import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { adminProductOptionsApi, type AdminOption } from "@/lib/api/admin-product-variants";
import { queryKeys } from "@/lib/api/query-keys";

function isRetryableError(error: unknown): boolean {
  if (isAxiosError(error)) {
    if (!error.response) return true;
    return error.response.status >= 500;
  }
  return true;
}

/** GET /products/:productId/options/admin. */
export function useAdminProductOptions(productId: string): ReturnType<typeof useQuery<AdminOption[]>> {
  const locale = normalizeLocale(useLocale());

  return useQuery({
    queryKey: queryKeys.admin.products.options(locale, productId),
    queryFn: ({ signal }) => adminProductOptionsApi.list(productId, locale, signal),
    enabled: productId.length > 0,
    staleTime: 15_000,
    retry: (failureCount, error) => isRetryableError(error) && failureCount < 2,
  });
}
