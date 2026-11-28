# Scrapbook v1 — Personal Local-First Digital Junk Journal & Moodboard

**Status:** ready-for-agent

## Problem Statement

When collecting visual references, design inspiration, links, short clips, and half-formed creative ideas across different projects, existing tools force an awkward split: bookmark/archive tools (Pinterest, Are.na, Eagle) are great for fast visual dumping but rigid for expressive composition, while whiteboards (Miro, Figma, PureRef) are great for freeform spatial layouts but feel sterile, lack a reusable central archive, rely on cloud accounts, or let saved web links rot over time. I want a personal, fast, local-first space where I can dump references effortlessly into one archive and compose expressive, tactile **digital junk journal** spreads—with custom page backgrounds, fonts, colors, hand-drawn arrows, doodles, and Polaroid-style framing—while owning my files locally on disk.

## Solution

**Scrapbook** is a local-first webapp combining two tightly coupled surfaces in a minimalist floating-chrome layout (validated as Variant A in the UI prototype on branch `prototype/junk-journal-ui`):

1. **Central Masonry Library** — A single searchable, tag-filtered masonry archive accessible via a slide-out right drawer (expandable to full screen) where every saved image, GIF, short video clip, readable text/markdown note, and web bookmark lives once, backed by real files in a local folder on disk and a local SQLite database. Includes a user-configured **Inbox Folder** with one-click **Inbox Sync** so files dropped into a synced cloud folder (e.g., Google Drive desktop, Dropbox, Syncthing) are ingested into the Library and moved to `imported/`.
2. **Freeform Digital Junk Journal Boards** — Full-bleed infinite canvases that default to light warm journal paper with dark ink (automatically adapting default-ink elements to light ink when switched to a dark color or background image). Users drag or click Library Items onto Boards as non-destructive Placements (with crop, rotation, frames including authentic Polaroid captions, and board-local notes), and layer expressive Board Elements—customizable Notes, bordered Sections, selectable/endpoint-draggable hand-drawn Arrows, drag-and-drop hand-drawn Doodles & Lines, and freehand Strokes—using a toolbar-first interface with `pt`-based typography and a one-click browser Bookmarklet for rapid capture.

## User Stories

1. As a collector, I want to drag and drop image, GIF, or short video files from my computer into the Library, so that they are saved immediately to my local folder and visible in the masonry grid.
2. As a collector, I want to press `Ctrl+V` anywhere in the app to paste an image from my clipboard, a URL, or plain text, so that capturing inspiration takes zero friction.
3. As a collector, I want to drag or paste an image, GIF, video, or URL directly onto a Board and have it automatically saved as a Library Item too, so that nothing I collect ever gets stranded inside one Board.
4. As a collector, I want pasted or captured image/GIF URLs to be downloaded into my local media folder automatically, so that my Boards never suffer from broken links or link rot.
5. As a collector, I want pasted webpage URLs to save a cached title, thumbnail image, and clickable source URL as a rich bookmark Library Item, so that I can visually recognize and revisit web references later.
6. As a collector, I want to install a one-click browser Bookmarklet from the app, so that I can save any webpage or image straight to my Library without switching tabs.
7. As a collector, I want to search my Library by title or tags and filter by tag chips, so that I can quickly surface relevant references as my archive grows.
8. As a collector, I want to expand the slide-out Library drawer to a full-screen masonry wall and collapse it back to a side drawer or hide it completely, so that I can seamlessly switch between deep browsing and uncluttered composing.
9. As a collector, I want every Library Item card to show how many Boards currently use it, so that I know what is already placed versus unsorted.
10. As a collector, I want to edit a Library Item's title, tags, or source URL once and see those changes reflected everywhere it appears, so that my archive stays organized without duplicate edits.
11. As a collector, I want to delete a Library Item from the Library and have both its local media files and its Placements across Boards cleaned up, so that unwanted items do not leave orphaned data.
12. As a journaler, I want to create, rename, switch between, and delete multiple Boards, so that each creative project or theme has its own dedicated junk-journal spread.
13. As a journaler, I want every Board to open on a full-bleed infinite canvas with toolbar-first clickable tools and zoom controls (`−`, percentage/reset, `+`, plus scroll-zoom and drag-to-pan), so that I never have to memorize keyboard shortcuts to navigate.
14. As a journaler, I want to drag any Library Item from the Library drawer directly onto an exact spot on the Board (or click a quick-add button), so that composing spreads feels direct and tactile.
15. As a journaler, I want to place the same Library Item onto multiple Boards with completely independent positions, sizes, rotations, z-orders, crops, frames, and captions, so that one reference can serve different visual roles.
16. As a journaler, I want to remove a Placement from a Board without deleting the underlying Library Item, so that I can freely experiment with compositions without losing saved assets.
17. As a journaler, I want to drag, multi-select (`Shift+click` or marquee), group-move, resize, rotate, and adjust layer order (bring forward / send back) for items on a Board, so that I have full spatial control.
18. As a journaler, I want to apply a non-destructive crop to an image Placement on a specific Board and uncrop/adjust it later, so that I can focus on a detail without altering the original file.
19. As a journaler, I want to apply junk-journal Photo Frames (`none`, `polaroid`, `taped`, `torn`) to image Placements on a Board, so that photos feel physical and curated rather than flat rectangles.
20. As a journaler, I want the `polaroid` frame to render a dedicated thick white bottom chin beneath the photo where my caption appears as if handwritten directly on the Polaroid, with editable caption font and `pt` font size and double-click-to-edit on the chin itself, so that captioned photos feel authentic.
21. As a journaler, I want to play uploaded or linked short video clips inline on a Board and in the Library, so that motion references live alongside still images.
22. As a journaler, I want every Board to start on a warm light paper Page Background with dark default ink, so that new spreads feel like opening a fresh journal page.
23. As a journaler, I want to change a Board's Page Background to any curated swatch or custom color, toggle between paper patterns (`dot`, `lined`, `graph`, `none`), or set and remove a full-board background image (picked from the Library, uploaded from disk, or triggered via one-click `Set as BG` on any selected photo) with `cover`/`tile` fit and a dim overlay slider, so that every Board has its own atmosphere.
24. As a journaler, I want Default Ink Adaptation to automatically flip default-ink Board Elements (Decor, Arrows, Strokes, Section borders/headings, transparent Notes) and my active drawing ink between dark ink and light ink whenever I switch a Board's Page Background across the light/dark threshold, so that my spread remains legible without manual recoloring.
25. As a journaler, I want to place freeform Notes on a Board and customize their font (from an expressive set of handwritten, pencil script, marker, editorial serif, italic serif, vintage display, typewriter mono, and clean sans fonts), exact font size in `pt`, text color, rotation, and card background color—including `transparent` for writing headlines and margin annotations directly on the page—so that text feels part of the journal spread.
26. As a journaler, I want Board Notes to stay local to their Board by default, with an explicit `Save to Library` action when I want to reuse a quote or note across Boards, so that quick margin scribbles do not clutter my Library.
27. As a journaler, I want to draw resizable Sections on a Board and customize their border style (`sketch`, `dashed`, `dotted`, `solid`, `double`, `corners`, `none`), heading look (`tape`, `pill`, `tab`, `underline`, `plain`), heading font, heading font size in `pt`, color, and title, so that I can visually cluster related items in a style that matches the page.
28. As a journaler, I want to pick from visual live-preview hand-drawn Arrow styles (`curved`, `swoosh`, `straight`, `double`, `dashed`, `loop`) with ink color and brush (`pen`, `marker`) right from the Hand-Drawn Arrows tool popover, and drag on the canvas to draw them, so that connectors look organic and intentional.
29. As a journaler, I want to re-select any placed Arrow after drawing it, drag its body to move it, drag either its start or end handle to reposition tips, flip its curve direction, switch its style/brush/color, or delete it, so that arrows remain effortlessly editable.
30. As a journaler, I want to browse hand-drawn Doodles and decorative Lines/Dividers in a dedicated `Doodles & Lines` popover (with contrast-aware preview wells and color picker) and drag-and-drop them directly onto the exact spot on the Board (or click to place), then move, resize, rotate, layer, and recolor them, so that I can embellish spreads without cluttering them with stickers/ephemera.
31. As a journaler, I want to sketch freehand Strokes on a Board with selectable ink color and brush (`pen`, `marker`, `highlighter`), so that I can underline, circle, or annotate freely by hand.
32. As a collector, I want to configure a local **Inbox Folder** path (such as my Google Drive desktop sync folder) in settings and click a **Sync** button in the Library to import any images, GIFs, short videos, `.txt`/`.md` notes, and `.url`/`.webloc` or URL-only text files sitting there, so that anything I drop into my synced drive from desktop or phone lands straight in my Library.
33. As a collector, I want **Inbox Sync** to move each successfully ingested file into an `imported/` subfolder inside the Inbox Folder and show a clear summary of imported vs. skipped/unsupported files, so that my dropbox stays empty and never creates duplicate Library Items.
34. As a collector, I want `.txt` and `.md` files imported via **Inbox Sync** (or uploaded) to appear as readable `note` Library Items that I can preview in the Library and drag onto any Board as a Note/card, so that text snippets and markdown notes live alongside my visual references.
35. As a developer/owner, I want my media stored as normal files (`originals/` and generated `thumbs/`) behind a clean `MediaStore` interface and all data served via a versioned JSON API (`/api/v1/...`) with UUIDs, timestamps, pagination, and device-independent coordinates (`pt` fonts + board-world units), so that I can back up my files easily today and build a separate mobile UI against the same backend later without rewriting the server.

## Implementation Decisions

### Architecture & Module Boundaries
- **Frontend SPA (React + TypeScript + Vite):** Owns canvas rendering, camera pan/zoom, pointer-driven manipulation (select, multi-select, drag, resize, rotate, arrow endpoints, freehand stroke capture, drag-and-drop from Library & Doodles/Lines), toolbar-first floating controls (Variant A layout), and optimistic UI updates synced to the local API.
- **Local API Server (Node + Hono + TypeScript):** Single source of truth for all domain mutations, validation (Zod schemas shared with the frontend), URL media downloading, webpage OpenGraph/title/thumbnail scraping, thumbnail generation, SQLite persistence, and static serving of stored media.
- **`MediaStore` Module (Storage Interface):** Deep module exposing `putOriginal`, `putThumb`, `getStream`/`getBytes`, and `delete` keyed strictly by relative asset keys (e.g. `originals/<uuid>.<ext>`, `thumbs/<uuid>.webp`). Local-disk implementation writes into `data/media/`. Never stores absolute OS paths or `localhost` origins in SQLite or API responses; media is always referenced via relative `/api/v1/media/<key>` URLs.
- **Ingest / Link-Scraper Module:** Accepts an injected `fetcher` dependency. For image/GIF URLs, downloads bytes to `MediaStore` and generates a display thumbnail. For webpage URLs, fetches HTML metadata (title, `og:image`/`twitter:image`/favicon), downloads the thumbnail locally into `MediaStore` when available, and returns a `bookmark` Library Item preserving the original URL.
- **Inbox Sync Module:** Scans the configured local **Inbox Folder** (top-level files only, skipping hidden dotfiles and the `imported/` directory). Routes images/GIFs (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.avif`) and short videos (`.mp4`, `.webm`, `.mov`) through `MediaStore`, parses `.url`/`.webloc` or single-URL `.txt`/`.md` files through the Link-Scraper into `bookmark` Library Items, and imports other `.txt`/`.md` files as `note` Library Items (storing readable text/markdown content and filename-derived title). Moves each ingested file to `<inboxFolder>/imported/` (suffixing collisions) and returns `{ imported, skipped, errors }`.
- **SQLite Repository Module:** Persists `settings` (including `inboxFolderPath`), `library_items` (including optional `content` for `note` items), `tags`, `library_item_tags`, `boards`, `placements`, and `board_elements` in `data/scrapbook.db` using WAL mode and foreign-key cascades (`ON DELETE CASCADE` on `placements.library_item_id` so deleting a Library Item cleans up its Placements cleanly, while deleting a Placement never touches `library_items`).
- **Pluggable Auth Middleware Slot:** Single Hono middleware hook registered on `/api/v1/*` that defaults to pass-through on localhost and can enforce a personal bearer token later when exposed over LAN/Tailscale or mobile.

### Core Domain Schema & Decision-Rich Shapes
*(Distilled from the validated prototype on branch `prototype/junk-journal-ui` — all IDs are UUIDs, all timestamps ISO-8601 UTC, all canvas positions/sizes in board-world units, all font sizes in `pt`.)*

```ts
type FontId = "hand" | "script" | "marker" | "serif" | "italic" | "display" | "mono" | "sans";
type PaperPattern = "dot" | "lined" | "graph" | "none";
type PhotoFrame = "none" | "polaroid" | "taped" | "torn";
type SectionBorder = "sketch" | "dashed" | "dotted" | "solid" | "double" | "corners" | "none";
type SectionLabelStyle = "tape" | "pill" | "tab" | "underline" | "plain";
type ArrowStyle = "curved" | "swoosh" | "straight" | "double" | "dashed" | "loop";
type BrushStyle = "pen" | "marker" | "highlighter";

interface PageBackground {
  mode: "color" | "image";
  color: string;          // default "#f6f1e7" (warm light paper)
  imageAssetKey?: string; // relative MediaStore key (or Library Item original)
  fit: "cover" | "tile";
  dim: number;            // 0..0.85 overlay scrim for legibility
  pattern: PaperPattern;
}

interface Placement {
  id: string;
  boardId: string;
  libraryItemId: string;
  x: number; y: number; w: number; h: number;
  rotation: number;
  z: number;
  crop?: { x: number; y: number; scale: number } | null; // non-destructive
  frame: PhotoFrame;
  boardNote: string;      // rendered in bottom white chin when frame === "polaroid"
  captionFont: FontId;
  captionSizePt: number;
}
```

- **Board Elements (`board_elements`):** Discriminated union by `kind` (`note` | `section` | `arrow` | `decor` | `stroke`), storing common `id`, `boardId`, `z`, `createdAt`, `updatedAt`, and validated JSON payload per kind:
  - `note`: `{ x, y, w, h, rotation, text, font, fontSizePt, textColor, bgColor }` (`bgColor: "transparent"` renders frameless text directly on the page).
  - `section`: `{ x, y, w, h, label, borderStyle, borderColor, labelStyle, labelFont, labelSizePt, labelColor }`.
  - `arrow`: `{ x1, y1, x2, y2, style, flip: 1 | -1, color, brush: "pen" | "marker" }`.
  - `decor`: `{ kind, x, y, w, h, rotation, color }` covering the hand-drawn **Doodles** (`sparkle`, `starCluster`, `heart`, `circle`, `flower`, `leafSprig`, `burst`, `spiral`) and **Lines & Dividers** (`swirl`, `zigzag`, `scallop`, `bracket`, `dottedLine`, `sketchRule`)—explicitly no physical ephemera (no stamps, washi stickers, paperclips, pushpins, tickets, wax seals).
  - `stroke`: `{ points: [number, number][], color, brush }`.

### API Contracts (`/api/v1`)
- `GET /api/v1/library?q=&tag=&cursor=&limit=&updatedSince=` — Paginated Library listing with board usage counts and relative `originalUrl` + `thumbUrl`.
- `POST /api/v1/library/upload` — Multipart file upload (image/GIF/video) → writes original + thumbnail via `MediaStore`, optionally creates a Placement if `boardId` + coordinates are provided.
- `POST /api/v1/capture` — Unified JSON capture endpoint (used by in-app URL paste, Quick Capture, and the browser Bookmarklet with CORS enabled for localhost bookmarklet posting) accepting `{ url?, text?, title?, tags?, boardId?, x?, y? }`.
- `PATCH /api/v1/library/:id` & `DELETE /api/v1/library/:id` — Edit shared title/tags/sourceUrl or delete item (cascading Placements and removing `MediaStore` files).
- `GET /api/v1/boards`, `POST /api/v1/boards`, `GET /api/v1/boards/:id`, `PATCH /api/v1/boards/:id` (name + Page Background), `DELETE /api/v1/boards/:id`.
- `POST /api/v1/boards/:id/placements`, `PATCH /api/v1/placements/:id`, `DELETE /api/v1/placements/:id`.
- `POST /api/v1/boards/:id/elements`, `PATCH /api/v1/elements/:id`, `DELETE /api/v1/elements/:id`, plus `POST /api/v1/elements/:id/promote` (promotes a Note to a Library Item).
- `GET /api/v1/media/:bucket/:filename` — Streams original or thumbnail media with cache headers.
- `GET /api/v1/settings` & `PATCH /api/v1/settings` — Read/update app settings (including `inboxFolderPath`, validated for directory existence on save).
- `POST /api/v1/inbox/sync` — Runs **Inbox Sync** on the configured Inbox Folder, returning `{ imported: LibraryItem[], skipped: { filename, reason }[], errors: { filename, error }[] }`.
- `GET /api/v1/bookmarklet` — Returns the ready-to-drag Bookmarklet `javascript:` snippet pointing at the running server origin.

### Key UX & Interaction Decisions
- **Pointer-Event Dragging Everywhere:** Canvas manipulation and dragging Library Items or Doodles/Lines onto a Board use Pointer Events (never relying solely on HTML5 `draggable`) with click/tap-to-place as a fallback.
- **Default Ink Adaptation:** Computing background polarity (`isBoardDark` from perceptual luminance `< 145` or active background image) runs as a pure domain function applied whenever Page Background crosses light↔dark, flipping default dark ink (`#231f1d`) ↔ default light ink (`#f4efe6`) across Board Elements, transparent Notes, and active drawing ink while leaving custom accent colors untouched.
- **Visual Tool Popovers:** `Hand-Drawn Arrows` (`↗`) and `Doodles & Lines` (`✦`) share the same visual preview-card grid pattern, with contrast-adaptive preview wells (`on-light` well when dark ink is selected, `on-dark` well when light ink is selected).
- **Typography Controls:** Every text surface (Notes, Section headings, Polaroid captions) uses a uniform `pt` stepper/number input (`8pt`–`96pt`) alongside the 8 journal fonts.
- **Single Dev Command:** One root script starts both the Hono local server and the Vite dev server (with Vite proxying `/api/v1` to Hono), keeping startup effortless.

## Testing Decisions

### What Makes a Good Test
- Test **external, user-visible behavior** through real boundaries—never internal implementation details, CSS class names, private helper internals, or mocked React hooks.
- Keep fakes strictly at external I/O boundaries (remote HTTP `fetcher` for URL downloads/link scraping, browser clipboard/file events). Never mock SQLite, Hono routing, or domain reducers.

### Testing Seams (2 High-Level Seams)
1. **Local Server HTTP Seam (`createApp({ dbPath, mediaDir, fetcher })`):**
   - Runs Vitest tests directly against the real Hono `app.request(...)` backed by a real temporary SQLite DB and temporary `mediaDir`, injecting only a fake `fetcher`.
   - Verifies: file upload + thumbnail generation, URL image/GIF anti-link-rot download, webpage bookmark scraping, Bookmarklet `/api/v1/capture` + CORS, **Inbox Sync** (images, videos, `.txt`/`.md` notes, URL-only `.txt` & `.url`/`.webloc` bookmarks, moving to `imported/`, collision suffixing, skipping dotfiles/unsupported files), paginated/tagged/searched Library queries, Board & Page Background persistence, Placement non-destructive updates & removal isolation, Board Element CRUD + Note promotion, and Library Item deletion cascade + media file cleanup.
2. **App / Canvas UI Seam (Vitest + React Testing Library wired to the real in-process API, plus Playwright smoke tests for real pointer drag/drop):**
   - Renders the real React application against a live in-process/test Hono server with zero mocked internal state.
   - Verifies: Library drawer expand/search/tag filter & drag-to-board, Polaroid frame rendering caption in the bottom white chin + double-click edit, `pt` font sizing on Notes/Sections/Polaroids, drawing + re-selecting + moving + editing Arrows, Section border/label customization, dragging Doodles/Lines onto exact canvas coordinates, and automatic light↔dark Default Ink Adaptation when switching Page Backgrounds.

### Prior Art
- Greenfield repository; these two seams establish the initial testing architecture for all subsequent tickets.

## Out of Scope

- Board PNG / PDF export.
- Multi-device cloud sync, hosted deployment, CRDTs, and multi-user authentication.
- Dedicated color swatch / palette extraction cards.
- Physical junk-journal ephemera stickers (stamps, standalone washi tape stickers, paperclips, pushpins, tickets, wax seals).
- Mobile-specific UI views (backend boundaries are intentionally kept mobile-ready, while the v1 frontend targets desktop browsers).
- Full offline webpage HTML snapshotting (webpages cache title, thumbnail, and clickable URL only).

## Further Notes

- **Archived UI Prototype (Primary Source):** Branch `prototype/junk-journal-ui` (commit `8807888`) contains the interactive 3-variant HTML prototype (`moodboard-prototype.html`) that settled Variant A (full-bleed Digital Junk Journal canvas + floating toolbar + slide-out Library drawer, light warm paper default, visual Arrow & Doodle/Line pickers, Polaroid bottom-chin captions, `pt` typography, and customizable Sections).
- **Related ADRs:**
  - `docs/adr/0001-local-first-folder-and-sqlite.md`
  - `docs/adr/0002-shared-items-and-board-local-elements.md`
  - `docs/adr/0003-mobile-ready-backend-boundaries.md`
