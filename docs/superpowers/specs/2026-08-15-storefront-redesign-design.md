# Storefront Redesign — Design Spec

**Goal:** Give the SEN storefront a distinct brand identity instead of the current stock shadcn/ui look, and give the home page a bento-grid structure inspired by a reference site the user liked (`https://intro-ecommerce.mtikcodepro.com/`), reinterpreted in SEN's own lotus/nature palette instead of that site's tech-blue palette.

**Scope:** Storefront only — `frontend/src/app/(store)/*` (home, catalog/`products`, product detail, cart, checkout, account/orders/addresses). Admin panel (`frontend/src/app/admin/*`) is an explicit follow-up project, tracked separately; it is **not** touched structurally here, though it will visually inherit the new color tokens since tokens are shared (see Risks).

**Non-goals:** No backend changes. No changes to business logic, hooks, routing, or checkout/payment flow, **except** the home page's data source (see amendment below). No new pages. No admin page work (brands/categories/customers/inventory/reviews/audit-log stubs stay out of scope).

**Amendment (post-approval, during plan-writing):** planning uncovered that the home page (`app/(store)/page.tsx`) reads from `commerceRepository`, a mock-data layer (`lib/data/mock-data.ts`, explicitly flagged `catalog: "mock"` with a `// TODO(api): Replace each mock branch when its backend endpoint exists` comment) — a completely different, tech-gadget-themed dataset from the real apparel catalog the `/products` page already reads from the real API. Retheme-only work on the home page would still show fake tech products. The user chose to wire the home page to the real product/category API (the same one `/products` uses) instead of just re-skinning the mock data. This is a data-fetching change and is a deliberate, approved exception to the non-goal above — scoped narrowly to the home page's product/category source, nothing else.

## Why

The functional build-out (catalog, cart, checkout, account, admin product management) is solid and already shipped. The user's complaint is specifically that the UI reads as generic/default shadcn — no brand identity — even though there's a real brand mark already in the codebase (`frontend/src/components/layout/sen-logo.tsx`, a lotus glyph in forest green `#2d7748` and olive `#a6b36d`) that the rest of the UI ignores. `globals.css` currently themes everything around a cool blue primary (`oklch(0.49 0.19 258)`), disconnected from the logo.

Secondary finding: the home page's placeholder copy and imagery (`frontend/src/app/(store)/page.tsx`) describe consumer tech ("Bộ sưu tập thiết bị công nghệ SEN", a "Flow S2" smartwatch promo, a fake multi-brand strip: Auralab/Morrow/Kanso/Ordinary/Loom) while the actual seeded catalog (`backend/src/database/seeds/data/products.json`) is affordable everyday apparel (basic t-shirts, Oxford shirts, jeans). This mismatch gets fixed as part of this redesign since it's copy living in files this work already touches.

## Design Direction

**Approach chosen (of 3 proposed):** retheme + restructure the pages where restructuring earns its keep (home page bento layout), while leaving already-sound information architecture alone (catalog sidebar+grid, product detail 2-column gallery+purchase, cart/checkout/account standard flows). Full animation/motion layer explicitly deferred — only light motion where it's cheap and clearly worth it (home hero).

### Brand & tokens

- **Primary:** forest green from the logo, `#2d7748`, converted to an OKLCH token — buttons, links, active states, focus rings.
- **Secondary/accent:** olive `#a6b36d` — badges, highlights, subtle hovers.
- **Background:** replace the current cool gray-blue neutral (`oklch(0.985 0.004 250)`) with a warm off-white/ivory neutral, closer to natural paper than tech-gray.
- Semantic colors (`--success`, `--warning`, `--destructive`) get their hue/chroma re-balanced to sit next to the new green primary instead of the old blue one; keep their functional meaning unchanged.
- Both `:root` and `.dark` get full token sets, same as today's structure in `globals.css` — dark mode stays supported.
- Radius scale (`--radius-*`) nudged up slightly for a softer card feel; spacing between homepage `<Section>` blocks increased.

### Typography

- Add a display serif with real character for headings: **Fraunces** (variable, has a Vietnamese charset on Google Fonts, organic/soft terminals fit the lotus motif). Loaded via `next/font/google` in `frontend/src/app/layout.tsx` alongside the existing Geist fonts, exposed as `--font-heading` (already a token slot in `@theme inline`, currently aliased to Geist Sans — this is where it gets repointed).
- Body/UI text stays **Geist Sans** (already renders Vietnamese correctly, no reason to change).
- Small labels/SKU/mono contexts stay **Geist Mono**.

### Motif

- One reusable `LotusMotif` SVG component (new file, `frontend/src/components/layout/lotus-motif.tsx`), line-art derived from `sen-logo.tsx`'s curve paths, used sparingly as a decorative layer: homepage hero, empty states, order-confirmation-style moments. Not used as literal repeated wallpaper/pattern — one or two placements per page at most.

## Page-by-Page Plan

**Home (`app/(store)/page.tsx`)** — most-changed page. Keep the existing 6-section skeleton (hero → category bento grid → featured products → story banner → newest products → value strip → service promises) since it's already reasonably composed; change:
1. Hero copy/imagery rewritten for SEN apparel, not tech.
2. Category tile grid: already has an asymmetric span (`index === 0` gets a 2-col/2-row featured tile) — lean into that as the bento moment, add real category imagery to tiles instead of text-only cards.
3. Middle story banner (currently the "Flow S2 smartwatch" promo): replaced with a SEN materials/story banner tied to an actual product or collection.
4. Bottom "Thương hiệu được tuyển chọn" fake multi-brand strip: replaced with a real value-proposition strip (return policy, natural materials, shipping — content SEN actually offers), since SEN is a single-brand store, not a marketplace.

**Catalog / listing (`components/catalog/catalog-page.tsx` + children)** — structure (breadcrumb → title/search → active filters/sort → sidebar filter + product grid) stays as-is; it's already sound. Retheme only: bigger product imagery in `catalog-product-list`/card, swatch-on-hover, updated price typography, filter sidebar restyled to new tokens.

**Product detail (`components/product/product-detail-view.tsx` + children)** — 2-column gallery/purchase-panel layout stays (industry-standard, already implemented well). Retheme: gallery presentation, heading now in display font, the returns/warranty info tiles restyled.

**Cart (`components/commerce/cart-content.tsx`, `order-summary`, etc.)** — no structural changes; this page is conversion-critical, we don't experiment here. Retheme only, plus making the order summary card visually more prominent within the new token system.

**Checkout (`app/(store)/checkout/*`)** — same as cart: retheme only, keep every existing step/validation/logic untouched. Any step indicator gets restyled to the new palette but keeps its current behavior.

**Account / orders / addresses (`app/(store)/account/*`)** — retheme only, no structural change.

## Components Touched

Style-only changes (className/Tailwind, no prop/logic changes) to: home `page.tsx`, `ProductGrid`, `catalog-product-list`/card, `catalog-filter-sidebar`, `product-gallery`, `product-purchase-panel`, `product-info-tabs`, `cart-content`, `order-summary`, checkout step components, account page components.

New files: `frontend/src/components/layout/lotus-motif.tsx`.

Foundational files: `frontend/src/app/globals.css` (all tokens), `frontend/src/app/layout.tsx` (font registration).

**Explicitly not touched:** any hook, API/query-key file, `use-catalog-filters`, `variant-resolver`, checkout/payment service code, or anything under `frontend/src/app/admin/*`.

## Risks / Things To Watch

- **Shared tokens affect admin visually.** `globals.css` is global, so admin buttons/badges/focus rings will pick up the new green automatically even though admin isn't being restructured. Treated as a feature (brand consistency), not a bug — called out here so it isn't a surprise mid-implementation.
- **`--font-heading` also affects admin, not just the storefront (discovered during implementation, not anticipated here originally).** Four shadcn primitives already hardcode `font-heading` on their titles — `dialog.tsx`, `sheet.tsx`, `alert-dialog.tsx`, `card.tsx` — so repointing the token to Fraunces changed dialog/sheet/alert-dialog titles across ~10 files, 5 of them admin (`admin-shell.tsx`, `admin-product-list.tsx`, the attribute/image/variant managers). Surfaced to the user at final review; decision: accept it, Fraunces applies app-wide including admin until a dedicated admin redesign revisits it.
- **Contrast.** Moving primary from blue (`oklch(0.49 0.19 258)`) to a darker green changes the contrast math for primary-colored button/badge text. Must verify WCAG AA contrast in both light and dark mode after picking final OKLCH values, not just eyeball it.
- **Font loading cost.** Adding Fraunces is one more `next/font` family; keep it to the weights actually used (likely 2: a regular/medium body-heading weight and a semibold/bold display weight) to avoid bloating the font payload.

## Testing

Existing `*.test.tsx` files alongside touched components test behavior, not visual styling, so they should keep passing through style-only edits — re-run the full frontend test suite after each page group lands, not just at the end. No new automated tests are needed unless a page picks up new interactive behavior (current plan is CSS-only hover/swatch states, so none expected). Manual verification in a real browser (light + dark mode, mobile width) is required per page group before moving to the next, per the rollout order below.

## Rollout Order

1. Tokens + font (`globals.css`, `layout.tsx`) — foundation, nothing else can be meaningfully verified before this lands.
2. Home page.
3. Catalog/listing.
4. Product detail.
5. Cart → Checkout → Account.

Each step verified live in-browser (light/dark, desktop/mobile) before the next starts.

## Follow-up (separate project, not this spec)

Admin panel redesign: bring `brands`, `categories`, `customers`, `inventory`, `reviews`, `audit-log` (currently 4-line `AdminResourcePage` stubs) up to the same build quality as the products admin subtree, and give the admin shell its own deliberate visual pass beyond the inherited color tokens. Tracked as a future spec once this storefront work ships.
