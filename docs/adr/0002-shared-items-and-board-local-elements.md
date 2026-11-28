# ADR-0002: Shared Library Items vs. Board-Local Placements and Board Elements

- **Status:** Accepted
- **Date:** 2026-11-28

## Context

Users dump raw visual inspiration into a central Masonry Library and also drop images/links directly onto freeform Boards, reusing the same references across multiple Boards with different crops, frames, and captions, while annotating Boards with junk-journal markings.

## Decision

- Every image, GIF, video, or web bookmark—whether added via the Library, Bookmarklet, or dropped/pasted directly onto a Board—is stored once as a **Library Item** in the central Library.
- Placing a Library Item on a Board creates a **Placement** referencing that Library Item. Shared metadata (title, tags, source URL, media file) lives on the Library Item; visual presentation (x, y, w, h, rotation, z-index, non-destructive crop, frame, Polaroid/board caption, caption font & `pt` size) lives on the Placement.
- Removing a Placement deletes only the Placement; deleting a Library Item removes the asset and its Placements across Boards.
- **Board Elements** (Notes, Sections, Arrows, Decor, Strokes) live solely on their Board so whiteboard/journal marks do not pollute the central Library. Notes may explicitly be promoted to the Library.

## Consequences

- Editing tags or source URLs updates an item everywhere without duplicating files on disk.
- Cropping or framing an image as a Polaroid on one Board never mutates the original file or affects other Boards.
