import { apiClient, localeRequestConfig } from "@/lib/api/client";
import type { AppLocale } from "@/i18n/locale";
import type { ProductVariant } from "@/types/product-detail";

export const productVariantsApi = {
  /** GET /products/:productId/variants — public, active-only (ProductVariantsService.listPublicVariants). */
  async list(productId: string, locale: AppLocale, signal?: AbortSignal): Promise<ProductVariant[]> {
    const response = await apiClient.get<ProductVariant[]>(
      `/products/${encodeURIComponent(productId)}/variants`,
      { signal, ...localeRequestConfig(locale) },
    );
    return response.data;
  },
};
