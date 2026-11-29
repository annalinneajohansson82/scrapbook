import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { MiddlewareHandler } from "hono";
import { createApp, type AppInstance, type Fetcher } from "../../server/app";

export interface TestAppHandle {
  app: AppInstance["app"];
  db: AppInstance["db"];
  mediaStore: AppInstance["mediaStore"];
  dbPath: string;
  mediaDir: string;
  rootDir: string;
  reopen: (overrides?: { fetcher?: Fetcher; authMiddleware?: MiddlewareHandler }) => AppInstance;
  cleanup: () => void;
}

export function createTestApp(options?: {
  fetcher?: Fetcher;
  authMiddleware?: MiddlewareHandler;
}): TestAppHandle {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "scrapbook-test-"));
  const dbPath = path.join(rootDir, "scrapbook.db");
  const mediaDir = path.join(rootDir, "media");

  let instance = createApp({
    dbPath,
    mediaDir,
    fetcher: options?.fetcher,
    authMiddleware: options?.authMiddleware,
  });

  const openInstances: AppInstance[] = [instance];

  return {
    get app() {
      return instance.app;
    },
    get db() {
      return instance.db;
    },
    get mediaStore() {
      return instance.mediaStore;
    },
    dbPath,
    mediaDir,
    rootDir,
    reopen(overrides) {
      instance.close();
      instance = createApp({
        dbPath,
        mediaDir,
        fetcher: overrides?.fetcher ?? options?.fetcher,
        authMiddleware: overrides?.authMiddleware ?? options?.authMiddleware,
      });
      openInstances.push(instance);
      return instance;
    },
    cleanup() {
      for (const inst of openInstances) {
        try {
          inst.close();
        } catch {
          // already closed
        }
      }
      fs.rmSync(rootDir, { recursive: true, force: true });
    },
  };
}
