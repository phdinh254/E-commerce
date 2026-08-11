import Link from "next/link";
import { SearchX } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { buttonVariants } from "@/components/ui/button";

export default async function ProductNotFound() {
  const t = await getTranslations("Product");

  return (
    <Container className="py-20 text-center sm:py-28">
      <SearchX className="mx-auto size-10 text-muted-foreground" aria-hidden="true" />
      <h1 className="mt-5 text-3xl font-semibold tracking-[-0.04em]">{t("metadataNotFoundTitle")}</h1>
      <p className="mx-auto mt-3 max-w-md text-muted-foreground">{t("notFoundDescription")}</p>
      <Link href="/products" className={buttonVariants({ className: "mt-7" })}>
        {t("backToCatalog")}
      </Link>
    </Container>
  );
}
