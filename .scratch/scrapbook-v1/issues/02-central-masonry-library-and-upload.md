# 02: Central Masonry Library & Local File Upload/Drop

**What to build:** Build the Central Masonry Library accessible from the Variant A top-right `Library` pill as a slide-out right drawer that can toggle to full-screen masonry view and back. Users can upload or drag-and-drop local image, GIF, short video, and `.txt`/`.md` files into the Library; the server saves full-resolution originals and generates lightweight `.webp` thumbnails via `MediaStore`, serves paginated Library queries, supports searching by title/tags and filtering by tag chips, and lets users edit shared item metadata (title, tags, source URL) or delete Library Items (cleaning up local media files).

**Blocked by:** 01: App Foundation, Local Server & First Board Shell

**Status:** ready-for-agent

**References:** Spec `.scratch/scrapbook-v1/spec.md`, ADR-0001, ADR-0002, ADR-0003, prototype branch `prototype/junk-journal-ui`.

- [ ] `POST /api/v1/library/upload` accepts multipart uploads for images/GIFs, short videos, and `.txt`/`.md` note files, storing originals + generated `.webp` display thumbnails in `MediaStore` (for images) and readable text content (for notes).
- [ ] `GET /api/v1/library` supports `q` (title/tag/content search), `tag`, `cursor`, `limit`, and `updatedSince`, returning relative `originalUrl`/`thumbUrl` and a count of Boards using each Library Item.
- [ ] `PATCH /api/v1/library/:id` updates shared title, tags, and source URL; `DELETE /api/v1/library/:id` deletes the record and removes its files from `MediaStore`.
- [ ] The slide-out Library drawer renders a responsive masonry grid (2 columns in drawer mode, multi-column in full-screen mode) showing images, inline-playable video badges, and readable note previews.
- [ ] Dragging local files onto the Library drawer or using the upload picker immediately saves and displays them in the masonry wall without page reload.
- [ ] Search input and tag chips filter the Library live, and users can edit an item's title/tags or delete it from the Library.
- [ ] Covered by HTTP seam tests (upload, thumbnail creation, pagination, search/tag filter, metadata edit, file cleanup on delete) and UI seam tests.
