"use client";

import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { adminProductVariantsApi, type PaginatedVariantAuditLogs } from "@/lib/api/admin-product-variants";
import { queryKeys } from "@/lib/api/query-keys";

function isRetryableError(error: unknown): boolean {
  if (isAxiosError(error)) {
    if (!error.response) return true;
    return error.response.status >= 500;
  }
  return true;
}

const AUDIT_LOG_PAGE_SIZE = 20;

/** GET /products/:productId/variants/:variantId/audit-logs — paginated,
 * read-only audit trail. `enabled` gates on both a real product/variant id
 * and the dialog actually being open (`enabled` param) so this never fires
 * for every row's dialog before the admin opens it. */
export function useAdminVariantAuditLogs(
  productId: string,
  variantId: string,
  page: number,
  enabled: boolean,
): ReturnType<typeof useQuery<PaginatedVariantAuditLogs>> {
  return useQuery({
    queryKey: queryKeys.admin.products.variantAuditLogs(productId, variantId, page),
    queryFn: ({ signal }) =>
      adminProductVariantsApi.auditLogs(productId, variantId, { page, limit: AUDIT_LOG_PAGE_SIZE }, signal),
    enabled: enabled && productId.length > 0 && variantId.length > 0,
    staleTime: 5_000,
    retry: (failureCount, error) => isRetryableError(error) && failureCount < 2,
  });
}
