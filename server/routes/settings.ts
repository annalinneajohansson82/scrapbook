import fs from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import path from "node:path";
import { Hono } from "hono";
import { UpdateSettingsSchema } from "../../shared/schemas";
import type { SettingsRepo } from "../db/settingsRepo";

export class InvalidInboxFolderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidInboxFolderError";
  }
}

export async function validateReadableDirectory(rawPath: string): Promise<string> {
  const resolved = path.resolve(rawPath);

  let stat;
  try {
    stat = await fs.stat(resolved);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | undefined)?.code;
    if (code === "ENOENT") {
      throw new InvalidInboxFolderError(`Inbox folder path does not exist: ${resolved}`);
    }
    if (code === "EACCES" || code === "EPERM") {
      throw new InvalidInboxFolderError(`Inbox folder path is not readable: ${resolved}`);
    }
    throw new InvalidInboxFolderError(`Inbox folder path is inaccessible: ${resolved}`);
  }

  if (!stat.isDirectory()) {
    throw new InvalidInboxFolderError(`Inbox folder path is not a directory: ${resolved}`);
  }

  try {
    await fs.access(resolved, fsConstants.R_OK);
  } catch {
    throw new InvalidInboxFolderError(`Inbox folder path is not readable: ${resolved}`);
  }

  return resolved;
}

export function createSettingsRouter(settingsRepo: SettingsRepo): Hono {
  const router = new Hono();

  router.get("/", (c) => {
    return c.json(settingsRepo.getSettings());
  });

  router.patch("/", async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON body" }, 400);
    }

    const parsed = UpdateSettingsSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        { error: "Invalid settings payload", details: parsed.error.flatten() },
        400,
      );
    }

    const candidate = parsed.data.inboxFolderPath;
    if (candidate === null || candidate.length === 0) {
      const updated = settingsRepo.setInboxFolderPath(null);
      return c.json(updated);
    }

    try {
      const validatedPath = await validateReadableDirectory(candidate);
      const updated = settingsRepo.setInboxFolderPath(validatedPath);
      return c.json(updated);
    } catch (err) {
      if (err instanceof InvalidInboxFolderError) {
        return c.json({ error: err.message }, 400);
      }
      throw err;
    }
  });

  return router;
}
