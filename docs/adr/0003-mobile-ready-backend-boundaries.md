# ADR-0003: Mobile-Ready Backend Boundaries in v1

- **Status:** Accepted
- **Date:** 2026-11-28

## Context

Scrapbook v1 targets a single-device desktop browser, but a future version may introduce a separate, purpose-built mobile UI (mobile web, PWA, or native) talking to the same backend over LAN/Tailscale or a self-hosted/cloud server.

## Decision

- Keep all business logic (ingest, media download, link scraping, thumbnail generation, cascades) server-side behind a versioned JSON API (`/api/v1/...`) validated with shared schemas.
- Store relative media keys behind a `MediaStore` interface and generate lightweight thumbnails (`thumbs/<id>.webp`) alongside full-resolution originals (`originals/<id>.<ext>`), served via relative `/api/v1/media/...` URLs rather than absolute OS paths or hardcoded `localhost` origins.
- Use UUIDs and `created_at` / `updated_at` timestamps on all tables, and support cursor/limit pagination and `updatedSince` filtering on Library listings.
- Store all Board coordinates in device-independent board-world units and font sizes in `pt`.
- Include a single pluggable auth middleware slot on `/api/v1/*` (pass-through on localhost in v1) and keep `POST /api/v1/capture` simple enough for both the desktop Bookmarklet and future mobile share sheets/shortcuts.

## Consequences

- Minimal extra implementation effort in v1, while keeping desktop masonry fast via thumbnails.
- A future mobile client can be added without migrating primary keys, rewriting media URLs, or duplicating server logic.
