# 05: Page Backgrounds & Default Ink Adaptation

**What to build:** Give every Board customizable full-page atmosphere via the top-right `Background` popover (and one-click `Set as BG` on any selected image Placement), plus automatic **Default Ink Adaptation**. Users can pick light/dark solid page colors or any custom color, switch paper surface patterns (`dot`, `lined`, `graph`, `none`), or set/remove a background image (from the Library or uploaded locally) with `cover`/`tile` fit and a dim overlay slider. Whenever a Board's Page Background crosses between light and dark polarity, default-ink elements (`#231f1d` ↔ `#f4efe6`) and the active drawing ink automatically flip to preserve crisp readability.

**Blocked by:** 03: Freeform Board Canvas & Library Placements

**Status:** ready-for-agent

**References:** Spec `.scratch/scrapbook-v1/spec.md`, GLOSSARY.md, prototype branch `prototype/junk-journal-ui`.

- [ ] `PATCH /api/v1/boards/:id` persists per-board `PageBackground` (`mode`, `color`, `imageAssetKey`, `fit`, `dim`, `pattern`), and uploading a custom background image stores it via `MediaStore` using relative asset keys.
- [ ] The `Background` popover lets the user pick curated light & dark swatches, choose a custom color, toggle `dot`/`lined`/`graph`/`none` paper patterns, pick a Library image or upload a local file, adjust `cover`/`tile` fit and `dim` (`0%`–`85%`), and remove the background image.
- [ ] Selecting any image Placement and clicking `Set as BG` immediately sets it as that Board's background image.
- [ ] Paper pattern contrast adapts automatically to light vs. dark page colors.
- [ ] **Default Ink Adaptation:** Switching a Board's Page Background across the light/dark threshold (or setting/clearing a background image) automatically flips elements using default dark/light ink (Decor, Arrows, Strokes, Section borders/headings, transparent Notes) and the active drawing ink color, while preserving custom accent colors, and persists the updated colors.
- [ ] Covered by HTTP seam tests and UI seam tests verifying persistence and light↔dark ink flipping.
