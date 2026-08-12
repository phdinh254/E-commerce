import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ProductForm } from "@/components/admin/products/product-form";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.productForm");
  return { title: t("createTitle") };
}

export default async function NewProductPage() {
  const t = await getTranslations("Admin.productForm");
  return (
    <div className="mx-auto max-w-[1400px]">
      <Link href="/admin/products" className={cn(buttonVariants({ variant: "ghost" }), "mb-4")}>
        <ChevronLeft aria-hidden="true" />
        {t("backToList")}
      </Link>
      <PageHeader title={t("createTitle")} description={t("createDescription")} />
      <div className="mt-6 max-w-3xl">
        <ProductForm />
      </div>
    </div>
  );
}
