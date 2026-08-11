import { apiClient, localeRequestConfig } from "@/lib/api/client";
import type { AppLocale } from "@/i18n/locale";
import type { ProductAttribute } from "@/types/product-detail";

export const productAttributesApi = {
  /** GET /products/:productId/attributes — public, isVisible-only (ProductAttributesService.listPublic). */
  async list(productId: string, locale: AppLocale, signal?: AbortSignal): Promise<ProductAttribute[]> {
    const response = await apiClient.get<ProductAttribute[]>(
      `/products/${encodeURIComponent(productId)}/attributes`,
      { signal, ...localeRequestConfig(locale) },
    );
    return response.data;
  },
};
