import { Hono } from "hono";
import { CreateBoardSchema, UpdateBoardSchema } from "../../shared/schemas";
import type { BoardsRepo } from "../db/boardsRepo";

export function createBoardsRouter(boardsRepo: BoardsRepo) {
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

    const updated = boardsRepo.updateBoard(id, parsed.data);
    if (!updated) {
      return c.json({ error: "Board not found" }, 404);
    }
    return c.json(updated);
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
