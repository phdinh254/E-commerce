"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Boxes, CircleOff, PackageCheck, Star } from "lucide-react";
import { useAdminDashboardMetrics } from "@/lib/hooks/use-admin-dashboard-metrics";
import { Skeleton } from "@/components/ui/skeleton";
import { StatePanel } from "@/components/feedback/state-panel";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AdminDashboardMetrics } from "@/lib/api/admin";

const CARDS: Array<{ key: keyof AdminDashboardMetrics; labelKey: string; icon: typeof Boxes }> = [
  { key: "totalProducts", labelKey: "totalProducts", icon: Boxes },
  { key: "activeProducts", labelKey: "activeProducts", icon: PackageCheck },
  { key: "inactiveProducts", labelKey: "inactiveProducts", icon: CircleOff },
  { key: "featuredProducts", labelKey: "featuredProducts", icon: Star },
];

function MetricCardsSkeleton() {
  const t = useTranslations("Admin.dashboard");
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" role="status" aria-label={t("loading")}>
      {CARDS.map(({ key }) => (
        <div key={key} className="rounded-2xl border bg-card p-5">
          <Skeleton className="size-10 rounded-xl" />
          <Skeleton className="mt-6 h-4 w-24" />
          <Skeleton className="mt-2 h-8 w-16" />
        </div>
      ))}
    </div>
  );
}

/**
 * Client boundary: fetches real aggregate product counts via TanStack
 * Query (`useAdminDashboardMetrics`). Kept isolated from the page's static
 * title/subtitle shell so that shell can stay a Server Component (mirrors
 * how `(store)/products/page.tsx` wraps `CatalogPage` — see Ch21).
 *
 * Deliberately renders none of: last-updated timestamp, trend arrows,
 * percentage-change badges — the backend has no historical snapshot to
 * compute a real trend from (see Ch22 spec).
 */
export function DashboardMetrics() {
  const t = useTranslations("Admin.dashboard");
  const errors = useTranslations("Errors");
  const common = useTranslations("Common");
  const locale = useLocale();
  const { data, isPending, isError, isFetching, refetch } = useAdminDashboardMetrics();

  const numberFormat = new Intl.NumberFormat(locale);

  if (isPending) {
    return <MetricCardsSkeleton />;
  }

  if (isError || !data) {
    return (
      <StatePanel
        kind="error"
        title={t("errorTitle")}
        description={errors("connection")}
        actionLabel={isFetching ? common("retrying") : common("retry")}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {CARDS.map(({ key, labelKey, icon: Icon }) => (
          <article key={key} className="rounded-2xl border bg-card p-5">
            <span className="grid size-10 place-items-center rounded-xl bg-accent text-primary">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <p className="mt-6 text-sm text-muted-foreground">{t(labelKey)}</p>
            <p className="mt-1 text-2xl font-semibold tracking-[-0.04em]">{numberFormat.format(data[key])}</p>
          </article>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/admin/products" className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
          {t("viewProducts")}
        </Link>
        <Link href="/admin/products/new" className={cn(buttonVariants({ size: "lg" }))}>
          {t("createProduct")}
        </Link>
      </div>
    </>
  );
}
