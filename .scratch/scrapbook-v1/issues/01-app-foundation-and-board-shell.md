# 01: App Foundation, Local Server & First Board Shell

**What to build:** Stand up the working Scrapbook application end-to-end: a React + TypeScript (Vite) frontend paired with a lightweight Node + Hono local server (`/api/v1` with a pluggable auth middleware slot), SQLite persistence (`data/scrapbook.db` in WAL mode with UUIDs and `created_at`/`updated_at` timestamps), a `MediaStore` storage interface backed by `data/media/` (`originals/` and `thumbs/`), a single root dev command, and both testing seams (HTTP server seam and React UI seam). From the browser, the user lands on a live light-paper default Board with the Variant A floating top bar and can create, rename, switch between, and delete Boards with changes persisting across reloads.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**References:** Spec `.scratch/scrapbook-v1/spec.md`, ADR-0001, ADR-0003, prototype branch `prototype/junk-journal-ui`.

- [ ] A single root dev command starts the local Hono server and Vite frontend (proxying `/api/v1` to Hono) with no manual setup steps.
- [ ] `GET /api/v1/boards`, `POST /api/v1/boards`, `GET /api/v1/boards/:id`, `PATCH /api/v1/boards/:id`, and `DELETE /api/v1/boards/:id` persist Boards in SQLite with UUIDs, timestamps, and default light warm-paper Page Background (`#f6f1e7`, `dot` pattern).
- [ ] All `/api/v1/*` routes pass through a single pluggable auth middleware hook (pass-through by default on localhost) and validate payloads with shared schemas.
- [ ] `MediaStore` interface (`putOriginal`, `putThumb`, `get`, `delete`) stores files strictly by relative asset key and serves them at `/api/v1/media/:bucket/:filename` without storing absolute OS paths or `localhost` origins in SQLite.
- [ ] Opening the app renders a default Board on light paper with a floating top bar allowing the user to create, switch, rename, and delete Boards (preventing an orphaned state when deleting the active Board).
- [ ] Both the Local Server HTTP testing seam (`createApp({ dbPath, mediaDir, fetcher })`) and the React UI testing seam run green in Vitest against real SQLite and temp storage.
