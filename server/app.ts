import type { DatabaseSync } from "node:sqlite";
import { Hono } from "hono";
import { openDatabase } from "./db/connection";
import { createBoardsRepo } from "./db/boardsRepo";
import { createElementsRepo } from "./db/elementsRepo";
import { createLibraryRepo } from "./db/libraryRepo";
import { createPlacementsRepo } from "./db/placementsRepo";
import { createSettingsRepo } from "./db/settingsRepo";
import { createSnapsRepo } from "./db/snapsRepo";
import { LocalDiskMediaStore } from "./media/localMediaStore";
import type { MediaStore } from "./media/mediaStore";
import { defaultAuthMiddleware, type AuthMiddleware } from "./middleware/auth";
import { createBoardsRouter } from "./routes/boards";
import { createBookmarkletRouter } from "./routes/bookmarklet";
import { createCaptureRouter } from "./routes/capture";
import { createBoardElementsRouter, createElementsRouter } from "./routes/elements";
import { createInboxRouter } from "./routes/inbox";
import { createLibraryRouter } from "./routes/library";
import { createMediaRouter } from "./routes/media";
import {
  createBoardPlacementsRouter,
  createPlacementsRouter,
} from "./routes/placements";
import { createSettingsRouter } from "./routes/settings";
import { createBoardSnapsRouter, createSnapsRouter } from "./routes/snaps";

export type Fetcher = typeof fetch;

export interface CreateAppOptions {
  dbPath: string;
  mediaDir: string;
  fetcher?: Fetcher;
  authMiddleware?: AuthMiddleware;
  mediaStore?: MediaStore;
}

export interface AppInstance {
  app: Hono;
  db: DatabaseSync;
  mediaStore: MediaStore;
  fetcher: Fetcher;
  close: () => void;
}

export function createApp(options: CreateAppOptions): AppInstance {
  const db = openDatabase(options.dbPath);
  const mediaStore = options.mediaStore ?? new LocalDiskMediaStore(options.mediaDir);
  const fetcher = options.fetcher ?? globalThis.fetch.bind(globalThis);
  const authMiddleware = options.authMiddleware ?? defaultAuthMiddleware;

  const placementsRepo = createPlacementsRepo(db);
  const elementsRepo = createElementsRepo(db);
  const snapsRepo = createSnapsRepo(db);
  const boardsRepo = createBoardsRepo(db, placementsRepo, elementsRepo, snapsRepo);
  const libraryRepo = createLibraryRepo(db);
  const settingsRepo = createSettingsRepo(db);

  const app = new Hono();

  app.get("/health", (c) => c.json({ ok: true }));

  app.use("/api/v1/*", authMiddleware);

  app.route("/api/v1/boards", createBoardPlacementsRouter(placementsRepo));
  app.route("/api/v1/boards", createBoardElementsRouter(elementsRepo));
  app.route("/api/v1/boards", createBoardSnapsRouter(snapsRepo));
  app.route("/api/v1/boards", createBoardsRouter(boardsRepo, mediaStore));
  app.route("/api/v1/placements", createPlacementsRouter(placementsRepo));
  app.route("/api/v1/elements", createElementsRouter(elementsRepo, libraryRepo));
  app.route("/api/v1/snaps", createSnapsRouter(snapsRepo));
  app.route(
    "/api/v1/library",
    createLibraryRouter({
      libraryRepo,
      mediaStore,
      boardExists: (boardId) => Boolean(boardsRepo.getBoardById(boardId)),
      onUploadedPlacement: ({ boardId, libraryItem, x, y }) => {
        return placementsRepo.createPlacement(boardId, {
          libraryItemId: libraryItem.id,
          x: x ?? 120,
          y: y ?? 120,
          rotation: 0,
          frame: "none",
          boardNote: "",
          captionFont: "hand",
          captionSizePt: 15,
        });
      },
    }),
  );
  app.route("/api/v1/media", createMediaRouter(mediaStore));
  app.route(
    "/api/v1/capture",
    createCaptureRouter({
      db,
      libraryRepo,
      placementsRepo,
      mediaStore,
      fetcher,
    }),
  );
  app.route("/api/v1/bookmarklet", createBookmarkletRouter());
  app.route("/api/v1/settings", createSettingsRouter(settingsRepo));
  app.route(
    "/api/v1/inbox",
    createInboxRouter({
      settingsRepo,
      libraryRepo,
      mediaStore,
      fetcher,
    }),
  );

  return {
    app,
    db,
    mediaStore,
    fetcher,
    close() {
      db.close();
    },
  };
}
