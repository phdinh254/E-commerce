import { apiClient, localeRequestConfig } from "@/lib/api/client";
import type { AppLocale } from "@/i18n/locale";

/** Aggregate-only counts from `ProductsService` — no per-product data, no
 * revenue/order/customer/stock fields exist on the backend yet (see Ch22
 * spec). Never fabricate additional fields client-side. */
export interface AdminDashboardMetrics {
  totalProducts: number;
  activeProducts: number;
  inactiveProducts: number;
  featuredProducts: number;
}

export const adminApi = {
  /**
   * GET /products/admin/metrics — requires an Admin JWT (`@AdminOnly()`,
   * 401 guest / 403 non-admin, enforced server-side by `RolesGuard`; the
   * `/admin` layout guard is UX-only). The response has no translatable
   * text fields, so `locale` only affects the request's `Accept-Language`
   * header (kept consistent with every other authenticated call), not the
   * data shape or the cache key — see `queryKeys.admin.dashboardMetrics`.
   */
  async getDashboardMetrics(locale: AppLocale, signal?: AbortSignal): Promise<AdminDashboardMetrics> {
    const response = await apiClient.get<AdminDashboardMetrics>(
      "/products/admin/metrics",
      { signal, ...localeRequestConfig(locale) },
    );
    return response.data;
  },
};
