import { describe, it, expect } from "vitest";
import { selectLeafCategories } from "./leaf-categories";
import type { Category } from "@/types/catalog";

function buildCategory(overrides: Partial<Category> = {}): Category {
  return {
    id: "cat-1",
    parentId: null,
    name: "Danh mục",
    slug: "danh-muc",
    description: null,
    imageUrl: null,
    displayOrder: 0,
    isActive: true,
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("selectLeafCategories", () => {
  it("excludes a category that is another category's parent", () => {
    const parent = buildCategory({ id: "parent", slug: "thoi-trang-nam", displayOrder: 0 });
    const child = buildCategory({ id: "child", parentId: "parent", slug: "ao-thun", displayOrder: 1 });
    const result = selectLeafCategories([parent, child]);
    expect(result.map((c) => c.slug)).toEqual(["ao-thun"]);
  });

  it("includes a top-level category that has no children", () => {
    const standalone = buildCategory({ id: "standalone", slug: "giay-dep", displayOrder: 2 });
    const result = selectLeafCategories([standalone]);
    expect(result.map((c) => c.slug)).toEqual(["giay-dep"]);
  });

  it("sorts the result by displayOrder ascending", () => {
    const b = buildCategory({ id: "b", slug: "b", displayOrder: 2 });
    const a = buildCategory({ id: "a", slug: "a", displayOrder: 1 });
    const result = selectLeafCategories([b, a]);
    expect(result.map((c) => c.slug)).toEqual(["a", "b"]);
  });

  it("matches the real seed hierarchy (5 leaves out of 6 categories)", () => {
    const categories: Category[] = [
      buildCategory({ id: "1", slug: "thoi-trang-nam", displayOrder: 0 }),
      buildCategory({ id: "2", slug: "thoi-trang-nu", displayOrder: 1 }),
      buildCategory({ id: "3", parentId: "1", slug: "ao-thun", displayOrder: 0 }),
      buildCategory({ id: "4", parentId: "1", slug: "quan-jean", displayOrder: 1 }),
      buildCategory({ id: "5", slug: "giay-dep", displayOrder: 2 }),
      buildCategory({ id: "6", slug: "phu-kien", displayOrder: 3 }),
    ];
    const result = selectLeafCategories(categories);
    // displayOrder is scoped per-parent in the real data (ao-thun/quan-jean
    // are siblings under thoi-trang-nam with their own 0/1 order, separate
    // from top-level siblings' 0/1/2/3), so ties across different parents
    // are expected here (thoi-trang-nu and quan-jean both have
    // displayOrder: 1). Array.prototype.sort is a stable sort (guaranteed
    // since ES2019), so ties keep their relative input order rather than
    // being resolved by any secondary key: after filtering out
    // "thoi-trang-nam", the remaining input order is
    // [thoi-trang-nu, ao-thun, quan-jean, giay-dep, phu-kien] — sorting
    // that by displayOrder (0, 1, 1, 2, 3) puts ao-thun first, then
    // preserves thoi-trang-nu before quan-jean on the tie.
    expect(result.map((c) => c.slug)).toEqual(["ao-thun", "thoi-trang-nu", "quan-jean", "giay-dep", "phu-kien"]);
  });
});
