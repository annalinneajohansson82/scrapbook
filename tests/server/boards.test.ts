import { afterEach, describe, expect, it } from "vitest";
import { createTestApp, type TestAppHandle } from "../helpers/testApp";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

describe("Boards HTTP API (/api/v1/boards)", () => {
  const handles: TestAppHandle[] = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.cleanup();
    }
  });

  function setup(options?: Parameters<typeof createTestApp>[0]) {
    const handle = createTestApp(options);
    handles.push(handle);
    return handle;
  }

  it("creates a Board with UUID, ISO timestamps, and default light warm-paper Page Background, then lists and fetches it", async () => {
    const { app } = setup();

    const initialListRes = await app.request("/api/v1/boards");
    expect(initialListRes.status).toBe(200);
    const initialList = await initialListRes.json();
    expect(initialList).toEqual({ boards: [] });

    const createRes = await app.request("/api/v1/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Autumn Moodboard" }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();

    expect(created.id).toMatch(UUID_REGEX);
    expect(created.name).toBe("Autumn Moodboard");
    expect(created.pageBackground).toEqual({
      mode: "color",
      color: "#f6f1e7",
      fit: "cover",
      dim: 0.45,
      pattern: "dot",
    });
    expect(Date.parse(created.createdAt)).not.toBeNaN();
    expect(Date.parse(created.updatedAt)).not.toBeNaN();

    const listRes = await app.request("/api/v1/boards");
    expect(listRes.status).toBe(200);
    const listed = await listRes.json();
    expect(listed.boards).toHaveLength(1);
    expect(listed.boards[0].id).toBe(created.id);
    expect(listed.boards[0].name).toBe("Autumn Moodboard");

    const getRes = await app.request(`/api/v1/boards/${created.id}`);
    expect(getRes.status).toBe(200);
    const detail = await getRes.json();
    expect(detail.board.id).toBe(created.id);
    expect(detail.board.pageBackground.color).toBe("#f6f1e7");
    expect(detail.placements).toEqual([]);
    expect(detail.elements).toEqual([]);

    const missingRes = await app.request(
      "/api/v1/boards/00000000-0000-0000-0000-000000000000",
    );
    expect(missingRes.status).toBe(404);
  });

  it("renames a Board, updates Page Background, persists across reopen, and deletes cleanly", async () => {
    const handle = setup();

    const createRes = await handle.app.request("/api/v1/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Draft Spread" }),
    });
    const created = await createRes.json();

    const patchRes = await handle.app.request(`/api/v1/boards/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Studio Notes",
        pageBackground: {
          mode: "color",
          color: "#1a1715",
          pattern: "lined",
        },
      }),
    });
    expect(patchRes.status).toBe(200);
    const updated = await patchRes.json();
    expect(updated.name).toBe("Studio Notes");
    expect(updated.pageBackground).toEqual({
      mode: "color",
      color: "#1a1715",
      fit: "cover",
      dim: 0.45,
      pattern: "lined",
    });

    // Reopen fresh SQLite connection + Hono app on the same dbPath
    const reopened = handle.reopen();
    const afterReopenRes = await reopened.app.request(`/api/v1/boards/${created.id}`);
    expect(afterReopenRes.status).toBe(200);
    const afterReopen = await afterReopenRes.json();
    expect(afterReopen.board.name).toBe("Studio Notes");
    expect(afterReopen.board.pageBackground.color).toBe("#1a1715");
    expect(afterReopen.board.pageBackground.pattern).toBe("lined");

    const deleteRes = await reopened.app.request(`/api/v1/boards/${created.id}`, {
      method: "DELETE",
    });
    expect(deleteRes.status).toBe(200);

    const listAfterDeleteRes = await reopened.app.request("/api/v1/boards");
    expect(await listAfterDeleteRes.json()).toEqual({ boards: [] });

    const deleteAgainRes = await reopened.app.request(`/api/v1/boards/${created.id}`, {
      method: "DELETE",
    });
    expect(deleteAgainRes.status).toBe(404);
  });

  it("validates Board payloads with shared schemas and rejects absolute paths or empty names", async () => {
    const { app } = setup();

    const emptyNameRes = await app.request("/api/v1/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "   " }),
    });
    expect(emptyNameRes.status).toBe(400);

    const createRes = await app.request("/api/v1/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Valid Board" }),
    });
    const created = await createRes.json();

    const badAssetKeyRes = await app.request(`/api/v1/boards/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pageBackground: {
          mode: "image",
          imageAssetKey: "/etc/passwd",
        },
      }),
    });
    expect(badAssetKeyRes.status).toBe(400);

    const localhostUrlKeyRes = await app.request(`/api/v1/boards/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pageBackground: {
          mode: "image",
          imageAssetKey: "http://localhost:3001/api/v1/media/originals/a.png",
        },
      }),
    });
    expect(localhostUrlKeyRes.status).toBe(400);
  });

  it("routes all /api/v1/* endpoints through the pluggable auth middleware slot", async () => {
    const { app } = setup({
      authMiddleware: async (c, next) => {
        if (c.req.header("Authorization") !== "Bearer secret-token") {
          return c.json({ error: "Unauthorized" }, 401);
        }
        await next();
      },
    });

    const healthRes = await app.request("/health");
    expect(healthRes.status).toBe(200);

    const unauthBoardsRes = await app.request("/api/v1/boards");
    expect(unauthBoardsRes.status).toBe(401);

    const unauthMediaRes = await app.request("/api/v1/media/originals/test.png");
    expect(unauthMediaRes.status).toBe(401);

    const authBoardsRes = await app.request("/api/v1/boards", {
      headers: { Authorization: "Bearer secret-token" },
    });
    expect(authBoardsRes.status).toBe(200);
  });

  it("configures SQLite in WAL mode with foreign_keys=ON and creates all core schema tables", () => {
    const { db } = setup();

    const journalRow = db.prepare("PRAGMA journal_mode;").get() as { journal_mode: string };
    expect(journalRow.journal_mode.toLowerCase()).toBe("wal");

    const fkRow = db.prepare("PRAGMA foreign_keys;").get() as { foreign_keys: number };
    expect(fkRow.foreign_keys).toBe(1);

    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name;")
      .all() as { name: string }[];
    const tableNames = tables.map((t) => t.name);

    expect(tableNames).toEqual(
      expect.arrayContaining([
        "settings",
        "library_items",
        "tags",
        "library_item_tags",
        "boards",
        "placements",
        "board_elements",
      ]),
    );
  });
});
