"use client";

import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { adminProductVariantsApi, type AdminVariant } from "@/lib/api/admin-product-variants";
import { queryKeys } from "@/lib/api/query-keys";

function isRetryableError(error: unknown): boolean {
  if (isAxiosError(error)) {
    if (!error.response) return true;
    return error.response.status >= 500;
  }
  return true;
}

/** GET /products/:productId/variants/admin — includes inactive variants. */
export function useAdminProductVariants(productId: string): ReturnType<typeof useQuery<AdminVariant[]>> {
  const locale = normalizeLocale(useLocale());

  return useQuery({
    queryKey: queryKeys.admin.products.variants(locale, productId),
    queryFn: ({ signal }) => adminProductVariantsApi.list(productId, locale, signal),
    enabled: productId.length > 0,
    staleTime: 15_000,
    retry: (failureCount, error) => isRetryableError(error) && failureCount < 2,
  });
}
