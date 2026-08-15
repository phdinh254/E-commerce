"use client";

import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { productsApi } from "@/lib/api/products";
import { queryKeys } from "@/lib/api/query-keys";
import type { CatalogProduct, FeaturedProduct } from "@/types/catalog";

const NEWEST_LIMIT = 4;
const FEATURED_LIMIT = 4;

function isRetryableError(error: unknown): boolean {
  if (isAxiosError(error)) {
    if (!error.response) return true;
    return error.response.status >= 500;
  }
  return true;
}

/**
 * CatalogProductCard (what CatalogProductGrid renders) only reads
 * id/name/slug/price/thumbnailUrl/category — every field FeaturedProduct
 * already carries. The other CatalogProduct fields (sku, isActive,
 * isFeatured, description, createdAt, updatedAt) are never read for these
 * cards; this adapter fills them with inert placeholders purely to satisfy
 * CatalogProductGrid's CatalogProduct[] prop type without widening that
 * type or touching the already-reviewed CatalogProductCard component.
 */
function toCatalogProduct(product: FeaturedProduct): CatalogProduct {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    sku: "",
    shortDescription: product.shortDescription,
    description: null,
    price: product.price,
    thumbnailUrl: product.thumbnailUrl,
    isActive: true,
    isFeatured: true,
    category: product.category,
    createdAt: "",
    updatedAt: "",
  };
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

  const featuredQuery = useQuery({
    queryKey: queryKeys.products.featured(locale, FEATURED_LIMIT),
    queryFn: ({ signal }) => productsApi.featured(FEATURED_LIMIT, locale, signal),
    staleTime: 60_000,
    retry,
  });

  return {
    newest: newestQuery.data?.items ?? [],
    featured: (featuredQuery.data ?? []).map(toCatalogProduct),
    isLoading: newestQuery.isLoading || featuredQuery.isLoading,
    isError: newestQuery.isError || featuredQuery.isError,
    refetch: () => {
      void newestQuery.refetch();
      void featuredQuery.refetch();
    },
  };
}
