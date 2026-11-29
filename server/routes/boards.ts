import crypto from "node:crypto";
import { Hono } from "hono";
import { CreateBoardSchema, UpdateBoardSchema } from "../../shared/schemas";
import type { BoardsRepo } from "../db/boardsRepo";
import { classifyLocalFile } from "../media/fileIngest";
import type { MediaStore } from "../media/mediaStore";

function isFileLike(value: unknown): value is File {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as File).arrayBuffer === "function" &&
    typeof (value as File).name === "string"
  );
}

export function createBoardsRouter(boardsRepo: BoardsRepo, mediaStore?: MediaStore) {
  const router = new Hono();

  router.get("/", (c) => {
    const boards = boardsRepo.listBoards();
    return c.json({ boards });
  });

  router.post("/", async (c) => {
    const raw = await c.req.json().catch(() => null);
    const parsed = CreateBoardSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: "Invalid board payload", details: parsed.error.flatten() },
        400,
      );
    }

    const created = boardsRepo.createBoard(parsed.data);
    return c.json(created, 201);
  });

  router.get("/:id", (c) => {
    const id = c.req.param("id");
    const detail = boardsRepo.getBoardDetail(id);
    if (!detail) {
      return c.json({ error: "Board not found" }, 404);
    }
    return c.json(detail);
  });

  router.patch("/:id", async (c) => {
    const id = c.req.param("id");
    const raw = await c.req.json().catch(() => null);
    const parsed = UpdateBoardSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: "Invalid board update payload", details: parsed.error.flatten() },
        400,
      );
    }

    const updated = boardsRepo.updateBoardWithElements(id, parsed.data);
    if (!updated) {
      return c.json({ error: "Board not found" }, 404);
    }
    return c.json({
      ...updated.board,
      elements: updated.elements,
      inkAdapted: updated.inkAdapted,
    });
  });

  router.post("/:id/background-image", async (c) => {
    if (!mediaStore) {
      return c.json({ error: "Media store unavailable" }, 500);
    }

    const id = c.req.param("id");
    const existing = boardsRepo.getBoardById(id);
    if (!existing) {
      return c.json({ error: "Board not found" }, 404);
    }

    let formData: FormData;
    try {
      formData = await c.req.formData();
    } catch {
      return c.json({ error: "Expected multipart/form-data payload" }, 400);
    }

    const fileEntry = formData.get("file");
    if (!isFileLike(fileEntry)) {
      return c.json({ error: "No image file provided" }, 400);
    }

    const classified = classifyLocalFile(fileEntry.name, fileEntry.type);
    if (!classified || classified.type !== "image") {
      return c.json(
        { error: `Unsupported background image type: ${fileEntry.name || fileEntry.type || "unknown"}` },
        400,
      );
    }

    const bytes = new Uint8Array(await fileEntry.arrayBuffer());
    const assetId = crypto.randomUUID();
    const imageAssetKey = await mediaStore.putOriginal(assetId, classified.ext, bytes);

    const updated = boardsRepo.updateBoardWithElements(id, {
      pageBackground: {
        mode: "image",
        imageAssetKey,
      },
    });
    if (!updated) {
      return c.json({ error: "Board not found" }, 404);
    }

    return c.json({
      board: updated.board,
      elements: updated.elements,
      inkAdapted: updated.inkAdapted,
      imageAssetKey,
    });
  });

  router.delete("/:id", (c) => {
    const id = c.req.param("id");
    const deleted = boardsRepo.deleteBoard(id);
    if (!deleted) {
      return c.json({ error: "Board not found" }, 404);
    }
    return c.json({ deleted: true, id });
  });

  return router;
}
