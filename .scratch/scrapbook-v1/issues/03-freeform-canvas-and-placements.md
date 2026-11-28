# 03: Freeform Board Canvas & Library Placements

**What to build:** Turn each Board into a working infinite freeform canvas with toolbar-first navigation (Select tool, Pan tool, bottom-right zoom controls `−` / `% reset` / `+`, plus scroll-zoom and empty-canvas drag-to-pan). Users can drag Library Items from the Library drawer directly onto an exact spot on the Board using Pointer Events (or click `+ Board` to place), creating independent Placements. Placements can be single- or multi-selected (`Shift+click` or marquee), group-moved, resized, rotated, re-layered (`↑`/`↓`), and removed from the Board without deleting the Library Item; deleting a Library Item from the Library cascades to remove its Placements across all Boards.

**Blocked by:** 02: Central Masonry Library & Local File Upload/Drop

**Status:** ready-for-agent

**References:** Spec `.scratch/scrapbook-v1/spec.md`, ADR-0002, ADR-0003, prototype branch `prototype/junk-journal-ui`.

- [ ] `POST /api/v1/boards/:id/placements`, `PATCH /api/v1/placements/:id`, and `DELETE /api/v1/placements/:id` persist Placement position, size, rotation, and z-order in device-independent board-world coordinates.
- [ ] Placing the same Library Item onto multiple Boards creates independent Placements; moving, resizing, or removing one Placement never affects other Boards or the Library Item itself.
- [ ] Deleting a Library Item cascades (`ON DELETE CASCADE`) to remove all of its Placements across all Boards.
- [ ] Library cards display an accurate badge showing how many Boards currently place that Library Item.
- [ ] Pointer-Event drag-and-drop from the Library drawer drops the item at the exact world coordinates under the pointer, and clicking `+ Board` places it cleanly in the visible viewport.
- [ ] Image, bookmark, note, and short video Placements render cleanly on the canvas (with inline video playback and clickable bookmark links), support multi-select + group move, corner resize, top-handle rotate, layer ordering, and removal via the floating contextual bar or Delete key.
- [ ] Covered by HTTP seam tests (placement CRUD, isolation, Library cascade delete, usage counts) and UI/Playwright pointer-interaction tests.
