# 08: Hand-Drawn Arrows, Doodles & Lines, and Freehand Sketching

**What to build:** Bring the tactile hand-drawn toolkit to life on the Board canvas:
1. **Hand-Drawn Arrows (`↗`):** Clicking the Arrow tool opens a visual popover showing live hand-drawn SVG preview cards for all 6 arrow styles (`curved`, `swoosh`, `straight`, `double`, `dashed`, `loop`), ink color swatches, and `pen`/`marker` brush toggles. Dragging on the canvas draws the arrow; placed arrows remain selectable (generous hit area), movable as a whole, editable via draggable start/end endpoint handles, and customizable via the floating bar (style, flip curve, brush, color, delete).
2. **Doodles & Lines (`✦`):** Opens a 2-tab visual popover (**Doodles**: 8 hand-drawn doodles; **Lines & Dividers**: 6 hand-drawn lines—no physical ephemera or arrows) with contrast-adaptive preview wells (`on-light` when dark ink is chosen, `on-dark` when light ink is chosen). Items can be Pointer-Event dragged and dropped directly onto an exact spot on the Board (or clicked to place), then moved, resized, rotated, layered, and recolored.
3. **Freehand Sketching (`✎`):** Draws smooth freehand SVG Strokes in `pen`, `marker`, or translucent `highlighter` brush with selectable ink color.

**Blocked by:** 03: Freeform Board Canvas & Library Placements

**Status:** ready-for-agent

**References:** Spec `.scratch/scrapbook-v1/spec.md`, GLOSSARY.md, prototype branch `prototype/junk-journal-ui`.

- [ ] `arrow`, `decor`, and `stroke` Board Elements persist cleanly via `/api/v1/boards/:id/elements` and `/api/v1/elements/:id` across reloads.
- [ ] `Hand-Drawn Arrows` (`↗`) renders all 6 arrow styles as visual preview cards (matching the `Doodles & Lines` grid pattern) with contrast-adaptive preview wells, color picker, and `pen`/`marker` brush toggle.
- [ ] Placed Arrows can be re-selected by clicking near the path, dragged by body to move, reshaped by dragging start/end endpoint handles, flipped (`⇄ Flip`), restyled, recolored, or deleted.
- [ ] `Doodles & Lines` (`✦`) contains only the 8 Doodles (`sparkle`, `starCluster`, `heart`, `circle`, `flower`, `leafSprig`, `burst`, `spiral`) and 6 Lines (`swirl`, `zigzag`, `scallop`, `bracket`, `dottedLine`, `sketchRule`)—zero ephemera and zero arrows—and supports Pointer-Event drag-and-drop onto exact Board coordinates as well as click-to-place.
- [ ] Freehand Pen (`✎`) draws and persists `pen`, `marker`, and `highlighter` Strokes in the chosen ink color.
- [ ] Covered by HTTP seam tests and UI/Playwright tests verifying arrow re-selection/endpoint editing, decor drag-and-drop placement, and persistence.
