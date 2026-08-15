"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/layout/container";
import { Section } from "@/components/layout/section";
import { ServicePromises } from "@/components/layout/site-footer";
import { LotusMotif } from "@/components/layout/lotus-motif";
import { CatalogProductGrid } from "@/components/catalog/catalog-product-grid";
import { CatalogProductGridSkeleton } from "@/components/catalog/catalog-states";
import { StatePanel } from "@/components/feedback/state-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { useCategories } from "@/lib/hooks/use-categories";
import { useHomeProducts } from "@/lib/hooks/use-home-products";
import { selectLeafCategories } from "@/lib/catalog/leaf-categories";
import { cn } from "@/lib/utils";

function CategoryTilesSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <Skeleton className="rounded-2xl lg:col-span-2 lg:row-span-2 lg:min-h-64" />
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-40 rounded-2xl lg:col-span-2" />
      ))}
    </div>
  );
}

export default function HomePage() {
  const categoriesQuery = useCategories();
  const { newest, featured, isLoading: productsLoading, isError: productsError, refetch: refetchProducts } = useHomeProducts();
  const leafCategories = selectLeafCategories(categoriesQuery.data ?? []);

  return (
    <>
      <section className="py-5 sm:py-7">
        <Container>
          <div className="relative min-h-[560px] overflow-hidden rounded-2xl border bg-card sm:min-h-[520px] lg:min-h-[600px]">
            <Image src="/images/hero-commerce.png" alt="SEN — thời trang thường ngày, chất liệu tự nhiên" fill priority sizes="(max-width: 1400px) 100vw, 1400px" className="object-cover object-[62%_center] dark:brightness-[0.72]" />
            <div className="absolute inset-0 bg-[linear-gradient(90deg,color-mix(in_oklch,var(--card)_98%,transparent)_0%,color-mix(in_oklch,var(--card)_88%,transparent)_37%,transparent_67%)]" />
            <LotusMotif className="pointer-events-none absolute -right-8 -top-8 hidden size-64 text-primary/15 sm:block" />
            <div className="relative z-10 flex min-h-[560px] max-w-xl flex-col justify-center px-6 py-16 sm:min-h-[520px] sm:px-10 lg:min-h-[600px] lg:px-16">
              <p className="text-sm font-semibold text-primary">Bộ sưu tập mới</p>
              <h1 className="mt-4 text-balance font-heading text-4xl font-semibold leading-[1.02] tracking-[-0.02em] sm:text-5xl lg:text-6xl">Trang phục thường ngày, may để mặc lâu dài.</h1>
              <p className="mt-5 max-w-md text-base leading-7 text-muted-foreground sm:text-lg">Chất liệu tự nhiên, form dáng gọn gàng, chọn lọc để mặc đi làm, đi chơi, mặc mỗi ngày mà không thấy chán.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/products" className={cn(buttonVariants({ size: "lg" }), "h-12 px-5")}>Khám phá sản phẩm<ArrowRight aria-hidden="true" /></Link>
                <Link href="/products?sort=newest" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 bg-card/85 px-5")}>Hàng mới về</Link>
              </div>
            </div>
          </div>
        </Container>
      </section>

      <Section className="pt-8">
        <div className="mb-7">
          <h2 className="font-heading text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">Mua theo nhu cầu</h2>
          <p className="mt-2 text-muted-foreground">Tìm đúng trang phục cho công việc, dạo phố và những ngày đặc biệt.</p>
        </div>
        {categoriesQuery.isLoading ? (
          <CategoryTilesSkeleton />
        ) : categoriesQuery.isError ? (
          <StatePanel kind="error" title="Không tải được danh mục" description="Vui lòng thử lại sau ít phút." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            {leafCategories.map((category, index) => (
              <Link
                key={category.id}
                href={`/products?category=${category.slug}`}
                className={cn(
                  "group relative overflow-hidden rounded-2xl border bg-card p-5 transition-colors hover:border-primary/45 hover:bg-accent/45",
                  index === 0 ? "lg:col-span-2 lg:row-span-2 lg:min-h-64" : "lg:col-span-2",
                )}
              >
                {category.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- external, host-unknown URL, same reasoning as CatalogProductCard
                  <img src={category.imageUrl} alt={category.name} loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover opacity-90 transition-transform duration-300 group-hover:scale-[1.03]" />
                ) : (
                  <LotusMotif className="absolute -right-6 -top-6 size-40 text-primary/10" />
                )}
                <div className="relative flex h-full flex-col justify-between gap-8">
                  <div>
                    <h3 className={cn("font-heading font-semibold tracking-[-0.01em]", index === 0 ? "text-2xl" : "text-lg")}>{category.name}</h3>
                    {category.description ? <p className="mt-2 text-sm leading-6 text-muted-foreground">{category.description}</p> : null}
                  </div>
                  <span className="flex items-center gap-2 text-sm font-medium text-primary">
                    Xem sản phẩm
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Section>

      <Section className="bg-card/55">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <h2 className="font-heading text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">Sản phẩm nổi bật</h2>
            <p className="mt-2 text-muted-foreground">Những lựa chọn được quan tâm nhiều trong tuần.</p>
          </div>
          <Link href="/products" className="hidden text-sm font-semibold text-primary sm:block">Xem tất cả</Link>
        </div>
        {productsLoading ? (
          <CatalogProductGridSkeleton count={4} />
        ) : productsError ? (
          <StatePanel kind="error" title="Không tải được sản phẩm" description="Vui lòng thử lại sau ít phút." actionLabel="Thử lại" onRetry={refetchProducts} />
        ) : featured.length === 0 ? (
          <StatePanel kind="empty" title="Chưa có sản phẩm nổi bật" description="Ghé lại sau, danh sách sẽ sớm được cập nhật." />
        ) : (
          <CatalogProductGrid products={featured} />
        )}
      </Section>

      <Section>
        <div className="grid overflow-hidden rounded-2xl border bg-card lg:grid-cols-[0.9fr_1.1fr]">
          <div className="flex flex-col justify-center p-7 sm:p-10 lg:p-14">
            <h2 className="text-balance font-heading text-3xl font-semibold tracking-[-0.02em] sm:text-4xl">Vải tốt, đường may chắc, mặc là thấy khác.</h2>
            <p className="mt-4 max-w-lg leading-7 text-muted-foreground">SEN chọn chất liệu tự nhiên và form dáng gọn gàng, ưu tiên độ bền và cảm giác mặc thoải mái hơn là chạy theo xu hướng ngắn hạn.</p>
            <Link href="/products" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "mt-7 w-fit")}>Khám phá bộ sưu tập<ArrowRight aria-hidden="true" /></Link>
          </div>
          <div className="relative min-h-80 bg-muted lg:min-h-[500px]">
            <Image src="/images/smartwatch-silver.png" alt="Chi tiết chất liệu và đường may sản phẩm SEN" fill sizes="(max-width: 1024px) 100vw, 55vw" className="object-cover" />
          </div>
        </div>
      </Section>

      <Section className="pt-4">
        <div className="mb-8">
          <h2 className="font-heading text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">Mới về</h2>
          <p className="mt-2 text-muted-foreground">Thiết kế mới nhất, vừa lên kệ.</p>
        </div>
        {productsLoading ? (
          <CatalogProductGridSkeleton count={4} />
        ) : productsError ? (
          <StatePanel kind="error" title="Không tải được sản phẩm" description="Vui lòng thử lại sau ít phút." actionLabel="Thử lại" onRetry={refetchProducts} />
        ) : newest.length === 0 ? (
          <StatePanel kind="empty" title="Chưa có sản phẩm mới" description="Ghé lại sau, danh sách sẽ sớm được cập nhật." />
        ) : (
          <CatalogProductGrid products={newest} />
        )}
      </Section>

      <Section className="pb-8">
        <div className="relative overflow-hidden rounded-2xl bg-primary px-6 py-10 text-primary-foreground sm:px-10">
          <LotusMotif className="pointer-events-none absolute -right-10 -top-10 size-56 text-primary-foreground/15" />
          <h2 className="relative font-heading text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">Vì sao chọn SEN</h2>
          <div className="relative mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-primary-foreground/20 sm:grid-cols-4">
            {["Chất liệu tự nhiên", "Đổi trả 30 ngày", "Giao hàng toàn quốc", "Hỗ trợ nhanh"].map((value) => (
              <div key={value} className="grid min-h-24 place-items-center bg-primary px-4 text-center text-base font-semibold tracking-[-0.01em] sm:text-lg">{value}</div>
            ))}
          </div>
        </div>
      </Section>
      <Container><ServicePromises /></Container>
    </>
  );
}
