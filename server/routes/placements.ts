import { Hono } from "hono";
import { CreatePlacementSchema, UpdatePlacementSchema } from "../../shared/schemas";
import { PlacementReferenceError, type PlacementsRepo } from "../db/placementsRepo";

export function createBoardPlacementsRouter(placementsRepo: PlacementsRepo) {
  const router = new Hono();

  router.post("/:id/placements", async (c) => {
    const boardId = c.req.param("id");
    const raw = await c.req.json().catch(() => null);
    const parsed = CreatePlacementSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: "Invalid placement payload", details: parsed.error.flatten() },
        400,
      );
    }

    try {
      const created = placementsRepo.createPlacement(boardId, parsed.data);
      return c.json(created, 201);
    } catch (err) {
      if (err instanceof PlacementReferenceError) {
        return c.json({ error: err.message }, 404);
      }
      throw err;
    }
  });

  return router;
}

export function createPlacementsRouter(placementsRepo: PlacementsRepo) {
  const router = new Hono();

  router.patch("/:id", async (c) => {
    const id = c.req.param("id");
    const raw = await c.req.json().catch(() => null);
    const parsed = UpdatePlacementSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: "Invalid placement update payload", details: parsed.error.flatten() },
        400,
      );
    }

    if (Object.keys(parsed.data).length === 0) {
      return c.json({ error: "At least one placement field must be provided" }, 400);
    }

    const updated = placementsRepo.updatePlacement(id, parsed.data);
    if (!updated) {
      return c.json({ error: "Placement not found" }, 404);
    }

    return c.json(updated);
  });

  router.delete("/:id", (c) => {
    const id = c.req.param("id");
    const deleted = placementsRepo.deletePlacement(id);
    if (!deleted) {
      return c.json({ error: "Placement not found" }, 404);
    }

    return c.json({ deleted: true, id });
  });

  return router;
}
