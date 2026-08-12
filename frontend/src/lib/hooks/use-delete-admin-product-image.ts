"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { adminProductImagesApi } from "@/lib/api/admin-product-images";
import { queryKeys } from "@/lib/api/query-keys";

export interface DeleteAdminProductImageVariables {
  productId: string;
  imageId: string;
}

/** DELETE /products/:productId/images/:imageId — soft-delete + storage
 * object deletion request. Always invalidates the admin list/detail and
 * public product queries too, since the deleted image may have been the
 * one used for that product's list-row/gallery thumbnail. */
export function useDeleteAdminProductImage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ productId, imageId }: DeleteAdminProductImageVariables) =>
      adminProductImagesApi.remove(productId, imageId),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.images(variables.productId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
    },
  });
}
