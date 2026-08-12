"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { adminProductAttributesApi, type CreateAttributePayload } from "@/lib/api/admin-product-attributes";
import { queryKeys } from "@/lib/api/query-keys";

/**
 * POST /products/:productId/attributes — @AdminOnly().
 *
 * Unlike variant/option mutations (see `useCreateAdminProductVariant`'s doc
 * comment), a ProductAttribute genuinely IS part of what the public product
 * detail page renders: `useProductDetail` (src/lib/hooks/use-product-detail.ts)
 * fetches `queryKeys.products.attributes(locale, productId)` via
 * `productAttributesApi.list`, which is the public, isVisible-only
 * `GET /products/:productId/attributes` endpoint. A newly created attribute
 * defaults `isVisible` to `true` (and callers may pass it explicitly), so it
 * can immediately change what that public query would return — this hook
 * therefore invalidates BOTH this product's own admin attribute list AND the
 * public attribute list, unlike the variant hooks' deliberately narrow scope.
 */
export function useCreateAdminProductAttribute() {
  const queryClient = useQueryClient();
  const locale = normalizeLocale(useLocale());

  return useMutation({
    mutationFn: ({ productId, payload }: { productId: string; payload: CreateAttributePayload }) =>
      adminProductAttributesApi.create(productId, payload, locale),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.attributes(locale, variables.productId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.products.attributes(locale, variables.productId) });
    },
  });
}
