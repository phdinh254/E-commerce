import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/layout/page-header";
import { DashboardMetrics } from "@/components/admin/dashboard-metrics";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.dashboard");
  return { title: t("title") };
}

/**
 * Server Component shell — only the static title/description need
 * `getTranslations`. The metric cards need client-side data fetching
 * (TanStack Query), so that piece is isolated in `<DashboardMetrics>`
 * rather than making this whole route a Client Component (mirrors the
 * storefront's `(store)/products/page.tsx` Server/Client split).
 */
export default async function AdminDashboardPage() {
  const t = await getTranslations("Admin.dashboard");
  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader title={t("title")} description={t("description")} />
      <div className="mt-6">
        <DashboardMetrics />
      </div>
    </div>
  );
}
