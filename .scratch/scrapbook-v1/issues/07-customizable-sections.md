# 07: Customizable Sections

**What to build:** Implement resizable **Sections** as Board Elements that visually group regions of a junk-journal spread. Users draw a Section via the toolbar Section tool, drag/resize it, rename its heading inline/on double-click, and customize its border style, heading look, heading font, heading size in `pt`, and color from the floating contextual bar.

**Blocked by:** 03: Freeform Board Canvas & Library Placements

**Status:** ready-for-agent

**References:** Spec `.scratch/scrapbook-v1/spec.md`, GLOSSARY.md, prototype branch `prototype/junk-journal-ui`.

- [ ] `section` Board Elements persist via `/api/v1/boards/:id/elements` and `/api/v1/elements/:id` with `x`, `y`, `w`, `h`, `label`, `borderStyle`, `borderColor`, `labelStyle`, `labelFont`, `labelSizePt`, and `labelColor`.
- [ ] Supports all 7 border styles: `sketch` (hand-drawn SVG frame), `dashed`, `dotted`, `solid`, `double`, `corners` (photo-corner brackets), and `none`.
- [ ] Supports all 5 heading looks: `tape` (masking tape strip), `pill`, `tab` (folder tab), `underline`, and `plain`.
- [ ] Selecting a Section exposes border style, heading look, all 8 journal fonts, `− | [n] pt | +` heading size stepper (`8pt`–`96pt`), color swatches, `Rename`, and `Remove` in the floating contextual bar.
- [ ] Sections default to the Board's current light/dark default ink and adapt cleanly when Page Background polarity flips.
- [ ] Covered by HTTP seam tests and UI seam tests.
