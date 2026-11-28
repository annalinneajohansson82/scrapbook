import { Hono } from "hono";
import {
  LibraryQuerySchema,
  UpdateLibraryItemSchema,
  type LibraryItem,
} from "../../shared/schemas";
import { InvalidCursorError, type LibraryRepo } from "../db/libraryRepo";
import {
  classifyLocalFile,
  ingestLocalFile,
  UnsupportedFileTypeError,
} from "../media/fileIngest";
import type { MediaStore } from "../media/mediaStore";

export interface LibraryRouterDeps {
  libraryRepo: LibraryRepo;
  mediaStore: MediaStore;
  boardExists?: (boardId: string) => boolean;
  onUploadedPlacement?: (input: {
    boardId: string;
    libraryItem: LibraryItem;
    x?: number;
    y?: number;
  }) => unknown;
}

function parseFormTags(entries: FormDataEntryValue[]): string[] {
  const tags: string[] = [];
  for (const entry of entries) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item === "string" && item.trim()) {
              tags.push(item.trim());
            }
          }
          continue;
        }
      } catch {
        // Fall through to comma-separated parsing
      }
    }
    for (const part of trimmed.split(",")) {
      const cleaned = part.trim();
      if (cleaned) tags.push(cleaned);
    }
  }
  return tags;
}

function isFileLike(value: unknown): value is File {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as File).arrayBuffer === "function" &&
    typeof (value as File).name === "string"
  );
}

export function createLibraryRouter(deps: LibraryRouterDeps) {
  const { libraryRepo, mediaStore, boardExists, onUploadedPlacement } = deps;
  const router = new Hono();

  router.get("/", (c) => {
    const rawQuery = {
      q: c.req.query("q"),
      tag: c.req.query("tag"),
      cursor: c.req.query("cursor"),
      limit: c.req.query("limit"),
      updatedSince: c.req.query("updatedSince"),
    };

    const parsed = LibraryQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      return c.json(
        { error: "Invalid library query parameters", details: parsed.error.flatten() },
        400,
      );
    }

    try {
      const result = libraryRepo.listItems(parsed.data);
      return c.json(result);
    } catch (err) {
      if (err instanceof InvalidCursorError) {
        return c.json({ error: err.message }, 400);
      }
      throw err;
    }
  });

  router.post("/upload", async (c) => {
    let formData: FormData;
    try {
      formData = await c.req.formData();
    } catch {
      return c.json({ error: "Expected multipart/form-data payload" }, 400);
    }

    const fileEntries = [
      ...formData.getAll("file"),
      ...formData.getAll("files"),
    ].filter(isFileLike);

    if (fileEntries.length === 0) {
      return c.json({ error: "No files provided for upload" }, 400);
    }

    for (const file of fileEntries) {
      if (!classifyLocalFile(file.name, file.type)) {
        return c.json(
          { error: `Unsupported file type: ${file.name || file.type || "unknown"}` },
          400,
        );
      }
    }

    const rawTitle = formData.get("title");
    const explicitTitle = typeof rawTitle === "string" ? rawTitle.trim() : "";
    const tags = parseFormTags(formData.getAll("tags"));
    const rawBoardId = formData.get("boardId");
    const boardId = typeof rawBoardId === "string" && rawBoardId.trim() ? rawBoardId.trim() : undefined;
    const rawX = formData.get("x");
    const rawY = formData.get("y");
    const x = typeof rawX === "string" && rawX.trim() !== "" ? Number(rawX) : undefined;
    const y = typeof rawY === "string" && rawY.trim() !== "" ? Number(rawY) : undefined;

    if (boardId && boardExists && !boardExists(boardId)) {
      return c.json({ error: "Board not found" }, 404);
    }

    const createdItems: LibraryItem[] = [];
    const createdPlacements: unknown[] = [];

    for (let i = 0; i < fileEntries.length; i++) {
      const file = fileEntries[i];
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);

      try {
        const item = await ingestLocalFile(
          { mediaStore, libraryRepo },
          {
            filename: file.name,
            mimeType: file.type,
            bytes,
            title: fileEntries.length === 1 && explicitTitle ? explicitTitle : undefined,
            tags,
          },
        );
        createdItems.push(item);

        if (boardId && onUploadedPlacement) {
          const placement = onUploadedPlacement({
            boardId,
            libraryItem: item,
            x: Number.isFinite(x) ? (x as number) + i * 24 : undefined,
            y: Number.isFinite(y) ? (y as number) + i * 24 : undefined,
          });
          if (placement) {
            createdPlacements.push(placement);
            const refreshed = libraryRepo.getItemById(item.id);
            if (refreshed) {
              createdItems[createdItems.length - 1] = refreshed;
            }
          }
        }
      } catch (err) {
        if (err instanceof UnsupportedFileTypeError) {
          return c.json({ error: err.message }, 400);
        }
        throw err;
      }
    }

    return c.json(
      {
        item: createdItems[0],
        items: createdItems,
        ...(createdPlacements.length > 0 ? { placements: createdPlacements } : {}),
      },
      201,
    );
  });

  router.patch("/:id", async (c) => {
    const id = c.req.param("id");
    const raw = await c.req.json().catch(() => null);
    const parsed = UpdateLibraryItemSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: "Invalid library item update payload", details: parsed.error.flatten() },
        400,
      );
    }

    const updated = libraryRepo.updateItem(id, parsed.data);
    if (!updated) {
      return c.json({ error: "Library item not found" }, 404);
    }

    return c.json(updated);
  });

  router.delete("/:id", async (c) => {
    const id = c.req.param("id");
    const result = libraryRepo.deleteItem(id);
    if (!result.deleted) {
      return c.json({ error: "Library item not found" }, 404);
    }

    if (result.originalKey) {
      await mediaStore.delete(result.originalKey);
    }
    if (result.thumbKey) {
      await mediaStore.delete(result.thumbKey);
    }

    return c.json({ deleted: true, id });
  });

  return router;
}
