"use client";

import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { adminProductAttributesApi, type AdminAttribute } from "@/lib/api/admin-product-attributes";
import { queryKeys } from "@/lib/api/query-keys";

function isRetryableError(error: unknown): boolean {
  if (isAxiosError(error)) {
    if (!error.response) return true;
    return error.response.status >= 500;
  }
  return true;
}

/** GET /products/:productId/attributes/admin — includes isVisible=false rows. */
export function useAdminProductAttributes(productId: string): ReturnType<typeof useQuery<AdminAttribute[]>> {
  const locale = normalizeLocale(useLocale());

  return useQuery({
    queryKey: queryKeys.admin.products.attributes(locale, productId),
    queryFn: ({ signal }) => adminProductAttributesApi.list(productId, locale, signal),
    enabled: productId.length > 0,
    staleTime: 15_000,
    retry: (failureCount, error) => isRetryableError(error) && failureCount < 2,
  });
}
