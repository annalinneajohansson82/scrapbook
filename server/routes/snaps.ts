import { Hono } from "hono";
import { BoardItemKindSchema, CreateBoardSnapSchema } from "../../shared/schemas";
import { SnapReferenceError, type SnapsRepo } from "../db/snapsRepo";

export function createBoardSnapsRouter(snapsRepo: SnapsRepo) {
  const router = new Hono();

  router.get("/:boardId/snaps", (c) => {
    const boardId = c.req.param("boardId");
    const snaps = snapsRepo.listByBoardId(boardId);
    return c.json({ snaps });
  });

  router.post("/:boardId/snaps", async (c) => {
    const boardId = c.req.param("boardId");
    const raw = await c.req.json().catch(() => null);
    const parsed = CreateBoardSnapSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: "Invalid snap payload", details: parsed.error.flatten() },
        400,
      );
    }

    try {
      const created = snapsRepo.createSnap(boardId, parsed.data);
      return c.json(created, 201);
    } catch (err) {
      if (err instanceof SnapReferenceError) {
        return c.json({ error: err.message }, 404);
      }
      throw err;
    }
  });

  router.delete("/:boardId/snaps/item/:kind/:itemId", (c) => {
    const boardId = c.req.param("boardId");
    const rawKind = c.req.param("kind");
    const itemId = c.req.param("itemId");
    const parsedKind = BoardItemKindSchema.safeParse(rawKind);
    if (!parsedKind.success) {
      return c.json({ error: "Invalid item kind" }, 400);
    }

    const deletedCount = snapsRepo.deleteSnapsForItem(boardId, parsedKind.data, itemId);
    return c.json({ deletedCount });
  });

  return router;
}

export function createSnapsRouter(snapsRepo: SnapsRepo) {
  const router = new Hono();

  router.delete("/:id", (c) => {
    const id = c.req.param("id");
    const deleted = snapsRepo.deleteSnap(id);
    if (!deleted) {
      return c.json({ error: "Snap not found" }, 404);
    }
    return c.json({ deleted: true, id });
  });

  return router;
}
