import { Hono } from "hono";
import { z } from "zod";
import { CreateBoardElementSchema, UpdateBoardElementSchema } from "../../shared/schemas";
import {
  ElementReferenceError,
  ElementValidationError,
  type ElementsRepo,
} from "../db/elementsRepo";
import type { LibraryRepo } from "../db/libraryRepo";

const PromoteNoteOptionsSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    tags: z.array(z.string().trim().min(1).max(60)).optional(),
  })
  .optional();

function deriveTitleFromNoteText(text: string): string {
  const firstLine = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) return "Untitled Note";
  return firstLine.length > 80 ? `${firstLine.slice(0, 77)}...` : firstLine;
}

export function createBoardElementsRouter(elementsRepo: ElementsRepo) {
  const router = new Hono();

  router.post("/:id/elements", async (c) => {
    const boardId = c.req.param("id");
    const raw = await c.req.json().catch(() => null);
    const parsed = CreateBoardElementSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: "Invalid board element payload", details: parsed.error.flatten() },
        400,
      );
    }

    try {
      const created = elementsRepo.createElement(boardId, parsed.data);
      return c.json(created, 201);
    } catch (err) {
      if (err instanceof ElementReferenceError) {
        return c.json({ error: err.message }, 404);
      }
      throw err;
    }
  });

  return router;
}

export function createElementsRouter(elementsRepo: ElementsRepo, libraryRepo?: LibraryRepo) {
  const router = new Hono();

  router.patch("/:id", async (c) => {
    const id = c.req.param("id");
    const raw = await c.req.json().catch(() => null);
    const parsed = UpdateBoardElementSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: "Invalid element update payload", details: parsed.error.flatten() },
        400,
      );
    }

    if (parsed.data.z === undefined && parsed.data.payload === undefined) {
      return c.json({ error: "At least one element field (z or payload) must be provided" }, 400);
    }

    try {
      const updated = elementsRepo.updateElement(id, parsed.data);
      if (!updated) {
        return c.json({ error: "Element not found" }, 404);
      }
      return c.json(updated);
    } catch (err) {
      if (err instanceof ElementValidationError) {
        return c.json({ error: err.message, details: err.details }, 400);
      }
      throw err;
    }
  });

  router.delete("/:id", (c) => {
    const id = c.req.param("id");
    const deleted = elementsRepo.deleteElement(id);
    if (!deleted) {
      return c.json({ error: "Element not found" }, 404);
    }

    return c.json({ deleted: true, id });
  });

  router.post("/:id/promote", async (c) => {
    if (!libraryRepo) {
      return c.json({ error: "Library repository unavailable" }, 500);
    }

    const id = c.req.param("id");
    const element = elementsRepo.getById(id);
    if (!element) {
      return c.json({ error: "Element not found" }, 404);
    }

    if (element.kind !== "note") {
      return c.json({ error: "Only note elements can be promoted to the Library" }, 400);
    }

    const rawText = await c.req.text();
    let options: z.infer<typeof PromoteNoteOptionsSchema> = undefined;
    if (rawText.trim().length > 0) {
      let rawJson: unknown;
      try {
        rawJson = JSON.parse(rawText);
      } catch {
        return c.json({ error: "Invalid JSON body" }, 400);
      }
      const parsed = PromoteNoteOptionsSchema.safeParse(rawJson);
      if (!parsed.success) {
        return c.json(
          { error: "Invalid promote options", details: parsed.error.flatten() },
          400,
        );
      }
      options = parsed.data;
    }

    const title = options?.title ?? deriveTitleFromNoteText(element.payload.text);
    const item = libraryRepo.createItem({
      type: "note",
      title,
      content: element.payload.text,
      tags: options?.tags,
    });

    return c.json({ item, element }, 201);
  });

  return router;
}
