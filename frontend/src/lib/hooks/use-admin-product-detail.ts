"use client";

import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { adminProductsApi, type AdminProduct } from "@/lib/api/admin-products";
import { queryKeys } from "@/lib/api/query-keys";

function isRetryableError(error: unknown): boolean {
  if (isAxiosError(error)) {
    if (!error.response) return true;
    return error.response.status >= 500;
  }
  return true;
}

/** GET /products/admin/:id for the edit form. 404 (deleted/missing) is not
 * retried — surfaced via `isAxiosError(error) && error.response?.status`. */
export function useAdminProductDetail(id: string): ReturnType<typeof useQuery<AdminProduct>> {
  const locale = normalizeLocale(useLocale());

  return useQuery({
    queryKey: queryKeys.admin.products.detail(locale, id),
    queryFn: ({ signal }) => adminProductsApi.get(id, locale, signal),
    enabled: id.length > 0,
    staleTime: 15_000,
    retry: (failureCount, error) => isRetryableError(error) && failureCount < 2,
  });
}
