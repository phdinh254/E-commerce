"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatePanel } from "@/components/feedback/state-panel";

/** Sized to roughly match a real CatalogProductCard so the initial-load->loaded transition doesn't jump. */
export function CatalogProductGridSkeleton({ count = 8 }: { count?: number }) {
  const accessibility = useTranslations("Accessibility");
  return (
    <div
      className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-3 xl:grid-cols-4 xl:gap-x-6"
      role="status"
      aria-label={accessibility("loadingProducts")}
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <Skeleton className="aspect-square w-full rounded-2xl" />
          <Skeleton className="mt-4 h-3 w-16" />
          <Skeleton className="mt-2 h-5 w-full" />
          <Skeleton className="mt-2 h-6 w-24" />
        </div>
      ))}
    </div>
  );
}

/** Initial-load failure — the whole result area becomes this, filters stay intact (see CatalogPage). */
export function CatalogInitialError({ onRetry, isRetrying }: { onRetry: () => void; isRetrying: boolean }) {
  const t = useTranslations("Catalog");
  const errors = useTranslations("Errors");
  const common = useTranslations("Common");
  return (
    <StatePanel
      kind="error"
      title={t("loadErrorTitle")}
      description={errors("connection")}
      actionLabel={isRetrying ? common("retrying") : common("retry")}
      onRetry={onRetry}
    />
  );
}

export function CatalogEmptyState({ hasActiveFilter, onClearFilters }: { hasActiveFilter: boolean; onClearFilters: () => void }) {
  const t = useTranslations("Catalog");
  if (hasActiveFilter) {
    return (
      <StatePanel
        kind="notFound"
        title={t("noMatchesTitle")}
        description={t("noMatchesDescription")}
        actionLabel={t("clearFilters")}
        onRetry={onClearFilters}
      />
    );
  }
  return (
    <StatePanel
      kind="empty"
      title={t("emptyTitle")}
      description={t("emptyDescription")}
    />
  );
}

/** Renders below already-loaded products — never replaces the list that's already on screen. */
export function CatalogNextPageError({ onRetry, isRetrying }: { onRetry: () => void; isRetrying: boolean }) {
  const t = useTranslations("Catalog");
  const common = useTranslations("Common");
  return (
    <div className="mt-8 flex flex-col items-center gap-3 rounded-xl border border-dashed p-6 text-center">
      <p className="text-sm text-muted-foreground">{t("nextPageError")}</p>
      <Button type="button" variant="outline" onClick={onRetry} disabled={isRetrying}>
        {isRetrying ? common("retrying") : t("retryNextPage")}
      </Button>
    </div>
  );
}
