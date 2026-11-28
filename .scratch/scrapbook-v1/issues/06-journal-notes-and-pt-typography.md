# 06: Journal Notes & Expressive pt Typography

**What to build:** Implement freeform Board Notes as first-class Board Elements so users can write journal headlines, margin notes, and colored paper cards directly on any Board. Notes support all 8 journal fonts (`Caveat`, `Reenie Beanie`, `Permanent Marker`, `Playfair Display`, `Cormorant Garamond`, `Fraunces`, `Space Mono`, `Inter`), exact font sizing in `pt` (`8pt`–`96pt`), custom text colors, paper background colors—including `transparent` for frameless text directly on the page—rotation, resizing, and an explicit `Save to Library` action to promote a Board Note into a reusable Library Item.

**Blocked by:** 03: Freeform Board Canvas & Library Placements

**Status:** ready-for-agent

**References:** Spec `.scratch/scrapbook-v1/spec.md`, ADR-0002, prototype branch `prototype/junk-journal-ui`.

- [ ] `POST /api/v1/boards/:id/elements`, `PATCH /api/v1/elements/:id`, and `DELETE /api/v1/elements/:id` persist `note` Board Elements (`x`, `y`, `w`, `h`, `rotation`, `z`, `text`, `font`, `fontSizePt`, `textColor`, `bgColor`) without polluting the central Library.
- [ ] `POST /api/v1/elements/:id/promote` creates a `note` Library Item from an existing Board Note while leaving the Board Note intact.
- [ ] Clicking the Note tool and clicking the canvas creates an editable Note; double-clicking edits its text directly.
- [ ] Selecting a Note shows the floating contextual bar with the 8-font selector, `− | [n] pt | +` size stepper, text color swatches, card background swatches (including `transparent`), layer controls, `Save to Library`, and `Remove`.
- [ ] Transparent Notes render with zero card border/shadow directly onto the Board and participate in Default Ink Adaptation when using default ink.
- [ ] Covered by HTTP seam tests (CRUD, persistence, promotion to Library) and UI seam tests (`pt` sizing, font/color changes, transparent mode).
