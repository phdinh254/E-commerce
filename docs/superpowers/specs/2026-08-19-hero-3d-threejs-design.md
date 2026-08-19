# Chương 25 — Hero 3D với Three.js — Design Spec

**Goal:** Replace the static image background of the home page hero (`frontend/src/app/(store)/page.tsx`) with an animated, brand-colored 3D scene rendered with Three.js, as the next step in the course roadmap (Phần 9: Trang Landing).

**Scope:** The home page hero section only — the `<section>` block currently containing `Image src="/images/hero-commerce.png"`. Nothing else on the page changes.

**Non-goals:** No rewrite of hero copy/CTAs (unrelated to this chapter; a separate storefront-redesign initiative already exists for that on another branch and is intentionally not merged here). No changes to any other landing section (categories, featured products, story banner, newest, brand strip) — that's Chương 26. No 3D product models/assets — no asset pipeline exists yet and sourcing one is out of scope for a single chapter. No changes to backend, routing, or other pages.

## Why

Course chapter 25 calls for a 3D hero using Three.js. The current hero is a static `<Image>` with a text/CTA overlay on a gradient scrim. This spec swaps only the background visual layer for a live 3D scene while preserving the existing text/CTA layout and contrast treatment.

## Approach

**Library:** `three` + `@react-three/fiber` (R3F) + `@react-three/drei`. R3F is the idiomatic way to use Three.js inside React/Next and avoids hand-rolling a render loop, resize handling, and cleanup — all of which `drei`'s helpers (`OrbitControls`-free, we don't want free orbit here) and R3F's `<Canvas>` already manage. No `@react-three/fiber` / `three` deps exist in `frontend/package.json` yet — this chapter adds them.

**Scene content:** Procedural geometry only (no external 3D model files): a small cluster of soft rounded shapes (`RoundedBox`/`Icosahedron`/`Sphere` from `drei`, low poly counts) in the existing brand tokens' green/olive, floating with a slow independent auto-rotation per shape plus a subtle whole-group parallax tied to pointer position (damped, not literal 1:1 tracking — avoids motion sickness / distraction from the CTA). Ambient + one directional light, no shadows (unnecessary cost for this treatment).

**Placement:** The 3D canvas replaces the current `<Image>` as the section's background layer (`absolute inset-0`), with the existing gradient scrim and text/CTA overlay (`relative z-10 ...`) kept exactly as they are today, so contrast/legibility is unaffected.

**Loading & fallback:**
- The scene component is a Client Component, dynamically imported into the (Server Component) `page.tsx` via `next/dynamic` with `ssr: false` — Three.js/WebGL cannot run during SSR.
- While the dynamic import is loading, and as a permanent fallback if WebGL is unavailable or `prefers-reduced-motion: reduce` is set, render the current static `/images/hero-commerce.png` `<Image>` in the same position — so there is never a layout shift or a blank hero, and users who've asked for reduced motion never get the animated scene.
- WebGL availability is checked once client-side (a cheap canvas-context probe) before mounting the R3F `<Canvas>`.

**Performance:** Fixed low geometry/segment counts, `dpr` capped (e.g. `[1, 1.5]`) via the `<Canvas>` prop to avoid full-res rendering on high-DPI displays, and the canvas pauses its render loop when the hero scrolls out of view (R3F `frameloop="demand"` driven by an `IntersectionObserver`, or `invalidate()`-on-visible) rather than rendering every frame indefinitely off-screen.

## Components Touched

New files:
- `frontend/src/components/home/hero-scene.tsx` — the R3F scene (Client Component).
- `frontend/src/components/home/hero-background.tsx` — the `next/dynamic` wrapper that picks scene vs. static-image fallback (WebGL probe + reduced-motion check happen here).

Modified:
- `frontend/src/app/(store)/page.tsx` — swap the `<Image>` background layer for `<HeroBackground />`; no other line in the file changes.
- `frontend/package.json` — add `three`, `@react-three/fiber`, `@react-three/drei`.

## Testing

- `hero-background.test.tsx`: renders the static-image fallback when `prefers-reduced-motion: reduce` is mocked true, and when the WebGL probe reports unavailable — asserts the fallback `<Image>` is present and the 3D canvas is not mounted. jsdom has no real WebGL/Canvas 3D context, so the 3D scene itself isn't unit-tested; that's the trade-off documented here rather than skipped silently.
- Existing home page tests continue to pass (hero text/CTA markup is untouched).
- Manual verification in a real browser required before commit: desktop + mobile widths, light + dark mode, and a `prefers-reduced-motion` toggle check — per this repo's established convention for visual work.

## Rollout

Single step — this chapter is small enough not to need sub-phases. Implementation plan will still list ordered tasks (deps → scene component → fallback wrapper → page wiring → tests → manual verification).
