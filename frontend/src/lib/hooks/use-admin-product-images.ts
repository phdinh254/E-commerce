"use client";

import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { adminProductImagesApi } from "@/lib/api/admin-product-images";
import { queryKeys } from "@/lib/api/query-keys";

function isRetryableError(error: unknown): boolean {
  if (isAxiosError(error)) {
    if (!error.response) return true;
    return error.response.status >= 500;
  }
  return true;
}

/**
 * GET /products/:productId/images/admin. `url` on each item is a
 * freshly-generated signed URL from a private bucket that expires in
 * `urlExpiresInSeconds` (see `ProductImageResponseDto` doc comment) — unlike
 * every other admin query in this app, a long `staleTime` here would risk
 * rendering an `<img src>` whose signed URL has already expired by the time
 * a stale cache entry is reused. `staleTime: 0` plus the default
 * refetch-on-mount/refetch-on-window-focus behavior keeps this genuinely
 * near-real-time instead of being treated like static admin data.
 */
export function useAdminProductImages(productId: string) {
  return useQuery({
    queryKey: queryKeys.admin.products.images(productId),
    queryFn: ({ signal }) => adminProductImagesApi.list(productId, signal),
    enabled: productId.length > 0,
    staleTime: 0,
    retry: (failureCount, error) => isRetryableError(error) && failureCount < 2,
  });
}
