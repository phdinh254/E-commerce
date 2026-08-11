import { normalizeLocale } from "@/i18n/locale";

export const queryKeys = {
  auth: { me: ["auth", "me"] as const },
  products: {
    all: ["products"] as const,
    list: (locale: string, filters: Record<string, unknown>) => ["products", "list", normalizeLocale(locale), filters] as const,
    detail: (locale: string, slug: string) => ["products", "detail", normalizeLocale(locale), slug] as const,
    variants: (locale: string, productId: string) => ["products", "variants", normalizeLocale(locale), productId] as const,
    images: (productId: string) => ["products", "images", productId] as const,
    options: (locale: string, productId: string) => ["products", "options", normalizeLocale(locale), productId] as const,
    attributes: (locale: string, productId: string) => ["products", "attributes", normalizeLocale(locale), productId] as const,
    related: (locale: string, categoryId: string) => ["products", "related", normalizeLocale(locale), categoryId] as const,
  },
  categories: {
    all: (locale: string) => ["categories", normalizeLocale(locale)] as const,
  },
  orders: {
    all: ["orders"] as const,
    detail: (id: string) => ["orders", "detail", id] as const,
  },
  cart: {
    detail: ["cart"] as const,
  },
  coupons: {
    featured: (limit?: number) => ["coupons", "featured", limit ?? null] as const,
  },
  payments: {
    status: (orderId: string) => ["payments", "status", orderId] as const,
  },
  addresses: {
    all: ["addresses"] as const,
  },
  admin: { resource: (name: string) => ["admin", name] as const },
};
