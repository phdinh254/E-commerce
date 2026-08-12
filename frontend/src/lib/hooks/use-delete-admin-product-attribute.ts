"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { adminProductAttributesApi } from "@/lib/api/admin-product-attributes";
import { queryKeys } from "@/lib/api/query-keys";

export interface DeleteAdminProductAttributeVariables {
  productId: string;
  attributeId: string;
}

/**
 * DELETE /products/:productId/attributes/:attributeId — @AdminOnly(),
 * soft-delete.
 *
 * Same public-cache reasoning as `useCreateAdminProductAttribute`: removing
 * an attribute that was `isVisible: true` changes what the public product
 * detail page's attribute list (`queryKeys.products.attributes`, fetched by
 * `useProductDetail` via the public `GET .../attributes` endpoint) would
 * return, so — unlike variant mutations, which never invalidate any public
 * Product-related query (see `product-variant-business-rules.md`'s "Quan hệ
 * với cache Chương 9") — this invalidates both the admin attribute list and
 * the public attribute list.
 */
export function useDeleteAdminProductAttribute() {
  const queryClient = useQueryClient();
  const locale = normalizeLocale(useLocale());

  return useMutation({
    mutationFn: ({ productId, attributeId }: DeleteAdminProductAttributeVariables) =>
      adminProductAttributesApi.remove(productId, attributeId),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.attributes(locale, variables.productId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.products.attributes(locale, variables.productId) });
    },
  });
}
