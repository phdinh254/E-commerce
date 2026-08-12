"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ImageOff, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatePanel } from "@/components/feedback/state-panel";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { formatVnd } from "@/components/commerce/price-display";
import { useCategories } from "@/lib/hooks/use-categories";
import { useAdminProducts } from "@/lib/hooks/use-admin-products";
import { useDeleteAdminProduct } from "@/lib/hooks/use-delete-admin-product";
import { useDebouncedValue, SEARCH_DEBOUNCE_MS } from "@/lib/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import type { ProductApiSortField, ProductApiSortOrder } from "@/types/catalog";

const PAGE_SIZE = 20;

type StatusFilter = "all" | "active" | "inactive";
type SortValue = `${ProductApiSortField}:${ProductApiSortOrder}`;

const SORT_OPTIONS: Array<{ value: SortValue; labelKey: string }> = [
  { value: "createdAt:DESC", labelKey: "sortCreatedAtDesc" },
  { value: "createdAt:ASC", labelKey: "sortCreatedAtAsc" },
  { value: "name:ASC", labelKey: "sortNameAsc" },
  { value: "name:DESC", labelKey: "sortNameDesc" },
  { value: "price:ASC", labelKey: "sortPriceAsc" },
  { value: "price:DESC", labelKey: "sortPriceDesc" },
];

function ListSkeleton() {
  const t = useTranslations("Admin.products");
  return (
    <div className="rounded-2xl border bg-card" role="status" aria-label={t("title")}>
      <div className="space-y-3 p-4">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export function AdminProductList() {
  const t = useTranslations("Admin.products");
  const errors = useTranslations("Errors");
  const common = useTranslations("Common");

  const [page, setPage] = useState(1);
  const [searchDraft, setSearchDraft] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortValue, setSortValue] = useState<SortValue>("createdAt:DESC");

  const debouncedSearch = useDebouncedValue(searchDraft.trim(), SEARCH_DEBOUNCE_MS);
  const [sortBy, sortOrder] = sortValue.split(":") as [ProductApiSortField, ProductApiSortOrder];

  const categoriesQuery = useCategories();

  const query = useMemo(
    () => ({
      page,
      limit: PAGE_SIZE,
      search: debouncedSearch || undefined,
      categoryId: categoryId || undefined,
      sortBy,
      sortOrder,
    }),
    [page, debouncedSearch, categoryId, sortBy, sortOrder],
  );

  const { data, isPending, isError, isFetching, refetch } = useAdminProducts(query);
  const deleteProduct = useDeleteAdminProduct();

  const items = data?.items ?? [];
  const filteredItems =
    statusFilter === "all" ? items : items.filter((item) => (statusFilter === "active" ? item.isActive : !item.isActive));

  const hasActiveFilter = Boolean(debouncedSearch || categoryId || statusFilter !== "all");
  const isTrueEmpty = Boolean(data) && data!.meta.total === 0 && !hasActiveFilter;
  const isNoResults = Boolean(data) && (data!.meta.total === 0 || filteredItems.length === 0) && hasActiveFilter;

  function resetToFirstPage() {
    setPage(1);
  }

  async function handleDelete(id: string) {
    try {
      await deleteProduct.mutateAsync(id);
      toast.success(t("deleteSuccess"));
    } catch (error) {
      toast.error(getApiErrorMessage(error));
      throw error;
    }
  }

  if (isPending) {
    return <ListSkeleton />;
  }

  if (isError || !data) {
    return (
      <StatePanel
        kind="error"
        title={t("loadErrorTitle")}
        description={errors("connection")}
        actionLabel={isFetching ? common("retrying") : common("retry")}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            value={searchDraft}
            onChange={(event) => {
              setSearchDraft(event.target.value);
              resetToFirstPage();
            }}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchLabel")}
            className="h-10 pl-9"
          />
        </div>

        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t("categoryFilterLabel")}</span>
          <select
            aria-label={t("categoryFilterLabel")}
            value={categoryId}
            onChange={(event) => {
              setCategoryId(event.target.value);
              resetToFirstPage();
            }}
            className="h-10 rounded-lg border bg-card px-3 text-sm"
          >
            <option value="">{t("categoryFilterAll")}</option>
            {(categoriesQuery.data ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t("statusFilterLabel")}</span>
          <select
            aria-label={t("statusFilterLabel")}
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as StatusFilter);
              resetToFirstPage();
            }}
            className="h-10 rounded-lg border bg-card px-3 text-sm"
          >
            <option value="all">{t("statusFilterAll")}</option>
            <option value="active">{t("statusFilterActive")}</option>
            <option value="inactive">{t("statusFilterInactive")}</option>
          </select>
        </label>

        <label className="flex items-center gap-2 text-sm sm:ml-auto">
          <span className="text-muted-foreground">{t("sortLabel")}</span>
          <select
            aria-label={t("sortAriaLabel")}
            value={sortValue}
            onChange={(event) => {
              setSortValue(event.target.value as SortValue);
              resetToFirstPage();
            }}
            className="h-10 rounded-lg border bg-card px-3 text-sm"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {t(option.labelKey)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {isTrueEmpty ? (
        <StatePanel kind="empty" title={t("emptyTitle")} description={t("emptyDescription")} actionLabel={t("createButton")} actionHref="/admin/products/new" />
      ) : isNoResults ? (
        <StatePanel
          kind="notFound"
          title={t("noResultsTitle")}
          description={t("noResultsDescription")}
          actionLabel={t("clearFilters")}
          onRetry={() => {
            setSearchDraft("");
            setCategoryId("");
            setStatusFilter("all");
            resetToFirstPage();
          }}
        />
      ) : (
        <div className="rounded-2xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("columnProduct")}</TableHead>
                <TableHead>{t("columnSku")}</TableHead>
                <TableHead>{t("columnPrice")}</TableHead>
                <TableHead>{t("columnCategory")}</TableHead>
                <TableHead>{t("columnStatus")}</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">{t("columnActionsLabel")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredItems.map((product) => (
                <TableRow key={product.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      {product.thumbnailUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- external, host-unknown URL; see CatalogProductCard
                        <img
                          src={product.thumbnailUrl}
                          alt={t("thumbnailAlt", { name: product.name })}
                          loading="lazy"
                          decoding="async"
                          className="size-10 shrink-0 rounded-lg object-cover"
                        />
                      ) : (
                        <span
                          className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"
                          aria-label={t("thumbnailFallback")}
                        >
                          <ImageOff className="size-4" aria-hidden="true" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="max-w-xs truncate font-medium">{product.name}</p>
                        {product.isFeatured ? (
                          <Badge variant="secondary" className="mt-1">
                            {t("featuredBadge")}
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{product.sku}</TableCell>
                  <TableCell className="text-sm">{formatVnd(product.price)}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{product.category?.name ?? t("noCategory")}</TableCell>
                  <TableCell>
                    <Badge variant={product.isActive ? "default" : "outline"}>
                      {product.isActive ? t("statusActive") : t("statusInactive")}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <Link href={`/admin/products/${product.id}/edit`} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
                        {t("editLink")}
                      </Link>
                      <ConfirmDialog
                        triggerLabel={t("deleteButton")}
                        title={t("deleteDialogTitle")}
                        description={t("deleteDialogDescription", { name: product.name })}
                        confirmLabel={t("deleteConfirm")}
                        destructive
                        showDefaultSuccessToast={false}
                        onConfirm={() => handleDelete(product.id)}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="flex items-center justify-between border-t p-4">
            <p className="text-xs text-muted-foreground">{t("pageInfo", { page: data.meta.page, totalPages: Math.max(1, data.meta.totalPages) })}</p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={data.meta.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {t("prevPage")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={data.meta.page >= data.meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                {t("nextPage")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
