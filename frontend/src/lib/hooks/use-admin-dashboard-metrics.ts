"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { adminApi } from "@/lib/api/admin";
import { queryKeys } from "@/lib/api/query-keys";

/**
 * Aggregate product counts for the admin dashboard. `staleTime` matches
 * `useFeaturedCoupons` (60s) — a summary count that doesn't need
 * near-real-time freshness but should feel current after a create/update/
 * delete elsewhere in the admin area invalidates
 * `queryKeys.admin.dashboardMetrics`. No `refetchInterval`: nothing in the
 * spec calls for continuous polling.
 */
export function useAdminDashboardMetrics() {
  const locale = normalizeLocale(useLocale());

  return useQuery({
    queryKey: queryKeys.admin.dashboardMetrics,
    queryFn: ({ signal }) => adminApi.getDashboardMetrics(locale, signal),
    staleTime: 60_000,
  });
}
