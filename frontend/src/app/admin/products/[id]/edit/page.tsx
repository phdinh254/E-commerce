import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { AdminProductEditView } from "@/components/admin/products/admin-product-edit-view";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.productForm");
  return { title: t("editTitle") };
}

/**
 * Real GET /products/admin/:id-backed edit page, replacing the previous
 * mock `commerceRepository.getProducts()` lookup entirely. Data
 * fetching/loading/404 handling lives in the Client Component
 * `AdminProductEditView` (see that file) so this route stays a Server
 * Component for its static header. Extension point for later Ch22
 * subagents (images/variants/attributes, B219-B221): add additional
 * sections/tabs below `<AdminProductEditView>` inside this same page, or
 * inside `AdminProductEditView` once a product is loaded — this file
 * intentionally does not build any stub UI for those yet.
 */
export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations("Admin.productForm");
  return (
    <div className="mx-auto max-w-[1400px]">
      <Link href="/admin/products" className={cn(buttonVariants({ variant: "ghost" }), "mb-4")}>
        <ChevronLeft aria-hidden="true" />
        {t("backToList")}
      </Link>
      <PageHeader title={t("editTitle")} description={t("editDescription")} />
      <div className="mt-6 max-w-3xl">
        <AdminProductEditView id={id} />
      </div>
    </div>
  );
}
