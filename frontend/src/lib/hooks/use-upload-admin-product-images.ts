"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { adminProductImagesApi } from "@/lib/api/admin-product-images";
import { queryKeys } from "@/lib/api/query-keys";
import type { ProductImage } from "@/types/product-detail";

export interface UploadAdminProductImagesVariables {
  productId: string;
  files: File[];
  /** Only applied when `files.length === 1` — `BulkCreateProductImageDto`
   * deliberately has no per-file altText/displayOrder (see that DTO's doc
   * comment), so a multi-file batch always goes through the bulk endpoint
   * with no metadata and gets titled/ordered afterward via the edit mutation. */
  altText?: string;
  displayOrder?: number;
}

/**
 * Picks the single-file endpoint (which accepts altText/displayOrder) when
 * exactly one file is given, otherwise the bulk endpoint (all-or-nothing,
 * up to MAX_IMAGES_PER_BULK_UPLOAD files, no per-file metadata).
 *
 * On success: invalidates this product's own image list (freshest signed
 * URLs), plus the admin product list/detail and public product queries,
 * since a newly-uploaded image can become the list/gallery thumbnail. Does
 * NOT invalidate `admin.dashboardMetrics` — unlike create/update/delete
 * *product*, an image mutation never changes any of the aggregate product
 * counts that widget shows.
 */
export function useUploadAdminProductImages() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ productId, files, altText, displayOrder }: UploadAdminProductImagesVariables): Promise<ProductImage[]> => {
      if (files.length === 1) {
        const image = await adminProductImagesApi.uploadSingle(productId, files[0], { altText, displayOrder });
        return [image];
      }
      return adminProductImagesApi.uploadBulk(productId, files);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.images(variables.productId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
    },
  });
}
