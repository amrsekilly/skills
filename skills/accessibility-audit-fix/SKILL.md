---
name: accessibility-audit-fix
description: >-
  Use when auditing, debugging, or fixing web accessibility (WCAG 2.2 AA,
  axe-core, Lighthouse, color contrast, keyboard navigation, focus management,
  ARIA, or screen reader support) in any frontend codebase.
license: MIT
metadata:
  category: quality
  triggers: accessibility, a11y, wcag, axe-core, lighthouse, contrast, keyboard, aria, screen-reader
---

# Accessibility Audit & Fix

Run an evidence-led, iterative **WCAG 2.2 AA** audit-and-remediation loop across
every route and color theme (Light **and** Dark) — combining automated
`axe-core` scanning, targeted Lighthouse checks, and manual keyboard, focus, and
semantic HTML verification.

## Core Principles

- **Trust native HTML first.** Use `<button>`, `<a>`, `<dialog>`, `<main>`,
  `<nav>`, and `<label>` before reaching for ARIA attributes or JS libraries.
- **Audit every theme.** Dark-only or light-only scans miss broken active button
  contrast, alpha-blended pill backgrounds, and hardcoded SVG hex fills.
- **Never stop at automated scores.** Automated tools (`axe-core`, Lighthouse)
  catch roughly 30–50% of real barriers. A score of 100 is not proof of legal
  WCAG conformance — always verify keyboard flows and disclose residual manual
  checks (e.g. screen readers).
- **Preserve brand identity.** Fix contrast and semantics surgically with tuned
  tokens instead of stripping visual polish or rewriting whole components.

## Step 1: Discover Stack, Themes & Target Surface

Before running tools or editing files, inspect the repository to identify:

1. **Stack & build/preview command** (`package.json`: Astro, Next.js, Vite,
   React, Vue, Svelte, or static HTML).
2. **Color themes & token file** (`:root`, `[data-theme="dark"]`,
   `@media (prefers-color-scheme: dark)`, Tailwind tokens, inline SVG hexes).
3. **Routes & key user flows** (home, listings with filters, article/detail
   pages, forms, modals/command palettes, charts, maps, expandable tables).
4. **Interactive widgets** that need manual keyboard review (comboboxes,
   dialogs, sticky/floating buttons, filter pills, SVG charts, map widgets).

## Step 2: Run the Automated Baseline Scan

Run the bundled `scripts/a11y-audit.mjs` runner against a local preview build
(prefer loopback over production) across **every key route** and **every theme**:

```bash
# Isolated temp install (leaves project package.json untouched)
mkdir -p /tmp/a11y-runner
npm --prefix /tmp/a11y-runner install --no-audit --no-fund puppeteer-core axe-core

NODE_PATH=/tmp/a11y-runner/node_modules node scripts/a11y-audit.mjs \
  --base http://127.0.0.1:4321 \
  --routes /,/writing/,/projects/,/uses/,/off-screen/,/ama/ \
  --themes dark,light \
  --json /tmp/a11y-before.json
```

The script checks:
- `axe-core` tags: `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`.
- Practical structural heuristics that `axe` does not flag on its own:
  - Missing skip link (`a[href^="#"]` bypass block)
  - Missing `lang` attribute on `<html>`
  - Missing `<main>` landmark
  - Redundant role words inside `<nav aria-label>` (e.g. `"Primary navigation"`)
  - Duplicate element `id`s
  - Invisible (`opacity: 0`) interactive controls still left in the tab order

Optionally capture a baseline Lighthouse Accessibility score on representative
pages if Chrome and `lighthouse` are available.

## Step 3: Manual Semantic, Keyboard & Focus Inspection

Walk the source files and rendered DOM against this checklist:

1. **Bypass & Landmarks (`WCAG 2.4.1 / 1.3.1`)**
   - First focusable element in `<body>` is a visible-on-focus skip link targeting
     `<main id="main-content" tabindex="-1">`.
   - Do not repeat landmark role words (`"Primary"`, not `"Primary navigation"`).
   - Use `<section aria-labelledby="heading-id">` only when a visible heading
     exists; use plain `<div>` for purely visual layout wrappers.
2. **Contrast (`WCAG 1.4.3 / 1.4.11`)**
   - Normal text ≥ **4.5:1**; large text (≥ 18px or bold ≥ 14px) and UI controls
     / focus rings ≥ **3.0:1**.
   - Separate vibrant brand tokens (`--brand-orange`) from text/accent tokens
     (`--accent`). Check alpha-blended pill backgrounds (`--accent-soft` over
     off-white surfaces often drops to `~4.4:1`!), active filter buttons (`#fff`
     on bright orange fails in Dark mode!), muted metadata captions, and
     hardcoded hex colors inside SVG charts/diagrams.
3. **Focus Visibility & Order (`WCAG 2.4.7 / 2.4.3`)**
   - Global `:focus-visible` ring (≥ 2px, ≥ 3:1 contrast). Never leave
     `outline: none` without a clear replacement.
   - Visually hidden floating elements (`opacity: 0`) must have `tabindex="-1"`
     and `aria-hidden="true"` (or `hidden` / `display: none`) until revealed.
4. **Widgets, Dialogs, Maps & Tables (`WCAG 2.1.1 / 2.1.2 / 2.5.8 / 4.1.2`)**
   - Command palettes / modals: `aria-hidden` when closed, focus trap on `Tab` /
     `Shift+Tab`, `Escape` closes and **restores focus** to the trigger button,
     proper `role="combobox"` + `role="listbox"` + `aria-activedescendant`.
   - Expandable table rows: place a native `<button aria-expanded aria-controls>`
     inside a cell instead of putting click handlers only on `<tr>`; include
     `<caption class="sr-only">` and `scope="col"` on `<th>`.
   - Charts & maps: make interactive SVG charts keyboard-navigable (arrow keys
     + `aria-live="polite"` readout). On zoomed-out maps with clustered pins
     (which trigger `aria-command-name` & `target-size` failures), pair the map
     with a keyboard-accessible directory list of equivalent controls (`WCAG
     2.5.8`) and disable keyboard tabbing on overlapping pin markers.
5. **Links, Names, Media & Status (`WCAG 2.4.4 / 2.5.3 / 4.1.3 / 2.3.3`)**
   - Keep `aria-label` aligned with visible button/link text
     (`label-content-name-mismatch`). Use `<span class="sr-only">` to extend a
     visible name instead of replacing it.
   - Inline links inside `<p>` or `<li>` must not rely on color alone
     (`link-in-text-block`) — underline them inside prose contexts while keeping
     standalone CTAs/buttons clean.
   - Avoid duplicate adjacent links on cards (mark decorative thumbnail links
     `tabindex="-1" aria-hidden="true"` with `alt=""` on the image).
   - Add `aria-live="polite"` status announcements for client-side filters,
     copy-to-clipboard actions, and async readouts.
   - Respect `prefers-reduced-motion: reduce` (animations, transitions, and
     `scroll-behavior: auto`).
   - Pointer targets ≥ **24×24 CSS px** (`WCAG 2.5.8`).

See [wcag-patterns.md](./references/wcag-patterns.md) for copy-paste remediation
snippets.

## Step 4: Triage & Surgical Remediation

Prioritize fixes by real user impact:

1. **Critical / Blocker:** Keyboard traps, unreachable controls, missing form
   labels, broken focus management in modals/menus, missing alt on informative
   images.
2. **Serious:** Color contrast failures (< 4.5:1 normal / < 3:1 UI), missing
   skip link, invisible focus indicators, invisible tabbable controls.
3. **Moderate:** Redundant landmark labels, missing `aria-pressed` /
   `aria-expanded` / `aria-live`, duplicate adjacent links, missing table
   headers/captions.
4. **Minor:** Heading order refinements, reduced-motion completeness,
   screen-reader copy clarity.

Apply minimal, idiomatic edits that match the repository's existing CSS tokens
and component conventions.

## Step 5: Re-Audit, Verify Keyboard Flows & Report Honestly

1. Rebuild the production app so the preview serves final compiled assets.
2. Re-run `scripts/a11y-audit.mjs` on **every route and theme** to confirm `0`
   `axe-core` violations and `0` heuristic warnings (exit code `0`).
3. Exercise key keyboard flows in a real browser:
   - `Tab` → skip link appears and moves focus to `#main-content`.
   - Open modal / command palette → Arrow keys navigate, `Escape` restores focus.
   - Filter buttons, expandable rows, and charts respond to `Enter` / `Space` /
     arrow keys with visible focus.
4. Report clearly:
   - **Before → After** table of `axe-core` counts per route and theme (plus
     Lighthouse score if run).
   - Concrete fixes applied (grouped by WCAG criterion).
   - **Residual manual checks** still recommended (e.g., VoiceOver / NVDA / JAWS
     walkthrough, live screen-reader announcements, and 200% zoom/reflow).
