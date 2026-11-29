import { afterEach, describe, expect, it } from "vitest";
import { createLibraryRepo } from "../../server/db/libraryRepo";
import { createTestApp, type TestAppHandle } from "../helpers/testApp";

describe("Board Snaps Persistence & REST API", () => {
  const handles: TestAppHandle[] = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.cleanup();
    }
  });

  function setupApp() {
    const handle = createTestApp();
    handles.push(handle);
    return handle;
  }

  async function seedBoardWithItems(handle: TestAppHandle) {
    const boardRes = await handle.app.request("/api/v1/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Snap Spread" }),
    });
    expect(boardRes.status).toBe(201);
    const board = (await boardRes.json()) as { id: string };

    const libraryRepo = createLibraryRepo(handle.db);
    const item = libraryRepo.createItem({
      type: "note",
      title: "Studio Reference",
      content: "Warm terracotta glaze",
    });

    const placementRes = await handle.app.request(`/api/v1/boards/${board.id}/placements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ libraryItemId: item.id, x: 100, y: 100, w: 200, h: 150 }),
    });
    const placement = (await placementRes.json()) as { id: string };

    const sectionRes = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "section",
        payload: {
          x: 420,
          y: 80,
          w: 300,
          h: 220,
          label: "Palette",
          borderStyle: "sketch",
          borderColor: "#231f1d",
          labelStyle: "tape",
          labelFont: "hand",
          labelSizePt: 16,
          labelColor: "#231f1d",
        },
      }),
    });
    const section = (await sectionRes.json()) as { id: string };

    const arrowRes = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "arrow",
        payload: {
          x1: 300,
          y1: 175,
          x2: 420,
          y2: 190,
          style: "curved",
          flip: 1,
          color: "#231f1d",
          brush: "pen",
        },
      }),
    });
    const arrow = (await arrowRes.json()) as { id: string };

    const lineRes = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "decor",
        payload: {
          kind: "swirl",
          x: 128,
          y: 250,
          w: 144,
          h: 42,
          rotation: 0,
          color: "#231f1d",
        },
      }),
    });
    const line = (await lineRes.json()) as { id: string };

    const strokeRes = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "stroke",
        payload: {
          points: [
            [110, 260],
            [200, 270],
          ],
          color: "#231f1d",
          brush: "pen",
        },
      }),
    });
    const stroke = (await strokeRes.json()) as { id: string };

    return { board, item, placement, section, arrow, line, stroke };
  }

  it("creates, upserts, lists in board detail, and deletes snaps between arbitrary board items", async () => {
    const handle = setupApp();
    const { board, placement, section, arrow, line, stroke } = await seedBoardWithItems(handle);

    // 1. Snap arrow start -> placement, arrow end -> section
    const startSnapRes = await handle.app.request(`/api/v1/boards/${board.id}/snaps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceKind: "arrow",
        sourceId: arrow.id,
        sourceAnchor: "start",
        targetKind: "placement",
        targetId: placement.id,
        targetAnchor: "right",
        targetRx: 1,
        targetRy: 0.5,
      }),
    });
    expect(startSnapRes.status).toBe(201);
    const startSnap = (await startSnapRes.json()) as { id: string; sourceAnchor: string };
    expect(startSnap.sourceAnchor).toBe("start");

    const endSnapRes = await handle.app.request(`/api/v1/boards/${board.id}/snaps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceKind: "arrow",
        sourceId: arrow.id,
        sourceAnchor: "end",
        targetKind: "section",
        targetId: section.id,
        targetAnchor: "left",
        targetRx: 0,
        targetRy: 0.5,
      }),
    });
    expect(endSnapRes.status).toBe(201);
    const endSnap = (await endSnapRes.json()) as { id: string };

    // 2. Re-snapping arrow's 'end' to stroke replaces only the 'end' snap, keeping 'start' intact
    const replacedEndRes = await handle.app.request(`/api/v1/boards/${board.id}/snaps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceKind: "arrow",
        sourceId: arrow.id,
        sourceAnchor: "end",
        targetKind: "stroke",
        targetId: stroke.id,
        targetAnchor: "start",
        targetRx: 0,
        targetRy: 0,
      }),
    });
    expect(replacedEndRes.status).toBe(201);
    const replacedEnd = (await replacedEndRes.json()) as { id: string };
    expect(replacedEnd.id).not.toBe(endSnap.id);

    // 3. Snap line (decor) to placement
    const lineSnapRes = await handle.app.request(`/api/v1/boards/${board.id}/snaps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceKind: "decor",
        sourceId: line.id,
        sourceAnchor: "top",
        targetKind: "placement",
        targetId: placement.id,
        targetAnchor: "bottom",
        targetRx: 0.5,
        targetRy: 1,
      }),
    });
    expect(lineSnapRes.status).toBe(201);
    const lineSnap = (await lineSnapRes.json()) as { id: string };

    // 4. GET board detail returns all 3 active snaps
    const detailRes = await handle.app.request(`/api/v1/boards/${board.id}`);
    expect(detailRes.status).toBe(200);
    const detail = (await detailRes.json()) as { snaps: Array<{ id: string; sourceKind: string }> };
    expect(detail.snaps.map((s) => s.id).sort()).toEqual(
      [startSnap.id, replacedEnd.id, lineSnap.id].sort(),
    );

    // 5. Reject self-snap (400) and missing target (404)
    const selfRes = await handle.app.request(`/api/v1/boards/${board.id}/snaps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceKind: "placement",
        sourceId: placement.id,
        sourceAnchor: "center",
        targetKind: "placement",
        targetId: placement.id,
        targetAnchor: "center",
      }),
    });
    expect(selfRes.status).toBe(400);

    const missingRes = await handle.app.request(`/api/v1/boards/${board.id}/snaps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceKind: "decor",
        sourceId: line.id,
        sourceAnchor: "top",
        targetKind: "section",
        targetId: "00000000-0000-4000-8000-000000000999",
        targetAnchor: "bottom",
      }),
    });
    expect(missingRes.status).toBe(404);

    // 6. Delete single snap
    const delOne = await handle.app.request(`/api/v1/snaps/${lineSnap.id}`, { method: "DELETE" });
    expect(delOne.status).toBe(200);

    // 7. Delete all snaps for arrow item
    const delItem = await handle.app.request(
      `/api/v1/boards/${board.id}/snaps/item/arrow/${arrow.id}`,
      { method: "DELETE" },
    );
    expect(delItem.status).toBe(200);
    const delItemBody = (await delItem.json()) as { deletedCount: number };
    expect(delItemBody.deletedCount).toBe(2);

    const detailAfter = (await (await handle.app.request(`/api/v1/boards/${board.id}`)).json()) as {
      snaps: unknown[];
    };
    expect(detailAfter.snaps).toHaveLength(0);
  });

  it("automatically cascades snap cleanup when a snapped element, placement, or underlying library item is deleted", async () => {
    const handle = setupApp();
    const { board, item, placement, section, arrow, line } = await seedBoardWithItems(handle);

    await handle.app.request(`/api/v1/boards/${board.id}/snaps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceKind: "arrow",
        sourceId: arrow.id,
        sourceAnchor: "end",
        targetKind: "section",
        targetId: section.id,
        targetAnchor: "left",
        targetRx: 0,
        targetRy: 0.5,
      }),
    });

    await handle.app.request(`/api/v1/boards/${board.id}/snaps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceKind: "decor",
        sourceId: line.id,
        sourceAnchor: "top",
        targetKind: "placement",
        targetId: placement.id,
        targetAnchor: "bottom",
        targetRx: 0.5,
        targetRy: 1,
      }),
    });

    // Delete section -> removes arrow->section snap automatically via trigger
    const delSec = await handle.app.request(`/api/v1/elements/${section.id}`, { method: "DELETE" });
    expect(delSec.status).toBe(200);

    let detail = (await (await handle.app.request(`/api/v1/boards/${board.id}`)).json()) as {
      snaps: Array<{ sourceKind: string }>;
    };
    expect(detail.snaps).toHaveLength(1);
    expect(detail.snaps[0].sourceKind).toBe("decor");

    // Delete underlying Library Item -> cascades to placement -> trigger deletes decor->placement snap!
    const delLib = await handle.app.request(`/api/v1/library/${item.id}`, { method: "DELETE" });
    expect(delLib.status).toBe(200);

    const detailFinal = (await (await handle.app.request(`/api/v1/boards/${board.id}`)).json()) as {
      snaps: unknown[];
    };
    expect(detailFinal.snaps).toHaveLength(0);
  });
});
