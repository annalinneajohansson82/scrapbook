import { Hono } from "hono";
import type { Fetcher } from "../app";
import type { LibraryRepo } from "../db/libraryRepo";
import type { SettingsRepo } from "../db/settingsRepo";
import { syncInboxFolder } from "../ingest/inboxSync";
import type { MediaStore } from "../media/mediaStore";
import { InvalidInboxFolderError } from "./settings";

export interface InboxRouterDeps {
  settingsRepo: SettingsRepo;
  libraryRepo: LibraryRepo;
  mediaStore: MediaStore;
  fetcher: Fetcher;
}

export function createInboxRouter(deps: InboxRouterDeps): Hono {
  const router = new Hono();

  router.post("/sync", async (c) => {
    const { inboxFolderPath } = deps.settingsRepo.getSettings();
    if (!inboxFolderPath) {
      return c.json(
        { error: "No Inbox Folder configured. Set an Inbox Folder path in Settings first." },
        400,
      );
    }

    try {
      const result = await syncInboxFolder(
        {
          libraryRepo: deps.libraryRepo,
          mediaStore: deps.mediaStore,
          fetcher: deps.fetcher,
        },
        inboxFolderPath,
      );
      return c.json(result);
    } catch (err) {
      if (err instanceof InvalidInboxFolderError) {
        return c.json({ error: err.message }, 400);
      }
      throw err;
    }
  });

  return router;
}
