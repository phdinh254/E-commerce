import { apiClient, localeRequestConfig } from "@/lib/api/client";
import type { AppLocale } from "@/i18n/locale";
import type { ProductOption } from "@/types/product-detail";

export const productOptionsApi = {
  /** GET /products/:productId/options — public (ProductOptionsService.listOptionsForProduct). */
  async list(productId: string, locale: AppLocale, signal?: AbortSignal): Promise<ProductOption[]> {
    const response = await apiClient.get<ProductOption[]>(
      `/products/${encodeURIComponent(productId)}/options`,
      { signal, ...localeRequestConfig(locale) },
    );
    return response.data;
  },
};
