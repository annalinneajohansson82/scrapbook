import { afterEach, describe, expect, it } from "vitest";
import { createTestApp, type TestAppHandle } from "../helpers/testApp";

// Minimal valid 1x1 PNG
const TINY_PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0xf8, 0xcf, 0xc0, 0xf0,
  0x1f, 0x00, 0x05, 0x00, 0x01, 0xff, 0x89, 0x99, 0x3d, 0x1d, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45,
  0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

describe("Placements HTTP API (/api/v1/boards/:id/placements & /api/v1/placements/:id)", () => {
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

  async function createBoard(handle: TestAppHandle, name: string) {
    const res = await handle.app.request("/api/v1/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    expect(res.status).toBe(201);
    return (await res.json()) as { id: string; name: string };
  }

  async function uploadPng(handle: TestAppHandle, filename = "studio-light.png") {
    const form = new FormData();
    form.append("file", new File([TINY_PNG_BYTES], filename, { type: "image/png" }));
    form.append("tags", "lighting, mood");
    const res = await handle.app.request("/api/v1/library/upload", {
      method: "POST",
      body: form,
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      item: {
        id: string;
        title: string;
        type: string;
        originalKey: string;
        thumbKey: string;
        originalUrl: string;
        thumbUrl: string;
      };
    };
    return body.item;
  }

  it("creates, reads (joined with LibraryItem on board detail), updates, and deletes a Placement without touching the Library Item", async () => {
    const handle = setupApp();
    const board = await createBoard(handle, "Autumn Spread");
    const item = await uploadPng(handle, "autumn-leaf.png");

    // Create placement in board-world coordinates
    const createRes = await handle.app.request(`/api/v1/boards/${board.id}/placements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        libraryItemId: item.id,
        x: 180,
        y: 240,
        w: 280,
        h: 210,
        rotation: -4.5,
      }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();

    expect(created.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(created.boardId).toBe(board.id);
    expect(created.libraryItemId).toBe(item.id);
    expect(created.x).toBe(180);
    expect(created.y).toBe(240);
    expect(created.w).toBe(280);
    expect(created.h).toBe(210);
    expect(created.rotation).toBe(-4.5);
    expect(created.z).toBe(1);
    expect(created.frame).toBe("none");
    expect(created.libraryItem).toMatchObject({
      id: item.id,
      type: "image",
      title: "autumn-leaf",
      originalUrl: item.originalUrl,
      thumbUrl: item.thumbUrl,
    });

    // GET /api/v1/boards/:id returns board, joined placements, and elements array
    const detailRes = await handle.app.request(`/api/v1/boards/${board.id}`);
    expect(detailRes.status).toBe(200);
    const detail = await detailRes.json();
    expect(detail.board.placementCount).toBe(1);
    expect(detail.elements).toEqual([]);
    expect(detail.placements).toHaveLength(1);
    expect(detail.placements[0].id).toBe(created.id);
    expect(detail.placements[0].libraryItem).toMatchObject({
      id: item.id,
      type: "image",
      title: "autumn-leaf",
      originalUrl: item.originalUrl,
      thumbUrl: item.thumbUrl,
      tags: ["lighting", "mood"],
    });

    // PATCH updates position, size, rotation, z, crop, frame, caption fields
    const patchRes = await handle.app.request(`/api/v1/placements/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        x: 320,
        y: 150,
        w: 340,
        h: 260,
        rotation: 8,
        z: 5,
        crop: { x: 10, y: -5, scale: 1.4 },
        frame: "polaroid",
        boardNote: "Morning walk",
        captionFont: "script",
        captionSizePt: 18,
      }),
    });
    expect(patchRes.status).toBe(200);
    const updated = await patchRes.json();
    expect(updated).toMatchObject({
      id: created.id,
      x: 320,
      y: 150,
      w: 340,
      h: 260,
      rotation: 8,
      z: 5,
      crop: { x: 10, y: -5, scale: 1.4 },
      frame: "polaroid",
      boardNote: "Morning walk",
      captionFont: "script",
      captionSizePt: 18,
    });
    expect(updated.libraryItem.id).toBe(item.id);

    // Uncrop with explicit null
    const uncropRes = await handle.app.request(`/api/v1/placements/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ crop: null }),
    });
    expect(uncropRes.status).toBe(200);
    expect((await uncropRes.json()).crop).toBeNull();

    // Persistence across reopen
    handle.reopen();
    const reopenedDetail = await (await handle.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(reopenedDetail.placements[0]).toMatchObject({
      x: 320,
      y: 150,
      w: 340,
      h: 260,
      rotation: 8,
      z: 5,
      crop: null,
      frame: "polaroid",
      boardNote: "Morning walk",
      captionFont: "script",
      captionSizePt: 18,
    });

    // DELETE placement removes only the placement; Library Item stays intact
    const delRes = await handle.app.request(`/api/v1/placements/${created.id}`, {
      method: "DELETE",
    });
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ deleted: true, id: created.id });

    const afterDelDetail = await (await handle.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(afterDelDetail.placements).toEqual([]);
    expect(afterDelDetail.board.placementCount).toBe(0);

    const libRes = await handle.app.request("/api/v1/library");
    const libBody = await libRes.json();
    expect(libBody.items).toHaveLength(1);
    expect(libBody.items[0].id).toBe(item.id);
    expect(libBody.items[0].boardUsageCount).toBe(0);
  });

  it("isolates Placements across multiple Boards, tracks distinct boardUsageCount, and cascades on Library Item deletion", async () => {
    const handle = setupApp();
    const boardA = await createBoard(handle, "Board A");
    const boardB = await createBoard(handle, "Board B");
    const item = await uploadPng(handle, "shared-photo.png");

    // Place twice on Board A and once on Board B
    const pA1 = await (
      await handle.app.request(`/api/v1/boards/${boardA.id}/placements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ libraryItemId: item.id, x: 50, y: 60, w: 200, h: 160 }),
      })
    ).json();
    const pA2 = await (
      await handle.app.request(`/api/v1/boards/${boardA.id}/placements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ libraryItemId: item.id, x: 300, y: 90, w: 220, h: 180 }),
      })
    ).json();
    const pB1 = await (
      await handle.app.request(`/api/v1/boards/${boardB.id}/placements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ libraryItemId: item.id, x: 400, y: 200, w: 300, h: 250 }),
      })
    ).json();

    // Auto-incrementing z per board
    expect(pA1.z).toBe(1);
    expect(pA2.z).toBe(2);
    expect(pB1.z).toBe(1);

    // Distinct boardUsageCount should be 2 (not 3)
    const lib1 = await (await handle.app.request("/api/v1/library")).json();
    expect(lib1.items[0].boardUsageCount).toBe(2);

    // Mutate pA1 heavily -> pB1 and pA2 remain completely untouched
    await handle.app.request(`/api/v1/placements/${pA1.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ x: 999, y: 888, rotation: 35, frame: "taped", boardNote: "A only" }),
    });

    const boardBDetail = await (await handle.app.request(`/api/v1/boards/${boardB.id}`)).json();
    expect(boardBDetail.placements[0]).toMatchObject({
      id: pB1.id,
      x: 400,
      y: 200,
      rotation: 0,
      frame: "none",
      boardNote: "",
    });

    // Delete pA1 -> Board A still has pA2, so distinct boardUsageCount stays 2
    await handle.app.request(`/api/v1/placements/${pA1.id}`, { method: "DELETE" });
    const lib2 = await (await handle.app.request("/api/v1/library")).json();
    expect(lib2.items[0].boardUsageCount).toBe(2);

    // Delete pA2 -> Board A has 0 placements, distinct boardUsageCount drops to 1
    await handle.app.request(`/api/v1/placements/${pA2.id}`, { method: "DELETE" });
    const lib3 = await (await handle.app.request("/api/v1/library")).json();
    expect(lib3.items[0].boardUsageCount).toBe(1);

    // Re-add on Board A, then DELETE the Library Item -> cascades across ALL boards and removes media
    await handle.app.request(`/api/v1/boards/${boardA.id}/placements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ libraryItemId: item.id, x: 10, y: 20 }),
    });

    const delLibRes = await handle.app.request(`/api/v1/library/${item.id}`, {
      method: "DELETE",
    });
    expect(delLibRes.status).toBe(200);

    const afterA = await (await handle.app.request(`/api/v1/boards/${boardA.id}`)).json();
    const afterB = await (await handle.app.request(`/api/v1/boards/${boardB.id}`)).json();
    expect(afterA.placements).toEqual([]);
    expect(afterB.placements).toEqual([]);
    expect((await handle.app.request(item.originalUrl)).status).toBe(404);
    expect((await handle.app.request(item.thumbUrl)).status).toBe(404);
  });

  it("supports upload-to-board placement creation and validates invalid payloads / missing references", async () => {
    const handle = setupApp();
    const board = await createBoard(handle, "Drop Board");

    const form = new FormData();
    form.append("file", new File([TINY_PNG_BYTES], "dropped.png", { type: "image/png" }));
    form.append("boardId", board.id);
    form.append("x", "310");
    form.append("y", "190");

    const uploadRes = await handle.app.request("/api/v1/library/upload", {
      method: "POST",
      body: form,
    });
    expect(uploadRes.status).toBe(201);
    const uploadBody = await uploadRes.json();
    expect(uploadBody.placements).toHaveLength(1);
    expect(uploadBody.placements[0]).toMatchObject({
      boardId: board.id,
      libraryItemId: uploadBody.item.id,
      x: 310,
      y: 190,
    });

    // Missing board / libraryItem / placement -> 404
    const missingBoardRes = await handle.app.request(
      `/api/v1/boards/00000000-0000-4000-8000-000000000001/placements`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ libraryItemId: uploadBody.item.id }),
      },
    );
    expect(missingBoardRes.status).toBe(404);

    const missingItemRes = await handle.app.request(`/api/v1/boards/${board.id}/placements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ libraryItemId: "00000000-0000-4000-8000-000000000002" }),
    });
    expect(missingItemRes.status).toBe(404);

    const emptyPatchRes = await handle.app.request(
      `/api/v1/placements/${uploadBody.placements[0].id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      },
    );
    expect(emptyPatchRes.status).toBe(400);

    const missingPatchRes = await handle.app.request(
      `/api/v1/placements/00000000-0000-4000-8000-000000000003`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ x: 5 }),
      },
    );
    expect(missingPatchRes.status).toBe(404);

    const missingDeleteRes = await handle.app.request(
      `/api/v1/placements/00000000-0000-4000-8000-000000000003`,
      { method: "DELETE" },
    );
    expect(missingDeleteRes.status).toBe(404);
  });
});
