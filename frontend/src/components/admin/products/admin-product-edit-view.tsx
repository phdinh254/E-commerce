"use client";

import { useTranslations } from "next-intl";
import { isAxiosError } from "axios";
import { Skeleton } from "@/components/ui/skeleton";
import { StatePanel } from "@/components/feedback/state-panel";
import { ProductForm } from "@/components/admin/products/product-form";
import { ProductImagesManager } from "@/components/admin/products/product-images-manager";
import { ProductVariantsManager } from "@/components/admin/products/product-variants-manager";
import { ProductAttributesManager } from "@/components/admin/products/product-attributes-manager";
import { useAdminProductDetail } from "@/lib/hooks/use-admin-product-detail";

function EditFormSkeleton() {
  const t = useTranslations("Admin.productForm");
  return (
    <div className="space-y-4" role="status" aria-label={t("loading")}>
      <Skeleton className="h-10 w-full max-w-md" />
      <Skeleton className="h-10 w-full max-w-md" />
      <Skeleton className="h-10 w-full max-w-md" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-10 w-32" />
    </div>
  );
}

/** Client boundary for the edit route: fetches the real product via
 * `GET /products/admin/:id` and handles loading/404/generic-error states
 * before handing the loaded product to the shared `ProductForm`. Keeping
 * this isolated lets `app/admin/products/[id]/edit/page.tsx` stay a Server
 * Component for its static title (mirrors DashboardMetrics/CatalogPage). */
export function AdminProductEditView({ id }: { id: string }) {
  const t = useTranslations("Admin.productForm");
  const errors = useTranslations("Errors");
  const common = useTranslations("Common");
  const { data, isPending, isError, error, isFetching, refetch } = useAdminProductDetail(id);

  if (isPending) {
    return <EditFormSkeleton />;
  }

  const status = isAxiosError(error) ? error.response?.status : undefined;

  if (status === 404) {
    return (
      <StatePanel
        kind="notFound"
        title={t("notFoundTitle")}
        description={t("notFoundDescription")}
        actionLabel={t("backToListLink")}
        actionHref="/admin/products"
      />
    );
  }

  if (isError || !data) {
    return (
      <StatePanel
        kind="error"
        title={t("genericError")}
        description={errors("connection")}
        actionLabel={isFetching ? common("retrying") : common("retry")}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <>
      <ProductForm product={data} />
      <ProductImagesManager productId={data.id} />
      <ProductVariantsManager productId={data.id} />
      <ProductAttributesManager productId={data.id} />
    </>
  );
}
