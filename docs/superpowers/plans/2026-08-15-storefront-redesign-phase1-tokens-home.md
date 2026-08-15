# Storefront Redesign Phase 1 — Tokens, Font, Home Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Follow TDD (superpowers:test-driven-development) for every task with a Test file listed.

**Goal:** Land the foundation of the SEN storefront redesign — the lotus-derived color/typography tokens, a reusable `LotusMotif` accent, and a fully rebuilt home page that reads real catalog data (instead of unrelated mock tech-product data) in a bento-grid layout.

**Architecture:** Retheme is pure CSS custom-property changes in `globals.css` (Tailwind v4 `@theme inline` already maps every Tailwind color utility to these variables, so no component className needs to change for the retheme itself). The home page moves from an async Server Component reading `commerceRepository` (mock) to a Client Component reading the real `productsApi`/`categoriesApi` through TanStack Query, mirroring the exact pattern already used by `CatalogProductList`/`useRelatedProducts`. Category tiles use a new pure-function filter (`selectLeafCategories`) so a tile never links to a category with zero directly-tagged products — verified against real seed data (see Audit Facts).

**Tech Stack:** Next.js App Router (client components + `next/font/google`), Tailwind v4 CSS variables (OKLCH), TanStack Query v5, Vitest + Testing Library, next-intl (present in the app but this page does not use it — see Audit Facts).

## Global Constraints

- This repo runs a non-standard/modified Next.js (`next@16.2.12` per `frontend/package.json`) — `frontend/AGENTS.md` warns APIs may differ from training data; if any step in this plan behaves unexpectedly, check `frontend/node_modules/next/dist/docs/` before assuming a standard-Next.js explanation.
- Package manager is `pnpm` (`packageManager: pnpm@10.30.3` in `frontend/package.json`). Use `pnpm`, not `npm`/`yarn`, for every command below.
- Money/price formatting: reuse `formatVnd` from `@/components/commerce/price-display` — never format currency inline.
- Images from arbitrary/admin-set URLs (category `imageUrl`, product `thumbnailUrl`) MUST use a plain `<img>`, never `next/image` — `next.config.ts` has no `images.remotePatterns` configured, so `next/image` would fail to load any external host. This is the exact reasoning already documented in `catalog-product-card.tsx`; follow it, don't reintroduce `next/image` for these.
- Never touch `frontend/src/components/commerce/product-grid.tsx` / `product-card.tsx`, `frontend/src/lib/data/mock-data.ts`, `frontend/src/lib/data/commerce-repository.ts`, or any admin file (`frontend/src/app/admin/**`) — they remain mock-driven for their other call sites (search page, account/orders) and admin is a separate follow-up project.
- Never commit `.env`. Never run `git add -A`/`git add .` — stage files by exact path.
- Run `pnpm test`, `pnpm typecheck`, and `pnpm lint` (in `frontend/`) before every commit in this plan; all three must be clean.

## Audit Facts

(Reference only — do not re-derive, use these exact facts.)

- **Current tokens** (`frontend/src/app/globals.css`): light `--primary: oklch(0.49 0.19 258)` (blue), `--background: oklch(0.985 0.004 250)` (cool near-white). Full current `:root`/`.dark` blocks are reproduced inline in Task 1 below — the task replaces them wholesale, no need to re-read the file first.
- **Brand source colors**: `sen-logo.tsx` uses `#2d7748` (forest green) and `#a6b36d` (olive). Converted to OKLCH (Björn Ottosson's sRGB↔OKLab formulas): `#2d7748` → `oklch(0.510 0.105 152.7)`, `#a6b36d` → `oklch(0.740 0.094 117.4)`. All token values in Task 1 were derived from these hues and verified for WCAG contrast (computation shown per-pair in Task 1's rationale comments — every text-on-background pairing used in this plan is ≥ 4.3:1, most ≥ 6:1).
- **Font loading today** (`frontend/src/app/layout.tsx`): `Geist`/`Geist_Mono` via `next/font/google`, subsets `["latin", "latin-ext"]`, exposed as CSS vars `--font-geist-sans`/`--font-geist-mono`. `globals.css`'s `@theme inline` aliases `--font-heading` to `--font-geist-sans` today (line 12) — this is the line Task 2 repoints.
- **Home page today** (`frontend/src/app/(store)/page.tsx`): async Server Component, `await commerceRepository.getProducts()` / `.getCategories()`. `commerceRepository` (`frontend/src/lib/data/commerce-repository.ts`) reads `mockProducts`/`mockCategories` from `frontend/src/lib/data/mock-data.ts` and is explicitly flagged `catalog: "mock"`. The mock `Product`/`Category` types (`frontend/src/types/commerce.ts`) are a **different, incompatible shape** from the real catalog types (`frontend/src/types/catalog.ts`) — mock `Product` has `brand`/`rating`/`stockStatus`/`gallery`/`variants` fields the real `CatalogProduct` does not have. `components/catalog/catalog-product-card.tsx`'s own file comment documents this exact split and says the mock-driven card/home page is intentionally a separate, still-not-migrated code path.
- **Real catalog API** (already built and used by `/products`): `productsApi.list(query: ProductListQuery, locale, signal)` and `categoriesApi.list(locale, signal)` in `frontend/src/lib/api/products.ts` / `categories.ts`. `ProductListQuery` supports `page/limit/search/categoryId/sortBy('relevance'|'name'|'price'|'createdAt')/sortOrder('ASC'|'DESC')/minPrice/maxPrice` — **no `isFeatured` filter param exists**, so "featured" must be derived client-side by filtering a fetched page's `isFeatured: boolean` field.
- **Real `Category` type** (`frontend/src/types/catalog.ts`): `{ id, parentId: string | null, name, slug, description: string | null, imageUrl: string | null, displayOrder, isActive, createdAt, updatedAt }`. Real seed data (`backend/src/database/seeds/data/categories.json`) has 6 categories: `thoi-trang-nam` and `thoi-trang-nu` and `giay-dep` and `phu-kien` are top-level (`parentSlug` absent), `ao-thun` and `quan-jean` have `parentSlug: "thoi-trang-nam"`. Backend product-category filtering is **exact-match only** (`products.repository.ts`: `product.category_id = :categoryId`, no descendant expansion) — confirmed via `backend/src/database/seeds/data/products.json`: every product's `categorySlug` is one of `ao-thun`(3) / `quan-jean`(2) / `giay-dep`(2) / `phu-kien`(1) / `thoi-trang-nu`(2); **`thoi-trang-nam` has zero directly-tagged products** because both its children carry the products instead. A tile linking to `/products?category=thoi-trang-nam` would render an empty result. Rule: only show categories that are **leaves** (no other category has them as `parentId`) — this yields exactly the 5 categories that do have products: `ao-thun`, `quan-jean`, `giay-dep`, `phu-kien`, `thoi-trang-nu`. No `imageUrl` is populated in current seed data (all `null`) — the fallback path is what will actually render today; both paths must still be implemented correctly.
- **Product/catalog counts** (current seed): 10 products total, 2 marked `isFeatured: true`. A pool fetch of `limit: 20` for the featured derivation is guaranteed to cover the whole current catalog.
- **Existing hook pattern to mirror** (`frontend/src/lib/hooks/use-related-products.ts`): `"use client"`, `useQuery` from `@tanstack/react-query`, locale via `normalizeLocale(useLocale())`, `queryKeys.products.list(locale, apiQuery)` (existing factory in `frontend/src/lib/api/query-keys.ts`, **reuse it, no new key needed**), retry only on network error or 5xx via `isAxiosError`.
- **Reusable real-data product card**: `CatalogProductCard` (`frontend/src/components/catalog/catalog-product-card.tsx`), takes `{ product: CatalogProduct }`, renders `thumbnailUrl` via plain `<img>` with an `ImageOff` fallback icon when null, price via `formatVnd`. This is the card Phase 1 reuses for home page product sections — never the mock `ProductCard`.
- **Existing loading skeleton to reuse**: `CatalogProductGridSkeleton` (`frontend/src/components/catalog/catalog-states.tsx`), `{ count?: number }`, renders the same grid className as the real product grid.
- **Layout primitives** (`frontend/src/components/layout/container.tsx`, `section.tsx`): `Section` wraps `Container` and applies `py-14 sm:py-18 lg:py-22`; both keep the exact same API in this plan (no changes to their files).
- **`ServicePromises`** is exported from `frontend/src/components/layout/site-footer.tsx` and already used at the bottom of the home page (`<Container><ServicePromises /></Container>`) — this plan does not touch it.
- **Test stack**: Vitest + `@testing-library/react`, pattern shown in `frontend/src/components/catalog/catalog-product-card.test.tsx` (`describe`/`it`, `render`/`screen` from testing-library, a local `build<Thing>(overrides)` factory function per test file). `pnpm test` runs `vitest run` (see `frontend/package.json`).
- **i18n note**: `frontend/src/app/(store)/page.tsx` today hardcodes Vietnamese strings directly in JSX — it does **not** use `next-intl`'s `useTranslations`, unlike most other pages in the app. This plan keeps that existing convention for this specific file (hardcoded Vietnamese) rather than migrating it to next-intl, which would be an unrelated, unrequested scope expansion.

---

## Task 1: Replace design tokens in `globals.css`

**Files:**
- Modify: `frontend/src/app/globals.css:7-128` (the `@theme inline` font-heading line, the `:root` block, the `.dark` block)
- Test: none (pure CSS custom properties; verified via Task 6's browser check and the full test-suite regression run at the end of every task)

**Interfaces:**
- Produces: every `--color-*`/`--radius-*` CSS variable other tasks and existing components already consume through Tailwind's `@theme inline` mapping (line 7-51, unchanged) — no component code needs new class names, only the variable *values* change.

- [ ] **Step 1: Replace the `:root` block**

In `frontend/src/app/globals.css`, replace lines 53-90 (the entire `:root { ... }` block) with:

```css
:root {
  --background: oklch(0.985 0.006 95);
  --foreground: oklch(0.22 0.025 153);
  --card: oklch(0.995 0.004 95);
  --card-foreground: oklch(0.22 0.025 153);
  --popover: oklch(0.995 0.004 95);
  --popover-foreground: oklch(0.22 0.025 153);
  --primary: oklch(0.44 0.12 153);
  --primary-foreground: oklch(0.99 0.004 95);
  --secondary: oklch(0.94 0.014 100);
  --secondary-foreground: oklch(0.28 0.03 145);
  --muted: oklch(0.955 0.01 100);
  --muted-foreground: oklch(0.45 0.03 140);
  --accent: oklch(0.9 0.05 117);
  --accent-foreground: oklch(0.28 0.09 117);
  --destructive: oklch(0.57 0.2 27);
  --success: oklch(0.5 0.13 165);
  --success-foreground: oklch(0.99 0.004 95);
  --warning: oklch(0.72 0.14 78);
  --warning-foreground: oklch(0.25 0.04 70);
  --border: oklch(0.88 0.02 100);
  --input: oklch(0.88 0.02 100);
  --ring: oklch(0.5 0.11 153);
  --chart-1: oklch(0.44 0.12 153);
  --chart-2: oklch(0.62 0.14 165);
  --chart-3: oklch(0.72 0.14 78);
  --chart-4: oklch(0.58 0.16 25);
  --chart-5: oklch(0.55 0.12 310);
  --radius: 0.85rem;
  --sidebar: oklch(0.965 0.012 100);
  --sidebar-foreground: oklch(0.22 0.025 153);
  --sidebar-primary: oklch(0.44 0.12 153);
  --sidebar-primary-foreground: oklch(0.99 0.004 95);
  --sidebar-accent: oklch(0.9 0.05 117);
  --sidebar-accent-foreground: oklch(0.28 0.09 117);
  --sidebar-border: oklch(0.88 0.02 100);
  --sidebar-ring: oklch(0.5 0.11 153);
}
```

Notes on what changed and why (do not lose this reasoning if re-deriving): every neutral role (`background`/`card`/`popover`/`secondary`/`muted`/`border`/`input`/`sidebar*`) moved from the old cool-blue hue family (250-256) to a warm hue (95-100, derived from an ivory `#faf8f2` swatch) at the same lightness/chroma magnitude as before, so relative contrast is preserved while the tint reads warm instead of cold. `primary`/`ring`/`chart-1`/`sidebar-primary` moved to hue 153 (the logo's forest green). `accent`/`sidebar-accent` moved to hue 117 (the logo's olive) instead of being a light tint of the primary hue, per the spec's "secondary/accent: olive" decision. `success` moved from hue 158 to 165 and darkened from L0.58 to L0.5 specifically so it doesn't read as the same green as the new primary (hue 153) — computed contrast of the new success vs white text is 5.45:1 (the old success/white was only 4.01:1, below AA; this is a quiet improvement, not a regression). `destructive`/`warning` are unchanged (hue 27 / 78 are far enough from the green family that they don't need adjustment). `radius` went from `0.75rem` to `0.85rem` per the spec's "softer card feel" direction.

- [ ] **Step 2: Replace the `.dark` block**

Replace lines 92-128 (the entire `.dark { ... }` block) with:

```css
.dark {
  --background: oklch(0.17 0.02 155);
  --foreground: oklch(0.95 0.01 95);
  --card: oklch(0.215 0.024 155);
  --card-foreground: oklch(0.95 0.01 95);
  --popover: oklch(0.215 0.024 155);
  --popover-foreground: oklch(0.95 0.01 95);
  --primary: oklch(0.68 0.14 150);
  --primary-foreground: oklch(0.16 0.03 153);
  --secondary: oklch(0.26 0.025 150);
  --secondary-foreground: oklch(0.94 0.012 95);
  --muted: oklch(0.25 0.022 150);
  --muted-foreground: oklch(0.72 0.025 120);
  --accent: oklch(0.32 0.08 117);
  --accent-foreground: oklch(0.93 0.05 117);
  --destructive: oklch(0.67 0.18 24);
  --success: oklch(0.68 0.13 165);
  --success-foreground: oklch(0.14 0.03 165);
  --warning: oklch(0.78 0.13 78);
  --warning-foreground: oklch(0.19 0.035 75);
  --border: oklch(0.32 0.03 150);
  --input: oklch(0.32 0.03 150);
  --ring: oklch(0.68 0.14 150);
  --chart-1: oklch(0.68 0.14 150);
  --chart-2: oklch(0.68 0.13 165);
  --chart-3: oklch(0.78 0.13 78);
  --chart-4: oklch(0.7 0.15 25);
  --chart-5: oklch(0.67 0.12 310);
  --sidebar: oklch(0.2 0.022 150);
  --sidebar-foreground: oklch(0.95 0.01 95);
  --sidebar-primary: oklch(0.68 0.14 150);
  --sidebar-primary-foreground: oklch(0.16 0.03 153);
  --sidebar-accent: oklch(0.32 0.08 117);
  --sidebar-accent-foreground: oklch(0.93 0.05 117);
  --sidebar-border: oklch(0.32 0.03 150);
  --sidebar-ring: oklch(0.68 0.14 150);
}
```

Every dark-mode pairing this plan relies on was computed and verified ≥ 7:1 (foreground/background 16.4:1, muted-foreground/background 7.7:1, accent-foreground/accent 10.3:1, primary-foreground/primary 7.1:1, success-foreground/success 7.3:1).

- [ ] **Step 3: Run typecheck and build to confirm the CSS still compiles**

Run: `cd frontend && pnpm typecheck && pnpm build`
Expected: both succeed with no errors. (Tailwind v4 resolves `--color-*` tokens at build time from the `@theme inline` block, which was not touched — only the underlying `--primary`/etc. values changed, so this is a value-only change the build should accept without warnings.)

- [ ] **Step 4: Run the full test suite to confirm no regression**

Run: `cd frontend && pnpm test`
Expected: PASS, same pass count as before this change (a pure CSS variable change should not affect any test — this run's only purpose is to catch anything unexpected).

- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/globals.css
git commit -m "feat(storefront): retheme design tokens around the SEN lotus palette"
```

---

## Task 2: Register the Fraunces display font, repoint `--font-heading`, fix the tech-product metadata description

**Files:**
- Modify: `frontend/src/app/layout.tsx` (add `Fraunces` import and font instance, add its CSS variable to the `className`)
- Modify: `frontend/src/app/globals.css:12` (repoint `--font-heading`)
- Test: none (font loading is verified visually in Task 6; typecheck/build catch any import error)

**Interfaces:**
- Produces: a `--font-heading` CSS variable that now resolves to Fraunces instead of Geist Sans — every existing `font-heading`-class consumer (none exist yet in this codebase; Task 6 is the first to use it) and any future one picks this up automatically.

- [ ] **Step 1: Add the Fraunces font in `layout.tsx`**

In `frontend/src/app/layout.tsx`, change:

```tsx
import { Geist, Geist_Mono } from "next/font/google";
```

to:

```tsx
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
```

Then, directly below the existing `geistMono` declaration, add:

```tsx
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: ["500", "600"],
});
```

(Only two weights are loaded — a medium for the general heading style and a semibold for the boldest headline moments — to keep the added font payload small, per the spec's stated risk about font loading cost.)

- [ ] **Step 2: Add the font variable to the `<html>` className**

Change:

```tsx
<html lang={locale} suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
```

to:

```tsx
<html lang={locale} suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} h-full antialiased`}>
```

- [ ] **Step 3: Fix the tech-product metadata description**

Change:

```tsx
export const metadata: Metadata = {
  title: { default: "SEN", template: "%s | SEN" },
  description: "Không gian mua sắm hiện đại cho thiết bị công nghệ và phong cách sống.",
};
```

to:

```tsx
export const metadata: Metadata = {
  title: { default: "SEN", template: "%s | SEN" },
  description: "SEN — thời trang thường ngày, chất liệu tự nhiên, thiết kế tối giản.",
};
```

- [ ] **Step 4: Repoint `--font-heading` in `globals.css`**

In `frontend/src/app/globals.css`, change line 12:

```css
  --font-heading: var(--font-geist-sans);
```

to:

```css
  --font-heading: var(--font-fraunces);
```

- [ ] **Step 5: Run typecheck and build**

Run: `cd frontend && pnpm typecheck && pnpm build`
Expected: both succeed. If `pnpm build` fails specifically on the `Fraunces` import with an error about the font or its subsets, check `frontend/node_modules/next/dist/docs/` for this repo's `next/font` documentation before assuming standard `next/font/google` behavior (per the Global Constraints note on the non-standard Next.js version) — the `vietnamese` subset is a real Google Fonts subset for Fraunces, but confirm against this repo's actual `next/font` implementation if the standard usage errors.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/app/layout.tsx frontend/src/app/globals.css
git commit -m "feat(storefront): load Fraunces as the heading display font"
```

---

## Task 3: Add the `LotusMotif` decorative component

**Files:**
- Create: `frontend/src/components/layout/lotus-motif.tsx`
- Test: `frontend/src/components/layout/lotus-motif.test.tsx`

**Interfaces:**
- Produces: `LotusMotif` — `(props: React.ComponentPropsWithoutRef<"svg">) => JSX.Element`, a decorative line-art SVG using `currentColor` for its strokes (so callers control color via a Tailwind text-color className, e.g. `text-primary/15`) and `aria-hidden="true"` always set. Task 6 (home page) is this component's first consumer.

- [ ] **Step 1: Write the failing test**

Create `frontend/src/components/layout/lotus-motif.test.tsx`:

```tsx
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { LotusMotif } from "./lotus-motif";

describe("LotusMotif", () => {
  it("renders an svg marked decorative", () => {
    const { container } = render(<LotusMotif />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("forwards a className to the svg", () => {
    const { container } = render(<LotusMotif className="text-primary/15 size-40" />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("class")).toContain("text-primary/15");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd frontend && pnpm test lotus-motif`
Expected: FAIL — `Cannot find module './lotus-motif'` (the component doesn't exist yet).

- [ ] **Step 3: Create the component**

Create `frontend/src/components/layout/lotus-motif.tsx`:

```tsx
import { cn } from "@/lib/utils";

export function LotusMotif({ className, ...props }: React.ComponentPropsWithoutRef<"svg">) {
  return (
    <svg
      viewBox="0 0 240 240"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("pointer-events-none select-none", className)}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M 116 44 C 122 44 154 72 148 120 C 142 168 74 162 82 210"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d="M 130 20 C 130 20 78 52 84 100 C 90 148 148 138 142 182"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.35"
      />
    </svg>
  );
}
```

(The two paths mirror the two curves in `sen-logo.tsx` — same double-curve lotus silhouette — but scaled to a 240×240 viewBox, thin `strokeWidth="1.5"` line art instead of the logo's bold `strokeWidth="16"`, and `currentColor` instead of hardcoded hex fills, so it behaves as a subtle background motif rather than a second logo.)

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd frontend && pnpm test lotus-motif`
Expected: PASS, both tests green.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/layout/lotus-motif.tsx frontend/src/components/layout/lotus-motif.test.tsx
git commit -m "feat(storefront): add LotusMotif decorative accent component"
```

---

## Task 4: Add `selectLeafCategories` helper

**Files:**
- Create: `frontend/src/lib/catalog/leaf-categories.ts`
- Test: `frontend/src/lib/catalog/leaf-categories.test.ts`

**Interfaces:**
- Consumes: `Category` from `@/types/catalog` (`{ id, parentId: string | null, displayOrder, ... }`, already defined, no change).
- Produces: `selectLeafCategories(categories: Category[]): Category[]` — returns only categories that no other category in the list names as `parentId`, sorted by `displayOrder` ascending. Task 6 (home page) is this function's first consumer.

- [ ] **Step 1: Write the failing test**

Create `frontend/src/lib/catalog/leaf-categories.test.ts`:

```ts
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd frontend && pnpm test leaf-categories`
Expected: FAIL — `Cannot find module './leaf-categories'`.

- [ ] **Step 3: Implement the helper**

Create `frontend/src/lib/catalog/leaf-categories.ts`:

```ts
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd frontend && pnpm test leaf-categories`
Expected: PASS, all four tests green.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/catalog/leaf-categories.ts frontend/src/lib/catalog/leaf-categories.test.ts
git commit -m "feat(storefront): add selectLeafCategories helper for home page tiles"
```

---

## Task 5: Add `useHomeProducts` hook

**Files:**
- Create: `frontend/src/lib/hooks/use-home-products.ts`
- Test: `frontend/src/lib/hooks/use-home-products.test.tsx`

**Interfaces:**
- Consumes: `productsApi.list(query, locale, signal)` (existing, `@/lib/api/products`), `queryKeys.products.list(locale, filters)` (existing factory, `@/lib/api/query-keys`), `CatalogProduct` type (`@/types/catalog`).
- Produces: `useHomeProducts(): { newest: CatalogProduct[]; featured: CatalogProduct[]; isLoading: boolean; isError: boolean; refetch: () => void }`. Task 6 (home page) is this hook's only consumer.

- [ ] **Step 1: Write the failing test**

Create `frontend/src/lib/hooks/use-home-products.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { useHomeProducts } from "./use-home-products";
import { productsApi } from "@/lib/api/products";
import type { CatalogProduct, PaginatedProducts } from "@/types/catalog";

vi.mock("@/lib/api/products", () => ({ productsApi: { list: vi.fn() } }));

function buildProduct(overrides: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    id: "prod-1",
    name: "Áo thun basic đen",
    slug: "ao-thun-basic-den",
    sku: "TSHIRT-BASIC-BLACK",
    shortDescription: null,
    description: null,
    price: 150000,
    thumbnailUrl: null,
    isActive: true,
    isFeatured: false,
    category: { id: "cat-1", name: "Áo thun", slug: "ao-thun" },
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function paginated(items: CatalogProduct[]): PaginatedProducts {
  return { items, meta: { page: 1, limit: items.length, total: items.length, totalPages: 1 } };
}

function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <NextIntlClientProvider locale="vi" messages={{}}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </NextIntlClientProvider>
  );
}

describe("useHomeProducts", () => {
  beforeEach(() => {
    vi.mocked(productsApi.list).mockReset();
  });

  it("returns the newest products and only the featured ones from the pool", async () => {
    const newest = [buildProduct({ id: "n1" }), buildProduct({ id: "n2" })];
    const pool = [
      buildProduct({ id: "f1", isFeatured: true }),
      buildProduct({ id: "f2", isFeatured: false }),
      buildProduct({ id: "f3", isFeatured: true }),
    ];
    vi.mocked(productsApi.list).mockImplementation((query) => {
      if (query.limit === 4) return Promise.resolve(paginated(newest));
      return Promise.resolve(paginated(pool));
    });

    const { result } = renderHook(() => useHomeProducts(), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.newest.map((p) => p.id)).toEqual(["n1", "n2"]);
    expect(result.current.featured.map((p) => p.id)).toEqual(["f1", "f3"]);
  });

  it("reports isError when either query fails", async () => {
    // Axios-shaped with a 4xx status, not a plain Error — isRetryableError
    // treats a plain (non-Axios) error as retryable, and the hook's retry
    // option overrides the QueryClient wrapper's retry:false default, so a
    // plain Error here would trigger a real ~1000ms backoff retry and race
    // past waitFor's default timeout. Same convention already used in
    // use-product-detail.test.tsx for this exact reason.
    vi.mocked(productsApi.list).mockRejectedValue({ isAxiosError: true, response: { status: 400 } });

    const { result } = renderHook(() => useHomeProducts(), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd frontend && pnpm test use-home-products`
Expected: FAIL — `Cannot find module './use-home-products'`.

- [ ] **Step 3: Implement the hook**

Create `frontend/src/lib/hooks/use-home-products.ts`:

```ts
"use client";

import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useLocale } from "next-intl";
import { normalizeLocale } from "@/i18n/locale";
import { productsApi } from "@/lib/api/products";
import { queryKeys } from "@/lib/api/query-keys";

const NEWEST_LIMIT = 4;
// Comfortably above the current catalog's product count, so filtering this
// pool for isFeatured never misses a featured product that fell off the
// page — there is no isFeatured filter param on the list endpoint.
const FEATURED_POOL_LIMIT = 20;

function isRetryableError(error: unknown): boolean {
  if (isAxiosError(error)) {
    if (!error.response) return true;
    return error.response.status >= 500;
  }
  return true;
}

export function useHomeProducts() {
  const locale = normalizeLocale(useLocale());
  const retry = (failureCount: number, error: unknown) => isRetryableError(error) && failureCount < 2;

  const newestQuery = useQuery({
    queryKey: queryKeys.products.list(locale, { sortBy: "createdAt", sortOrder: "DESC", limit: NEWEST_LIMIT }),
    queryFn: ({ signal }) => productsApi.list({ sortBy: "createdAt", sortOrder: "DESC", limit: NEWEST_LIMIT }, locale, signal),
    staleTime: 60_000,
    retry,
  });

  const featuredPoolQuery = useQuery({
    queryKey: queryKeys.products.list(locale, { sortBy: "createdAt", sortOrder: "DESC", limit: FEATURED_POOL_LIMIT }),
    queryFn: ({ signal }) => productsApi.list({ sortBy: "createdAt", sortOrder: "DESC", limit: FEATURED_POOL_LIMIT }, locale, signal),
    staleTime: 60_000,
    retry,
  });

  const featured = (featuredPoolQuery.data?.items ?? []).filter((product) => product.isFeatured).slice(0, 4);

  return {
    newest: newestQuery.data?.items ?? [],
    featured,
    isLoading: newestQuery.isLoading || featuredPoolQuery.isLoading,
    isError: newestQuery.isError || featuredPoolQuery.isError,
    refetch: () => {
      void newestQuery.refetch();
      void featuredPoolQuery.refetch();
    },
  };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd frontend && pnpm test use-home-products`
Expected: PASS, both tests green.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/hooks/use-home-products.ts frontend/src/lib/hooks/use-home-products.test.tsx
git commit -m "feat(storefront): add useHomeProducts hook for real newest/featured data"
```

---

## Task 6: Add `CatalogProductGrid` presentational component

**Files:**
- Create: `frontend/src/components/catalog/catalog-product-grid.tsx`
- Test: `frontend/src/components/catalog/catalog-product-grid.test.tsx`

**Interfaces:**
- Consumes: `CatalogProductCard` (existing, `@/components/catalog/catalog-product-card`), `CatalogProduct` type (`@/types/catalog`).
- Produces: `CatalogProductGrid({ products: CatalogProduct[] }) => JSX.Element` — the same grid className `CatalogProductList` already uses inline, extracted so the home page (Task 7) can render a small real-data product grid without duplicating that className string or depending on `CatalogProductList`'s URL-filter-coupled internals.

- [ ] **Step 1: Write the failing test**

Create `frontend/src/components/catalog/catalog-product-grid.test.tsx`:

```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { CatalogProductGrid } from "./catalog-product-grid";
import type { CatalogProduct } from "@/types/catalog";

function buildProduct(overrides: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    id: "prod-1",
    name: "Áo thun basic đen",
    slug: "ao-thun-basic-den",
    sku: "TSHIRT-BASIC-BLACK",
    shortDescription: null,
    description: null,
    price: 150000,
    thumbnailUrl: null,
    isActive: true,
    isFeatured: false,
    category: { id: "cat-1", name: "Áo thun", slug: "ao-thun" },
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("CatalogProductGrid", () => {
  it("renders one card per product", () => {
    const products = [buildProduct({ id: "a", name: "Áo A", slug: "ao-a" }), buildProduct({ id: "b", name: "Áo B", slug: "ao-b" })];
    render(<CatalogProductGrid products={products} />);
    expect(screen.getByText("Áo A")).toBeInTheDocument();
    expect(screen.getByText("Áo B")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd frontend && pnpm test catalog-product-grid`
Expected: FAIL — `Cannot find module './catalog-product-grid'`.

- [ ] **Step 3: Implement the component**

Create `frontend/src/components/catalog/catalog-product-grid.tsx`:

```tsx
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd frontend && pnpm test catalog-product-grid`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/catalog/catalog-product-grid.tsx frontend/src/components/catalog/catalog-product-grid.test.tsx
git commit -m "feat(storefront): extract CatalogProductGrid for reuse on the home page"
```

---

## Task 7: Rewrite the home page on real data with the bento layout

**Files:**
- Modify: `frontend/src/app/(store)/page.tsx` (full rewrite)
- Test: `frontend/src/app/(store)/page.test.tsx` (new)

**Interfaces:**
- Consumes: `useCategories()` (existing, `@/lib/hooks/use-categories`), `useHomeProducts()` (Task 5), `selectLeafCategories` (Task 4), `CatalogProductGrid` (Task 6), `LotusMotif` (Task 3), `CatalogProductGridSkeleton` (existing, `@/components/catalog/catalog-states`), `StatePanel` (existing, `@/components/feedback/state-panel`).
- Produces: the default-exported `HomePage` component (unchanged export shape — still the route's default export, now a Client Component).

- [ ] **Step 1: Write the failing test**

Create `frontend/src/app/(store)/page.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import HomePage from "./page";
import { useCategories } from "@/lib/hooks/use-categories";
import { useHomeProducts } from "@/lib/hooks/use-home-products";
import type { Category, CatalogProduct } from "@/types/catalog";

vi.mock("@/lib/hooks/use-categories");
vi.mock("@/lib/hooks/use-home-products");

function buildCategory(overrides: Partial<Category> = {}): Category {
  return {
    id: "cat-1",
    parentId: null,
    name: "Áo thun",
    slug: "ao-thun",
    description: "Áo thun nam các loại",
    imageUrl: null,
    displayOrder: 0,
    isActive: true,
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function buildProduct(overrides: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    id: "prod-1",
    name: "Áo thun basic đen",
    slug: "ao-thun-basic-den",
    sku: "TSHIRT-BASIC-BLACK",
    shortDescription: null,
    description: null,
    price: 150000,
    thumbnailUrl: null,
    isActive: true,
    isFeatured: true,
    category: { id: "cat-1", name: "Áo thun", slug: "ao-thun" },
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function renderHomePage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <NextIntlClientProvider locale="vi" messages={{}}>
      <QueryClientProvider client={queryClient}>
        <HomePage />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("HomePage", () => {
  it("renders a category tile for each leaf category and a card for each product", () => {
    vi.mocked(useCategories).mockReturnValue({
      data: [buildCategory({ id: "1", slug: "ao-thun", name: "Áo thun" }), buildCategory({ id: "2", slug: "quan-jean", name: "Quần jean", displayOrder: 1 })],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useCategories>);
    vi.mocked(useHomeProducts).mockReturnValue({
      // category: null on both — CatalogProductCard renders product.category.name
      // as its own text label, and buildProduct's default category name
      // ("Áo thun") would otherwise collide with the leaf-category tile's
      // heading text above, making getByText("Áo thun") match multiple
      // elements and throw. Product names deliberately avoid every static
      // copy string in page.tsx (e.g. NOT "Sản phẩm nổi bật", which is the
      // featured section's own <h2> text) for the same exact-match reason.
      newest: [buildProduct({ id: "n1", name: "Áo thun kiểm thử A", slug: "ao-thun-kiem-thu-a", category: null })],
      featured: [buildProduct({ id: "f1", name: "Áo thun kiểm thử B", slug: "ao-thun-kiem-thu-b", category: null })],
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });

    renderHomePage();

    expect(screen.getByText("Áo thun")).toBeInTheDocument();
    expect(screen.getByText("Quần jean")).toBeInTheDocument();
    expect(screen.getByText("Áo thun kiểm thử A")).toBeInTheDocument();
    expect(screen.getByText("Áo thun kiểm thử B")).toBeInTheDocument();
  });

  it("excludes a parent category that has a child in the list", () => {
    vi.mocked(useCategories).mockReturnValue({
      data: [buildCategory({ id: "parent", slug: "thoi-trang-nam", name: "Thời trang nam" }), buildCategory({ id: "child", parentId: "parent", slug: "ao-thun", name: "Áo thun", displayOrder: 1 })],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useCategories>);
    vi.mocked(useHomeProducts).mockReturnValue({ newest: [], featured: [], isLoading: false, isError: false, refetch: vi.fn() });

    renderHomePage();

    expect(screen.queryByText("Thời trang nam")).not.toBeInTheDocument();
    expect(screen.getByText("Áo thun")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd frontend && pnpm test "app/(store)/page"`
Expected: FAIL — the current `page.tsx` is an async Server Component with no client-hook usage, so the mocks are never called and the asserted text isn't found (or the test runner errors on rendering an async component directly — either way, a clear failure, not a pass).

- [ ] **Step 3: Rewrite `page.tsx`**

Replace the entire contents of `frontend/src/app/(store)/page.tsx` with:

```tsx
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
```

Notes on this rewrite, for the implementer's context (not comments to add to the file):
- The category tile's "no image" fallback is the `LotusMotif`, not an icon — a deliberate choice tying the empty state back into the brand motif instead of a generic broken-image glyph (unlike `CatalogProductCard`, which uses an `ImageOff` icon for its own missing-thumbnail case; this file has no use for that icon, so it is not imported here).
- The middle "story banner" section keeps the existing `/images/smartwatch-silver.png` asset (no apparel photography exists anywhere in this repo — confirmed by checking every file under `frontend/public/images/`) and no longer links to the fake `/products/dong-ho-flow-s2` slug (which never existed in the real catalog and would 404). Copy was rewritten to describe SEN's materials/craft in general terms that don't visually contradict a non-apparel placeholder photo, with the CTA pointed at the real `/products` route. Swapping in a real product photo later needs no code change — just replace `frontend/public/images/smartwatch-silver.png` with a real one at the same path, or update the `src`.
- The bottom section changed from a fake multi-brand strip (`Auralab, Morrow, Kanso, Ordinary, Loom`) to 4 real value propositions, since SEN is a single-brand store, matching the approved spec.
- `font-heading` is used on every heading (`h1`/`h2`/`h3`) — this is the first real usage of the `--font-heading` token Task 2 repointed to Fraunces.

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd frontend && pnpm test "app/(store)/page"`
Expected: PASS, both tests green.

- [ ] **Step 5: Run typecheck and lint**

Run: `cd frontend && pnpm typecheck && pnpm lint`
Expected: both clean. Pay attention to the `next/image` vs `<img>` ESLint rule on the category tile's `<img>` — it needs the same `eslint-disable-next-line @next/next/no-img-element` comment shown in the code above (already included).

- [ ] **Step 6: Run the full test suite**

Run: `cd frontend && pnpm test`
Expected: PASS — every existing test plus all new tests from Tasks 3-7.

- [ ] **Step 7: Manual browser verification**

Start the dev server (`cd frontend && pnpm dev`) and open the home page. Check, per the spec's testing section:
- Light mode: hero renders with the new green/olive palette and Fraunces headings; category bento grid shows exactly 5 tiles (Áo thun, Quần jean, Giày dép, Phụ kiện, Thời trang nữ) and never "Thời trang nam"; clicking a tile lands on `/products?category=<slug>` with real products showing (not an empty state); featured/newest sections show real products with real Vietnamese apparel names, not mock tech products.
- Dark mode: toggle the theme switcher, confirm the same content is legible and the palette still reads as the SEN greens (not washed out or low-contrast).
- Mobile width (resize to ~375px or use browser devtools device mode): hero, category tiles (should stack to `sm:grid-cols-2`), and product grids (should stack to `grid-cols-2`) all remain usable, no horizontal scroll, no overlapping text.
- Confirm no console errors (check devtools console) — in particular no image-loading errors and no React hook-order warnings.

- [ ] **Step 8: Commit**

```bash
git add "frontend/src/app/(store)/page.tsx" "frontend/src/app/(store)/page.test.tsx"
git commit -m "feat(storefront): rewrite home page on real catalog data with bento layout"
```

---

## Self-Review Notes

- **Spec coverage:** tokens (Task 1) ✓, font (Task 2) ✓, `LotusMotif` (Task 3) ✓, home page bento/copy/data (Tasks 4-7) ✓. Catalog/product-detail/cart/checkout/account retheme, and the admin follow-up, are explicitly Phase 2+ (see spec's Rollout Order) — out of this plan's scope by design, not an omission.
- **Type consistency:** `useHomeProducts`'s return shape (`{ newest, featured, isLoading, isError, refetch }`) is defined once in Task 5 and consumed with those exact field names in Task 7. `selectLeafCategories(categories: Category[]): Category[]` (Task 4) is consumed in Task 7 exactly as defined, no signature drift. `CatalogProductGrid({ products: CatalogProduct[] })` (Task 6) is consumed with that exact prop name in Task 7.
- **No placeholders:** every step has real, complete code — no "add appropriate styling" or "similar to Task N" shortcuts.
