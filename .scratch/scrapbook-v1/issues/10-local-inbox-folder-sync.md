# 10: Local Inbox Folder Sync

**What to build:** Allow the user to configure any local directory on disk as their **Inbox Folder** (such as a Google Drive desktop sync folder, Dropbox, or Syncthing folder) and trigger one-click **Inbox Sync** from the Library header. Sync scans top-level files in the folder, ingests images, GIFs, short videos, `.txt`/`.md` notes, and `.url`/`.webloc` or URL-only text files into the central Library, moves each successfully imported file into `<Inbox Folder>/imported/` (suffixing filename collisions), leaves unsupported/hidden files untouched, and shows a clear sync summary in the UI.

**Blocked by:** 02: Central Masonry Library & Local File Upload/Drop, 09: URL Paste, Anti-Link-Rot Capture & Browser Bookmarklet

**Status:** ready-for-agent

**References:** Spec `.scratch/scrapbook-v1/spec.md`, GLOSSARY.md, ADR-0001.

- [ ] `GET /api/v1/settings` and `PATCH /api/v1/settings` persist `inboxFolderPath` in SQLite, validating that the configured path exists and is a readable directory before saving (returning a clear error if invalid).
- [ ] `POST /api/v1/inbox/sync` scans top-level files in the configured Inbox Folder, skipping hidden dotfiles and the `imported/` directory itself.
- [ ] Supported images/GIFs (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.avif`) and short videos (`.mp4`, `.webm`, `.mov`) are ingested into `MediaStore` (with thumbnails for images) as `image`/`video` Library Items tagged `inbox`.
- [ ] `.txt` and `.md` files whose trimmed content is a single `http(s)://` URL—plus `.url` and `.webloc` files—are routed through the Link-Scraper into `bookmark` Library Items; all other `.txt`/`.md` files become readable `note` Library Items with filename-derived titles and full text/markdown bodies.
- [ ] Every successfully ingested file is moved into `<Inbox Folder>/imported/` (auto-creating `imported/` and suffixing duplicate filenames so nothing is overwritten); unsupported files remain untouched and are listed in `skipped`.
- [ ] A Settings control in the app lets the user configure/change the Inbox Folder path, and a `Sync` button in the Library header triggers sync, refreshes the Library masonry wall, and displays an imported/skipped summary toast.
- [ ] Covered by HTTP seam tests against a temporary inbox directory (all file types, URL-only `.txt`, `.url`/`.webloc`, collision suffixing in `imported/`, skipping dotfiles/unsupported files, invalid path error) and UI seam tests.
