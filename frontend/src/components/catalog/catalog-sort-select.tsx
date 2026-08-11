"use client";

import { useTranslations } from "next-intl";
import { isCatalogSortOption, type CatalogSortOption } from "@/lib/catalog/search-params";
import { useCatalogFilters } from "@/lib/catalog/use-catalog-filters";

const SORT_KEYS: Record<"" | CatalogSortOption, "sortDefault" | "sortPriceAscending" | "sortPriceDescending" | "sortNameAscending" | "sortNameDescending"> = {
  "": "sortDefault",
  "price-asc": "sortPriceAscending",
  "price-desc": "sortPriceDescending",
  "name-asc": "sortNameAscending",
  "name-desc": "sortNameDescending",
};

/**
 * Native `<select>` — fully keyboard/screen-reader accessible without
 * extra ARIA wiring, matching the pre-existing `SortSelect` component's
 * approach (see components/commerce/sort-select.tsx). The empty value
 * ("") maps to `sort: null`, which omits `sortBy`/`sortOrder` from the
 * request entirely so the backend's own default applies — see
 * search-params.ts.
 */
export function CatalogSortSelect() {
  const t = useTranslations("Catalog");
  const { filters, setSort } = useCatalogFilters();
  const value = filters.sort ?? "";

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">{t("sortLabel")}</span>
      <select
        aria-label={t("sortAriaLabel")}
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          setSort(next === "" ? null : isCatalogSortOption(next) ? next : null);
        }}
        className="h-11 rounded-xl border bg-card px-3 text-sm font-medium"
      >
        {(Object.keys(SORT_KEYS) as Array<"" | CatalogSortOption>).map((key) => (
          <option key={key || "default"} value={key}>
            {t(SORT_KEYS[key])}
          </option>
        ))}
      </select>
    </label>
  );
}
