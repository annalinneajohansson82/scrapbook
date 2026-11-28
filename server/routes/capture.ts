import type { DatabaseSync } from "node:sqlite";
import { Hono, type Context } from "hono";
import {
  CapturePayloadSchema,
  type LibraryItem,
  type PlacementWithItem,
} from "../../shared/schemas";
import type { Fetcher } from "../app";
import type { CreateLibraryItemInput, LibraryRepo } from "../db/libraryRepo";
import { PlacementReferenceError, type PlacementsRepo } from "../db/placementsRepo";
import { InvalidCaptureUrlError, isHttpUrl, scrapeUrl } from "../ingest/linkScraper";
import type { MediaStore } from "../media/mediaStore";

export interface CaptureRouterDeps {
  db: DatabaseSync;
  libraryRepo: LibraryRepo;
  placementsRepo: PlacementsRepo;
  mediaStore: MediaStore;
  fetcher: Fetcher;
}

function applyCaptureCorsHeaders(c: Context) {
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Access-Control-Allow-Methods", "POST, OPTIONS");
  c.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
  c.header("Access-Control-Max-Age", "86400");
  if (c.req.header("Access-Control-Request-Private-Network") === "true") {
    c.header("Access-Control-Allow-Private-Network", "true");
  }
}

function deriveTitleFromText(text: string): string {
  const firstLine = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) return "Quick Note";
  return firstLine.length > 60 ? `${firstLine.slice(0, 57)}…` : firstLine;
}

function boardExists(db: DatabaseSync, boardId: string): boolean {
  const row = db.prepare(`SELECT id FROM boards WHERE id = ?`).get(boardId) as
    | { id: string }
    | undefined;
  return Boolean(row);
}

export function createCaptureRouter(deps: CaptureRouterDeps) {
  const { db, libraryRepo, placementsRepo, mediaStore, fetcher } = deps;
  const router = new Hono();

  router.use("*", async (c, next) => {
    applyCaptureCorsHeaders(c);
    if (c.req.method === "OPTIONS") {
      return c.body(null, 204);
    }
    await next();
  });

  router.options("/", (c) => {
    applyCaptureCorsHeaders(c);
    return c.body(null, 204);
  });

  router.post("/", async (c) => {
    const raw = await c.req.json().catch(() => null);
    const parsed = CapturePayloadSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: "Invalid capture payload", details: parsed.error.flatten() },
        400,
      );
    }

    const { url, text, title, tags, boardId, x, y } = parsed.data;
    const trimmedUrl = url?.trim();
    const hasText = typeof text === "string" && text.trim().length > 0;

    if (!trimmedUrl && !hasText) {
      return c.json({ error: "Provide either a url or non-empty text to capture" }, 400);
    }

    if (trimmedUrl && !isHttpUrl(trimmedUrl)) {
      return c.json({ error: "Only http:// and https:// URLs are supported" }, 400);
    }

    if (boardId && !boardExists(db, boardId)) {
      return c.json({ error: "Board not found" }, 404);
    }

    let itemInput: CreateLibraryItemInput;
    try {
      if (trimmedUrl) {
        const scraped = await scrapeUrl({ fetcher, mediaStore }, { url: trimmedUrl, title });
        itemInput = {
          ...scraped,
          tags: tags ?? [],
        };
      } else {
        const noteContent = text as string;
        itemInput = {
          type: "note",
          title: title?.trim() || deriveTitleFromText(noteContent),
          content: noteContent,
          mimeType: "text/plain",
          tags: tags ?? [],
        };
      }
    } catch (err) {
      if (err instanceof InvalidCaptureUrlError) {
        return c.json({ error: err.message }, 400);
      }
      throw err;
    }

    let createdItem: LibraryItem;
    let createdPlacement: PlacementWithItem | null = null;

    db.exec("BEGIN");
    try {
      createdItem = libraryRepo.createItem(itemInput);
      if (boardId) {
        createdPlacement = placementsRepo.createPlacement(boardId, {
          libraryItemId: createdItem.id,
          x: x ?? 120,
          y: y ?? 120,
          rotation: 0,
          frame: "none",
          boardNote: "",
          captionFont: "hand",
          captionSizePt: 15,
        });
        const refreshed = libraryRepo.getItemById(createdItem.id);
        if (refreshed) {
          createdItem = refreshed;
        }
      }
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      if (itemInput.originalKey) {
        await mediaStore.delete(itemInput.originalKey).catch(() => {});
      }
      if (itemInput.thumbKey) {
        await mediaStore.delete(itemInput.thumbKey).catch(() => {});
      }
      if (err instanceof PlacementReferenceError) {
        return c.json({ error: err.message }, 404);
      }
      throw err;
    }

    return c.json(
      {
        item: createdItem,
        ...(createdPlacement ? { placement: createdPlacement } : {}),
      },
      201,
    );
  });

  return router;
}
