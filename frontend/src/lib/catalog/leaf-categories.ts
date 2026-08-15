import type { Category } from "@/types/catalog";

/**
 * A category with directly-assigned products, safe to link a product
 * listing to. The backend's category filter is exact-match only (no
 * descendant expansion — see products.repository.ts), so a category that
 * only exists to group other categories (e.g. "Thời trang nam" grouping
 * "Áo thun"/"Quần jean") would render an empty /products page if linked
 * to directly. A category is treated as a leaf when no other category in
 * the same list names it as a parent.
 */
export function selectLeafCategories(categories: Category[]): Category[] {
  const parentIds = new Set(categories.map((category) => category.parentId).filter((id): id is string => id !== null));
  return categories
    .filter((category) => !parentIds.has(category.id))
    .sort((a, b) => a.displayOrder - b.displayOrder);
}
