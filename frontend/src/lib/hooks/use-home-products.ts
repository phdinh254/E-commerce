"use client";

import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { productsApi } from "@/lib/api/products";
import { queryKeys } from "@/lib/api/query-keys";

const NEWEST_LIMIT = 4;
// Comfortably above the current catalog's product count, so filtering this
// pool for isFeatured never misses a featured product that fell off the
// page — there is no isFeatured filter param on the list endpoint.
const FEATURED_POOL_LIMIT = 20;

function isRetryableError(error: unknown): boolean {
  if (isAxiosError(error)) {
    if (!error.response) return true;
    return error.response.status >= 500;
  }
  return true;
}

export function useHomeProducts() {
  const locale = normalizeLocale(useLocale());
  const retry = (failureCount: number, error: unknown) => isRetryableError(error) && failureCount < 2;

  const newestQuery = useQuery({
    queryKey: queryKeys.products.list(locale, { sortBy: "createdAt", sortOrder: "DESC", limit: NEWEST_LIMIT }),
    queryFn: ({ signal }) => productsApi.list({ sortBy: "createdAt", sortOrder: "DESC", limit: NEWEST_LIMIT }, locale, signal),
    staleTime: 60_000,
    retry,
  });

  const featuredPoolQuery = useQuery({
    queryKey: queryKeys.products.list(locale, { sortBy: "createdAt", sortOrder: "DESC", limit: FEATURED_POOL_LIMIT }),
    queryFn: ({ signal }) => productsApi.list({ sortBy: "createdAt", sortOrder: "DESC", limit: FEATURED_POOL_LIMIT }, locale, signal),
    staleTime: 60_000,
    retry,
  });

  const featured = (featuredPoolQuery.data?.items ?? []).filter((product) => product.isFeatured).slice(0, 4);

  return {
    newest: newestQuery.data?.items ?? [],
    featured,
    isLoading: newestQuery.isLoading || featuredPoolQuery.isLoading,
    isError: newestQuery.isError || featuredPoolQuery.isError,
    refetch: () => {
      void newestQuery.refetch();
      void featuredPoolQuery.refetch();
    },
  };
}
