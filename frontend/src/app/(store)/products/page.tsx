import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { CatalogPage } from "@/components/catalog/catalog-page";
import { Container } from "@/components/layout/container";
import { CatalogProductGridSkeleton } from "@/components/catalog/catalog-states";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Catalog");
  return {
    title: t("metadataTitle"),
    description: t("metadataDescription"),
  };
}

// `CatalogPage` reads the URL via `useSearchParams()` (see
// lib/catalog/use-catalog-filters.ts) — Next.js requires a Suspense
// boundary around any client component using that hook so the route can
// still be statically shelled instead of opting the whole page out of
// static rendering.
export default async function ProductsPage() {
  const accessibility = await getTranslations("Accessibility");
  return (
    <Suspense
      fallback={
        <Container className="py-8 sm:py-10 lg:py-12" aria-label={accessibility("loadingProducts")}>
          <CatalogProductGridSkeleton />
        </Container>
      }
    >
      <CatalogPage />
    </Suspense>
  );
}
