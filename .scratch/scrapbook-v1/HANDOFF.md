# Scrapbook v1 — Pause & Machine-Transfer Handoff

Paused cleanly on **2026-11-28** to move the repo to another machine. Zero work was lost and all temporary worktrees have been removed.

## Integration Branch

- **Branch:** `feat/scrapbook-v1` (merged through Ticket 05 at `9a24034`)
- **Base branch:** `main` (`36d15d4`)
- **Prototype reference branch:** `prototype/junk-journal-ui` (`8807888`)
- **Exploration notes saved in repo:** `.scratch/scrapbook-v1/exploration-notes.md`

## Ticket Status (8/10 Merged, 2/10 WIP-Committed)

| # | Ticket | Status | Branch / Commit |
|---|---|---|---|
| 01 | App Foundation, Local Server & First Board Shell | **Merged** into `feat/scrapbook-v1` | `ticket/01-foundation` (`93c60fb`) |
| 02 | Central Masonry Library & Local File Upload/Drop | **Merged** into `feat/scrapbook-v1` | `ticket/02-library` (`281bf12`) |
| 03 | Freeform Board Canvas & Library Placements | **Merged** into `feat/scrapbook-v1` | `ticket/03-canvas` (`ee911cb`) |
| 04 | Placement Framing, Polaroid Captions & Non-Destructive Crop | **Merged** into `feat/scrapbook-v1` | `ticket/04-frames` (`a6916c7`) |
| 05 | Page Backgrounds & Default Ink Adaptation | **Merged** into `feat/scrapbook-v1` (`9a24034`, re-verify tests on new machine) | `ticket/05-backgrounds` (`d05a275`) |
| 06 | Journal Notes & Expressive `pt` Typography | **Merged** into `feat/scrapbook-v1` | `ticket/06-notes` (`383b65b`) |
| 07 | Customizable Sections | **Merged** into `feat/scrapbook-v1` | `ticket/07-sections` (`22fc67b`) |
| 08 | Hand-Drawn Arrows, Doodles & Lines, and Freehand Sketching | **WIP committed** (13 files / +3,280 lines: full geometry, layers, popovers, CSS, server & UI tests written; needs `feat/scrapbook-v1` merge + test/typecheck verification) | `ticket/08-drawing` (`eecccef`) |
| 09 | URL Paste, Anti-Link-Rot Capture & Browser Bookmarklet | **Merged** into `feat/scrapbook-v1` | `ticket/09-capture` (`4ae1a61`) |
| 10 | Local Inbox Folder Sync | **WIP committed** (6 files / +802 lines: backend `settingsRepo`, `inboxSync`, `routes/settings`, `routes/inbox`, `tests/server/inboxSync.test.ts` written; still needs frontend `SettingsModal`, Library `Sync` button, UI tests & merge) | `ticket/10-inbox` (`f987287`) |

## How to Move Everything to the New Computer

Since there is no git remote configured yet, either:
- **Option A (GitHub):** Create a private repo, add `origin`, and push all branches:
  ```bash
  cd /home/anna/scrapbook
  git remote add origin <your-repo-url>
  git push -u origin --all
  ```
- **Option B (Single-file Git Bundle — works over USB / Drive / AirDrop):**
  ```bash
  cd /home/anna/scrapbook
  git bundle create ~/scrapbook-handoff.bundle --all
  ```
  On the new computer:
  ```bash
  git clone scrapbook-handoff.bundle scrapbook
  cd scrapbook
  git checkout feat/scrapbook-v1
  npm install
  ```

## How to Resume on the New Computer

1. Run `npm install && npm test && npm run typecheck` on `feat/scrapbook-v1` to confirm Tickets 01–07 + 09 are green (note: requires **Node 22.5+ / Node 26** for built-in `node:sqlite`).
2. Finish & merge **`ticket/08-drawing`** (`eecccef`) into `feat/scrapbook-v1`.
3. Finish frontend + UI tests & merge **`ticket/10-inbox`** (`f987287`) into `feat/scrapbook-v1`.
4. Run `/code-review` on `feat/scrapbook-v1` against `main` and fix any findings.
5. Mark all 10 issue files in `.scratch/scrapbook-v1/issues/` as `Status: resolved` and delete temporary `ticket/*` branches once merged.
