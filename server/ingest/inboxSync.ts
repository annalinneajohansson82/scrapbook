import fs from "node:fs/promises";
import path from "node:path";
import { InboxSyncResultSchema, type InboxSyncResult, type LibraryItem } from "../../shared/schemas";
import type { Fetcher } from "../app";
import type { LibraryRepo } from "../db/libraryRepo";
import { ingestLocalFile } from "../media/fileIngest";
import type { MediaStore } from "../media/mediaStore";
import { validateReadableDirectory } from "../routes/settings";
import { decodeHtmlEntities, ingestUrl, isHttpUrl } from "./linkScraper";

const INBOX_TAG = "inbox";
const IMPORTED_DIR_NAME = "imported";

const INBOX_MEDIA_EXTS = new Set([
  // Images & GIFs
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "avif",
  // Short videos
  "mp4",
  "webm",
  "mov",
]);

const INBOX_TEXT_EXTS = new Set(["txt", "md"]);
const INBOX_SHORTCUT_EXTS = new Set(["url", "webloc"]);

export interface SyncInboxDeps {
  libraryRepo: LibraryRepo;
  mediaStore: MediaStore;
  fetcher: Fetcher;
}

function parseWindowsUrlFile(text: string): string | null {
  const cleaned = text.replace(/^\uFEFF/, "");
  for (const rawLine of cleaned.split(/\r?\n/)) {
    const match = /^\s*URL\s*=\s*(.+?)\s*$/i.exec(rawLine);
    if (!match) continue;
    let candidate = match[1].trim();
    if (
      (candidate.startsWith('"') && candidate.endsWith('"')) ||
      (candidate.startsWith("'") && candidate.endsWith("'"))
    ) {
      candidate = candidate.slice(1, -1).trim();
    }
    if (isHttpUrl(candidate)) {
      return candidate;
    }
  }
  return null;
}

function parseWeblocFile(text: string): string | null {
  const cleaned = text.replace(/^\uFEFF/, "");
  const match = /<key>\s*URL\s*<\/key>\s*<string>([\s\S]*?)<\/string>/i.exec(cleaned);
  if (!match) return null;
  const candidate = decodeHtmlEntities(match[1]).trim();
  return isHttpUrl(candidate) ? candidate : null;
}

function extractSingleHttpUrl(text: string): string | null {
  const trimmed = text.replace(/^\uFEFF/, "").trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  return isHttpUrl(trimmed) ? trimmed : null;
}

async function moveFileToImported(
  srcPath: string,
  importedDir: string,
  filename: string,
): Promise<string> {
  await fs.mkdir(importedDir, { recursive: true });

  const ext = path.extname(filename);
  const stem = ext ? filename.slice(0, -ext.length) : filename;

  let suffix = 1;
  while (true) {
    const candidateName = suffix === 1 ? filename : `${stem}-${suffix}${ext}`;
    const destPath = path.join(importedDir, candidateName);

    try {
      await fs.link(srcPath, destPath);
      await fs.unlink(srcPath);
      return destPath;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | undefined)?.code;
      if (code === "EEXIST") {
        suffix += 1;
        continue;
      }
      if (code === "EXDEV" || code === "EPERM" || code === "ENOTSUP" || code === "EOPNOTSUPP") {
        let exists = false;
        try {
          await fs.access(destPath);
          exists = true;
        } catch {
          exists = false;
        }
        if (exists) {
          suffix += 1;
          continue;
        }
        await fs.copyFile(srcPath, destPath);
        await fs.unlink(srcPath);
        return destPath;
      }
      throw err;
    }
  }
}

export async function syncInboxFolder(
  deps: SyncInboxDeps,
  inboxFolderPath: string,
): Promise<InboxSyncResult> {
  const validatedDir = await validateReadableDirectory(inboxFolderPath);
  const importedDir = path.join(validatedDir, IMPORTED_DIR_NAME);

  const dirEntries = await fs.readdir(validatedDir, { withFileTypes: true });
  dirEntries.sort((a, b) => a.name.localeCompare(b.name));

  const imported: LibraryItem[] = [];
  const skipped: { filename: string; reason: string }[] = [];
  const errors: { filename: string; error: string }[] = [];

  for (const entry of dirEntries) {
    // Skip hidden dotfiles and all subdirectories (including imported/)
    if (entry.name.startsWith(".")) continue;
    if (entry.isDirectory()) continue;

    const fullPath = path.join(validatedDir, entry.name);
    if (entry.isSymbolicLink()) {
      try {
        const targetStat = await fs.stat(fullPath);
        if (!targetStat.isFile()) continue;
      } catch {
        continue;
      }
    } else if (!entry.isFile()) {
      continue;
    }

    const ext = path.extname(entry.name).replace(/^\.+/, "").toLowerCase();

    if (INBOX_MEDIA_EXTS.has(ext)) {
      try {
        const buf = await fs.readFile(fullPath);
        const item = await ingestLocalFile(
          { mediaStore: deps.mediaStore, libraryRepo: deps.libraryRepo },
          {
            filename: entry.name,
            bytes: new Uint8Array(buf),
            tags: [INBOX_TAG],
          },
        );
        await moveFileToImported(fullPath, importedDir, entry.name);
        imported.push(item);
      } catch (err) {
        errors.push({
          filename: entry.name,
          error: err instanceof Error ? err.message : "Failed to import media file",
        });
      }
      continue;
    }

    if (INBOX_SHORTCUT_EXTS.has(ext)) {
      try {
        const text = await fs.readFile(fullPath, "utf8");
        const parsedUrl = ext === "url" ? parseWindowsUrlFile(text) : parseWeblocFile(text);
        if (!parsedUrl) {
          errors.push({
            filename: entry.name,
            error: `No valid http(s) URL found in .${ext} file`,
          });
          continue;
        }
        const item = await ingestUrl(
          {
            fetcher: deps.fetcher,
            mediaStore: deps.mediaStore,
            libraryRepo: deps.libraryRepo,
          },
          { url: parsedUrl, tags: [INBOX_TAG] },
        );
        await moveFileToImported(fullPath, importedDir, entry.name);
        imported.push(item);
      } catch (err) {
        errors.push({
          filename: entry.name,
          error: err instanceof Error ? err.message : `Failed to import .${ext} file`,
        });
      }
      continue;
    }

    if (INBOX_TEXT_EXTS.has(ext)) {
      try {
        const buf = await fs.readFile(fullPath);
        const text = new TextDecoder("utf-8").decode(buf);
        const singleUrl = extractSingleHttpUrl(text);

        const item = singleUrl
          ? await ingestUrl(
              {
                fetcher: deps.fetcher,
                mediaStore: deps.mediaStore,
                libraryRepo: deps.libraryRepo,
              },
              { url: singleUrl, tags: [INBOX_TAG] },
            )
          : await ingestLocalFile(
              { mediaStore: deps.mediaStore, libraryRepo: deps.libraryRepo },
              {
                filename: entry.name,
                bytes: new Uint8Array(buf),
                tags: [INBOX_TAG],
              },
            );

        await moveFileToImported(fullPath, importedDir, entry.name);
        imported.push(item);
      } catch (err) {
        errors.push({
          filename: entry.name,
          error: err instanceof Error ? err.message : "Failed to import text file",
        });
      }
      continue;
    }

    skipped.push({
      filename: entry.name,
      reason: ext ? `Unsupported file type (.${ext})` : "Unsupported file type (no extension)",
    });
  }

  return InboxSyncResultSchema.parse({ imported, skipped, errors });
}
