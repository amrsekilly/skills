# WCAG 2.2 AA Remediation Patterns

Original, stack-agnostic remediation snippets for the most common accessibility
failures found in modern static and component-based web apps.

## 1. Skip Link & Main Landmark (`WCAG 2.4.1`)

```html
<body>
  <a href="#main-content" class="skip-link">Skip to main content</a>
  <header>...</header>
  <main id="main-content" tabindex="-1">...</main>
  <footer>...</footer>
</body>
```

```css
.skip-link {
  position: fixed;
  top: -100px;
  left: 16px;
  z-index: 100;
  padding: 0.55rem 1rem;
  border-radius: 10px;
  background: #c43d00;
  color: #ffffff;
  font-size: 13.5px;
  font-weight: 600;
  text-decoration: none;
}

.skip-link:focus-visible {
  top: 12px;
}

:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

main:focus {
  outline: none;
}
```

## 2. Dual-Theme Contrast-Safe Filter Pills (`WCAG 1.4.3 / 4.1.2`)

A classic dark-mode trap is reusing a bright accent token (`#ff6a26`) as a
button background with white text (`2.86:1` FAIL). Separate text accent tokens
from solid filled button tokens:

```css
.filter-pill {
  background-color: var(--surface);
  border-color: var(--border);
  color: var(--text-secondary);
}

.filter-pill[aria-pressed="true"] {
  background-color: #c43d00; /* 5.23:1 with #ffffff in BOTH light & dark */
  border-color: #c43d00;
  color: #ffffff;
}
```

Pair filter controls with a polite live region so screen-reader users hear the
result count change:

```html
<div class="sr-only" aria-live="polite" id="filterStatus"></div>
```

## 3. Landmark Hygiene (`WCAG 1.3.1 / 2.4.1`)

- Never repeat the landmark's role name inside `aria-label`:
  - Bad: `<nav aria-label="Primary navigation">` → announced as *"Primary navigation, navigation"*
  - Good: `<nav aria-label="Primary">` → announced as *"Primary, navigation"*
- Only use `<section>` with `aria-labelledby` pointing to a visible heading. If
  there is no heading (e.g., a bento grid layout wrapper), use `<div>`.

## 4. Hiding Floating Controls from Tab Order (`WCAG 2.4.3`)

An element faded out with `opacity: 0; pointer-events: none;` still receives
keyboard focus and confuses tab users. Sync `aria-hidden` and `tabindex`:

```js
function setFloatingPillVisible(el, visible) {
  el.style.opacity = visible ? "1" : "0";
  el.style.pointerEvents = visible ? "auto" : "none";
  el.setAttribute("aria-hidden", String(!visible));
  el.setAttribute("tabindex", visible ? "0" : "-1");
}
```

## 5. Expandable Table Rows with Native Buttons (`WCAG 2.1.1 / 4.1.2`)

Never attach click handlers solely to `<tr>`. Keep mouse row click as a
convenience, and put a real `<button>` inside the primary cell:

```html
<table class="w-full">
  <caption class="sr-only">Dive sessions logbook</caption>
  <thead>
    <tr>
      <th scope="col">Date &amp; Time</th>
      <th scope="col">Mode</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>
        <button
          type="button"
          aria-expanded="false"
          aria-controls="row-panel-1"
        >
          Jan 3, 2026
        </button>
      </td>
      <td>Scuba</td>
    </tr>
    <tr id="row-panel-1" hidden>
      <td colspan="2">Expanded details...</td>
    </tr>
  </tbody>
</table>
```

## 6. Avoiding Duplicate Adjacent Card Links (`WCAG 2.4.4`)

When a card displays both a thumbnail and a title linking to the same URL, hide
the decorative thumbnail link from keyboard and assistive tech:

```html
<article>
  <a href="/post/" tabindex="-1" aria-hidden="true">
    <img src="/thumb.jpg" alt="" loading="lazy" />
  </a>
  <a href="/post/">Post title</a>
</article>
```

## 7. Command Palette Combobox & Focus Restoration (`WCAG 2.1.2 / 4.1.2`)

- Set `aria-hidden="true"` when closed, `"false"` when open.
- Capture `lastFocused = document.activeElement` before opening and call
  `lastFocused?.focus()` on close.
- Trap `Tab` and `Shift+Tab` within focusable descendants of the dialog.
- Use `role="combobox"`, `aria-controls`, `aria-expanded`,
  `aria-autocomplete="list"`, and update `aria-activedescendant` as arrow keys
  move through `role="option"` elements inside `role="listbox"`.
- Announce result counts with `aria-live="polite" aria-atomic="true"`.

## 8. Keyboard-Navigable SVG Charts (`WCAG 2.1.1 / 1.1.1`)

- Include `<title>` inside `<svg role="img" tabindex="0">`.
- Handle `ArrowLeft`, `ArrowRight`, `Home`, `End`, and `Escape` to move the
  active marker and update an `aria-live="polite"` readout element.
- Use CSS variables (`var(--accent)`) instead of hardcoded dark-mode hex colors
  inside SVG `<text>` and `<path>` elements so light themes maintain ≥ 4.5:1
  contrast.

## 9. Reduced Motion (`WCAG 2.3.3`)

```css
@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
  }
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

## 10. Inline Prose Links (`WCAG 1.4.1`)

Never rely on color alone for links embedded inside sentences:

```css
p .link-accent,
li .link-accent {
  text-decoration: underline;
  text-decoration-color: color-mix(in srgb, var(--accent) 45%, transparent);
  text-underline-offset: 3px;
}
```

## 11. Label-in-Name Mismatch (`WCAG 2.5.3`)

If a button displays visible text (`"Search"` or a gallery card caption), do not
overwrite it with a conflicting `aria-label`. Use `.sr-only` text to extend it:

```html
<!-- Bad: visible text "Search" is missing from aria-label -->
<button aria-label="Find pages">Search</button>

<!-- Good: visible text stays intact for speech control users -->
<button>
  <svg aria-hidden="true">...</svg>
  <span class="sr-only sm:not-sr-only">Search</span>
</button>
```

## 12. Clustered Map Pins (`WCAG 2.5.8 / 4.1.2`)

On zoomed-out maps (Leaflet, Mapbox), closely spaced markers overlap below
`24×24px` and create tedious tab stops. Pair the map with a full-height,
keyboard-accessible directory list of equivalent controls, and treat the
overlapping pins as pointer-only visual layers:

```js
const marker = L.marker([site.lat, site.lng], {
  icon,
  keyboard: false,
  title: `${site.name} (${site.diveCount} dives)`,
  alt: `${site.name} dive site`,
}).addTo(map);

const el = marker.getElement();
if (el) {
  el.setAttribute("role", "presentation");
  el.setAttribute("aria-hidden", "true");
  el.setAttribute("tabindex", "-1");
}
```
