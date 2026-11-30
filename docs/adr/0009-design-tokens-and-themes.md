# ADR 0009: Design tokens, themes and the receipt excerpt

- Status: Accepted
- Date: 2026-11-30

## Context

The web app moved to the Perspective design system (version 2, shared with a second product). The
handoff asks for one source of visual truth: primitives feed a brand layer, the brand feeds light and
dark themes, and components only read semantic roles. It also sets acceptance rules that are easy to
erode over time: no raw colour, radius, shadow or spacing outside the token file, both themes switched
by an attribute on `<html>` without a reload, and every interactive element with hover, focus-visible,
active and disabled states.

Two parts of the design go beyond what the API exposes today. The review screen shows the receipt
next to the fields and highlights the line a field came from, and the purchase page shows the receipt
as a paper slip.

## Decision

- `apps/frontend/src/styles/tokens.css` holds the Figma variables: palette primitives, the KeepProof
  brand values (radii, control heights, page spacing, Golos Text weights) and 52 semantic roles for
  each theme. Components use `.c-*` classes and read only `--color-*`, `--space-*`, `--radius-*`,
  `--size-*` and `--shadow-*`.
- `data-theme="light | dark | system"` on `<html>` selects the theme. `system` follows
  `prefers-color-scheme` in CSS, so the first paint is right without JavaScript. A stored choice is
  applied by `public/theme-init.js`, an external script because the CSP forbids inline scripts.
- Stylelint runs in `npm run quality` and CI with `color-no-hex`, a ban on colour functions, and
  allow-lists that force spacing, radius and shadow values through tokens. The token file is the only
  exception.
- Golos Text is self-hosted from `@fontsource/golos-text`, limited to weights 400, 500 and 600 and to
  the latin and cyrillic subsets, with `unicode-range` so English pages never fetch cyrillic files.
- Icons come from `@lucide/vue`, the library the Figma icon set was drawn from, rendered at stroke 1.5.
- The receipt panel on review and purchase pages is a reconstruction from the extracted or confirmed
  values, not the original image or OCR text. Focusing a field highlights its line in that
  reconstruction and names the extractor source (for example, "Read from the TOTAL line").

## Consequences

- Visual changes start in Figma and land in one file; a raw value in any other stylesheet fails CI.
- Dark mode is a token swap, not per-component overrides.
- The receipt reconstruction is honest about what the system knows, but it does not show print
  quality or the exact position of a line on the paper. Showing the original inline would need either
  OCR geometry from the extractor or an inline-image endpoint compatible with the
  `same-origin receipt download gateway` in [ADR 0008](0008-same-origin-receipt-download-gateway.md).
  PDFs cannot be framed under the current `frame-ancestors 'none'` policy.
- Swagger UI ships light-only styles; its overrides live in a lazily loaded `api-docs.css` and only
  cover the surfaces the docs page uses.
