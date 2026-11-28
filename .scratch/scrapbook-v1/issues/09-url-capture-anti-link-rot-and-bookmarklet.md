# 09: URL Paste, Anti-Link-Rot Capture & Browser Bookmarklet

**What to build:** Deliver fast zero-friction capture from anywhere via a unified `POST /api/v1/capture` endpoint (with CORS enabled for localhost bookmarklet posting), global `Ctrl+V` paste inside the app, a Quick Capture modal, and an installable one-click browser Bookmarklet (`GET /api/v1/bookmarklet`). Image/GIF URLs download locally into `MediaStore` (original + thumbnail) so links never rot; webpage URLs scrape title and thumbnail locally into rich `bookmark` Library Items; pasting or dropping media/URLs directly onto a Board both saves them to the central Library and places them on that Board.

**Blocked by:** 02: Central Masonry Library & Local File Upload/Drop, 03: Freeform Board Canvas & Library Placements

**Status:** ready-for-agent

**References:** Spec `.scratch/scrapbook-v1/spec.md`, ADR-0001, ADR-0002, ADR-0003.

- [ ] `POST /api/v1/capture` accepts `{ url?, text?, title?, tags?, boardId?, x?, y? }`, uses an injected `fetcher` to download image/GIF URLs locally into `MediaStore` (original + `.webp` thumbnail), or scrapes webpage title + `og:image`/`twitter:image` thumbnail into a local `bookmark` Library Item (gracefully falling back when metadata/thumbnail is unavailable).
- [ ] If `boardId` is supplied with `POST /api/v1/capture` (or file upload), the server creates both the Library Item and the Board Placement atomically.
- [ ] Pressing `Ctrl+V` anywhere outside text inputs pastes clipboard images (saved to Library + placed on active Board), URLs (routed to `/api/v1/capture`), or plain text (created as a Board Note).
- [ ] Dropping a local file directly onto the Board canvas saves it to the Library and places it at the drop coordinates.
- [ ] `GET /api/v1/bookmarklet` (and an accessible UI dialog inside the app) provides a one-click draggable Bookmarklet that posts the active browser page URL/title to `/api/v1/capture` with working CORS headers and brief confirmation feedback.
- [ ] Covered by HTTP seam tests (with fake `fetcher` verifying image download, webpage scraping, fallback handling, CORS headers, and atomic Library+Placement creation) and UI seam tests.
