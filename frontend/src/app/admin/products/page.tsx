import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/layout/page-header";
import { AdminProductList } from "@/components/admin/products/admin-product-list";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.products");
  return { title: t("title") };
}

/**
 * Server Component shell — only the static title/description/create-button
 * need translations. The real product data needs client-side TanStack
 * Query fetching (search/filter/sort/pagination all live in
 * `AdminProductList`'s local state), so that piece is isolated in a Client
 * Component (mirrors `app/admin/page.tsx`'s DashboardMetrics split).
 * Replaces the previous mock `AdminResourcePage`/`commerceRepository`
 * wiring entirely — this route no longer touches mock data.
 */
export default async function AdminProductsPage() {
  const t = await getTranslations("Admin.products");
  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        title={t("title")}
        description={t("description")}
        action={
          <Link href="/admin/products/new" className={cn(buttonVariants({ size: "lg" }))}>
            <Plus aria-hidden="true" />
            {t("createButton")}
          </Link>
        }
      />
      <div className="mt-6">
        <AdminProductList />
      </div>
    </div>
  );
}
