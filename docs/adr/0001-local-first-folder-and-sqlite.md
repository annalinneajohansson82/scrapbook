# ADR-0001: Local-First Media Folder + SQLite via Lightweight Node/Hono Server

- **Status:** Accepted
- **Date:** 2026-11-28

## Context

Scrapbook is a single-user, single-device personal digital junk journal & moodboard webapp. Media files must survive link rot and be easy to back up or sync externally (e.g. Syncthing/Dropbox) without vendor lock-in.

## Decision

- Run a lightweight local Node + Hono HTTP server alongside the React + TypeScript + Vite frontend.
- Store all uploaded, pasted, and URL-fetched images, GIFs, video clips, and cached webpage thumbnails as real files in a plain local `data/media/` folder on disk.
- Store structured metadata (Library Items, tags, Boards, Placements, Board Elements, Page Backgrounds) in a local SQLite database (`data/scrapbook.db`).
- When saving an image or GIF URL, download it locally into `data/media/` so links never rot. When saving a webpage URL, fetch and cache its title and thumbnail locally while preserving the original clickable URL.

## Consequences

- Zero cloud accounts, subscriptions, or external infrastructure required.
- Users can back up or browse their raw media files directly from the filesystem.
- A single local bookmarklet can POST directly to the local server (`http://127.0.0.1:<port>/api/capture`) with appropriate CORS headers.
