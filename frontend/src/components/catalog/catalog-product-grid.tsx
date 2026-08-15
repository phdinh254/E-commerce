import { CatalogProductCard } from "@/components/catalog/catalog-product-card";
import type { CatalogProduct } from "@/types/catalog";

export function CatalogProductGrid({ products }: { products: CatalogProduct[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-3 xl:grid-cols-4 xl:gap-x-6">
      {products.map((product) => (
        <CatalogProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}
