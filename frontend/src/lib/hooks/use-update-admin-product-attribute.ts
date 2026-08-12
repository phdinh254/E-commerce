"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { adminProductAttributesApi, type UpdateAttributePayload } from "@/lib/api/admin-product-attributes";
import { queryKeys } from "@/lib/api/query-keys";

/**
 * PATCH /products/:productId/attributes/:attributeId — @AdminOnly().
 *
 * Same public-cache reasoning as `useCreateAdminProductAttribute`: editing
 * name/value/unit/displayOrder/isVisible can change what the public,
 * isVisible-only attribute list looks like (a currently-visible attribute's
 * text can change, or its visibility can be toggled either way), so both the
 * admin attribute list and the public attribute list are invalidated.
 */
export function useUpdateAdminProductAttribute() {
  const queryClient = useQueryClient();
  const locale = normalizeLocale(useLocale());

  return useMutation({
    mutationFn: ({
      productId,
      attributeId,
      payload,
    }: {
      productId: string;
      attributeId: string;
      payload: UpdateAttributePayload;
    }) => adminProductAttributesApi.update(productId, attributeId, payload, locale),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.attributes(locale, variables.productId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.products.attributes(locale, variables.productId) });
    },
  });
}
