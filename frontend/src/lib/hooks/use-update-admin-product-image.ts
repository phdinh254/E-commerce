"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { adminProductImagesApi, type UpdateProductImagePayload } from "@/lib/api/admin-product-images";
import { queryKeys } from "@/lib/api/query-keys";

export interface UpdateAdminProductImageVariables {
  productId: string;
  imageId: string;
  payload: UpdateProductImagePayload;
}

/** PATCH /products/:productId/images/:imageId — altText/displayOrder only.
 * `imageId` is always the server-issued id, never a client-derived index. */
export function useUpdateAdminProductImage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ productId, imageId, payload }: UpdateAdminProductImageVariables) =>
      adminProductImagesApi.update(productId, imageId, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.images(variables.productId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
    },
  });
}
