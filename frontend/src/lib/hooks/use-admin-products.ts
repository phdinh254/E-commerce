"use client";

import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { adminProductsApi, type AdminProductListQuery, type PaginatedAdminProducts } from "@/lib/api/admin-products";
import { queryKeys } from "@/lib/api/query-keys";

/** Never retries a 4xx — only network errors and 5xx (matches useInfiniteProducts/useProductDetail). */
function isRetryableError(error: unknown): boolean {
  if (isAxiosError(error)) {
    if (!error.response) return true;
    return error.response.status >= 500;
  }
  return true;
}

/**
 * Server-side, page-based admin product list. `query` must already be the
 * exact whitelisted API query (see `AdminProductListQuery`) so the query key
 * changes precisely when the resulting request would change.
 * `placeholderData: keepPreviousData` keeps the previous page's rows on
 * screen while a new page/filter/sort fetches, instead of flashing a
 * skeleton on every page change.
 */
export function useAdminProducts(query: AdminProductListQuery): ReturnType<typeof useQuery<PaginatedAdminProducts>> {
  const locale = normalizeLocale(useLocale());

  return useQuery({
    queryKey: queryKeys.admin.products.list(locale, query as Record<string, unknown>),
    queryFn: ({ signal }) => adminProductsApi.list(query, locale, signal),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
    retry: (failureCount, error) => isRetryableError(error) && failureCount < 2,
  });
}
