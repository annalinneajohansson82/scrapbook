# 04: Placement Framing, Polaroid Captions & Non-Destructive Crop

**What to build:** Add tactile junk-journal presentation controls to image Placements via the floating contextual selection bar: non-destructive per-board cropping, Photo Frames (`none`, `polaroid`, `taped`, `torn`), and board-local captions. When set to `polaroid`, the Placement renders a classic warm-white Polaroid border with a dedicated thick white bottom chin beneath the photo where the caption appears as if handwritten directly on the Polaroid—supporting double-click-to-edit on the chin, all 8 journal fonts, and an exact `pt` font size stepper.

**Blocked by:** 03: Freeform Board Canvas & Library Placements

**Status:** ready-for-agent

**References:** Spec `.scratch/scrapbook-v1/spec.md`, ADR-0002, prototype branch `prototype/junk-journal-ui`.

- [ ] Placement persistence (`PATCH /api/v1/placements/:id`) stores non-destructive `crop`, `frame` (`none` | `polaroid` | `taped` | `torn`), `boardNote`, `captionFont` (8 font IDs), and `captionSizePt` (`8`–`96`), persisting across reloads without modifying the original media file or other Boards' Placements.
- [ ] Selecting an image Placement lets the user toggle/adjust non-destructive crop and switch between `none`, `polaroid`, `taped`, and `torn` frames.
- [ ] The `polaroid` frame renders the photo above a dedicated bottom white Polaroid chin; the caption renders strictly inside that white bottom margin (never overlapping the photo) using the selected font and `pt` size.
- [ ] Double-clicking the Polaroid's bottom white chin (or clicking `Caption` in the floating bar) lets the user edit the caption in place, and the floating bar exposes the 8-font picker + `− | [n] pt | +` size stepper.
- [ ] Non-Polaroid placements display optional board-local captions cleanly and never leak captions to other Boards using the same Library Item.
- [ ] Covered by HTTP seam tests (crop/frame/caption persistence & cross-board isolation) and UI seam tests.
