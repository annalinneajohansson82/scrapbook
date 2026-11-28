import { afterEach, describe, expect, it } from "vitest";
import { createTestApp, type TestAppHandle } from "../helpers/testApp";

describe("Drawing Board Elements HTTP API (arrow, decor, stroke)", () => {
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

  async function createBoard(handle: TestAppHandle, name = "Sketch Spread") {
    const res = await handle.app.request("/api/v1/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    expect(res.status).toBe(201);
    return (await res.json()) as { id: string; name: string };
  }

  it("creates, reads, updates (endpoints, style, flip, brush, color, z), persists across SQLite reopen, and deletes arrow elements for all 6 styles", async () => {
    const handle = setupApp();
    const board = await createBoard(handle, "Arrow Spread");

    const allStyles = ["curved", "swoosh", "straight", "double", "dashed", "loop"] as const;
    const createdIds: string[] = [];

    for (const [idx, style] of allStyles.entries()) {
      const res = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "arrow",
          payload: {
            x1: 100 + idx * 10,
            y1: 120,
            x2: 280 + idx * 10,
            y2: 210,
            style,
            flip: idx % 2 === 0 ? 1 : -1,
            color: "#231f1d",
            brush: idx % 2 === 0 ? "pen" : "marker",
          },
        }),
      });
      expect(res.status).toBe(201);
      const created = await res.json();
      expect(created.kind).toBe("arrow");
      expect(created.boardId).toBe(board.id);
      expect(created.payload.style).toBe(style);
      createdIds.push(created.id);
    }

    // PATCH endpoints, style, flip, brush, color, and z on the first arrow
    const patchRes = await handle.app.request(`/api/v1/elements/${createdIds[0]}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        z: 15,
        payload: {
          x1: 140,
          y1: 160,
          x2: 340,
          y2: 260,
          style: "loop",
          flip: -1,
          brush: "marker",
          color: "#c85a3a",
        },
      }),
    });
    expect(patchRes.status).toBe(200);
    const updated = await patchRes.json();
    expect(updated.z).toBe(15);
    expect(updated.payload).toEqual({
      x1: 140,
      y1: 160,
      x2: 340,
      y2: 260,
      style: "loop",
      flip: -1,
      brush: "marker",
      color: "#c85a3a",
    });

    // Reopen SQLite and verify persistence
    handle.reopen();
    const detailRes = await handle.app.request(`/api/v1/boards/${board.id}`);
    expect(detailRes.status).toBe(200);
    const detail = await detailRes.json();
    expect(detail.elements).toHaveLength(6);

    const reloadedFirst = detail.elements.find(
      (el: { id: string }) => el.id === createdIds[0],
    );
    expect(reloadedFirst).toMatchObject({
      id: createdIds[0],
      kind: "arrow",
      z: 15,
      payload: {
        x1: 140,
        y1: 160,
        x2: 340,
        y2: 260,
        style: "loop",
        flip: -1,
        brush: "marker",
        color: "#c85a3a",
      },
    });

    // Reject invalid arrow brush ("highlighter" is not allowed on arrows), style, and flip
    const badBrush = await handle.app.request(`/api/v1/elements/${createdIds[0]}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload: { brush: "highlighter" } }),
    });
    expect(badBrush.status).toBe(400);

    const badFlip = await handle.app.request(`/api/v1/elements/${createdIds[0]}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload: { flip: 0 } }),
    });
    expect(badFlip.status).toBe(400);

    // Arrow cannot be promoted to Library
    const promoteRes = await handle.app.request(`/api/v1/elements/${createdIds[0]}/promote`, {
      method: "POST",
    });
    expect(promoteRes.status).toBe(400);

    // Delete arrow
    const delRes = await handle.app.request(`/api/v1/elements/${createdIds[0]}`, {
      method: "DELETE",
    });
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ deleted: true, id: createdIds[0] });

    const afterDel = await (await handle.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(afterDel.elements).toHaveLength(5);
  });

  it("supports strictly the 8 Doodles and 6 Lines & Dividers for decor elements, rejects ephemera/arrows, and persists transform/recolor/layer edits", async () => {
    const handle = setupApp();
    const board = await createBoard(handle, "Doodles Spread");

    const allowedDecorKinds = [
      // 8 Doodles
      "sparkle",
      "starCluster",
      "heart",
      "circle",
      "flower",
      "leafSprig",
      "burst",
      "spiral",
      // 6 Lines & Dividers
      "swirl",
      "zigzag",
      "scallop",
      "bracket",
      "dottedLine",
      "sketchRule",
    ] as const;

    const createdIds: string[] = [];
    for (const [idx, decorKind] of allowedDecorKinds.entries()) {
      const res = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "decor",
          payload: {
            kind: decorKind,
            x: 50 + idx * 20,
            y: 80,
            w: 72,
            h: 64,
            rotation: 0,
            color: "#231f1d",
          },
        }),
      });
      expect(res.status).toBe(201);
      const created = await res.json();
      expect(created.kind).toBe("decor");
      expect(created.payload.kind).toBe(decorKind);
      createdIds.push(created.id);
    }

    // Reject disallowed physical ephemera and arrow kinds as decor
    for (const forbidden of [
      "stamp",
      "washi",
      "paperclip",
      "pushpin",
      "ticket",
      "waxSeal",
      "arrow",
      "curved",
    ]) {
      const badRes = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "decor",
          payload: {
            kind: forbidden,
            x: 100,
            y: 100,
            w: 60,
            h: 60,
            rotation: 0,
            color: "#231f1d",
          },
        }),
      });
      expect(badRes.status).toBe(400);
    }

    // PATCH move, resize, rotate, recolor, and layer order on first decor
    const patchRes = await handle.app.request(`/api/v1/elements/${createdIds[0]}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        z: 22,
        payload: {
          x: 240,
          y: 195,
          w: 110,
          h: 96,
          rotation: -18,
          color: "#4b7f66",
        },
      }),
    });
    expect(patchRes.status).toBe(200);
    const updated = await patchRes.json();
    expect(updated.z).toBe(22);
    expect(updated.payload).toEqual({
      kind: "sparkle",
      x: 240,
      y: 195,
      w: 110,
      h: 96,
      rotation: -18,
      color: "#4b7f66",
    });

    // Persist across SQLite reopen
    handle.reopen();
    const detail = await (await handle.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(detail.elements).toHaveLength(14);
    const reloaded = detail.elements.find((el: { id: string }) => el.id === createdIds[0]);
    expect(reloaded.payload).toEqual({
      kind: "sparkle",
      x: 240,
      y: 195,
      w: 110,
      h: 96,
      rotation: -18,
      color: "#4b7f66",
    });

    // Delete decor
    const delRes = await handle.app.request(`/api/v1/elements/${createdIds[0]}`, {
      method: "DELETE",
    });
    expect(delRes.status).toBe(200);

    // Library remains completely untouched
    const lib = await (await handle.app.request("/api/v1/library")).json();
    expect(lib.items).toEqual([]);
  });

  it("creates, persists across reopen, validates, and deletes freehand stroke elements for pen, marker, and highlighter brushes", async () => {
    const handle = setupApp();
    const board = await createBoard(handle, "Freehand Spread");

    const brushes = [
      { brush: "pen", color: "#231f1d", points: [[10, 20], [30, 35], [60, 25]] },
      { brush: "marker", color: "#c85a3a", points: [[100, 100], [140, 110], [180, 95]] },
      { brush: "highlighter", color: "#b4832c", points: [[50, 200], [220, 200]] },
    ] as const;

    const createdIds: string[] = [];
    for (const item of brushes) {
      const res = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "stroke",
          payload: item,
        }),
      });
      expect(res.status).toBe(201);
      const created = await res.json();
      expect(created.kind).toBe("stroke");
      expect(created.payload).toEqual(item);
      createdIds.push(created.id);
    }

    // Reject empty points array
    const emptyPoints = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "stroke",
        payload: { points: [], color: "#231f1d", brush: "pen" },
      }),
    });
    expect(emptyPoints.status).toBe(400);

    // Reopen SQLite and verify strokes survive
    handle.reopen();
    const detail = await (await handle.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(detail.elements).toHaveLength(3);
    expect(
      detail.elements.map((e: { payload: { brush: string } }) => e.payload.brush),
    ).toEqual(["pen", "marker", "highlighter"]);

    // Recolor stroke via PATCH (e.g. for default ink adaptation)
    const patchRes = await handle.app.request(`/api/v1/elements/${createdIds[0]}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload: { color: "#f4efe6" } }),
    });
    expect(patchRes.status).toBe(200);
    expect((await patchRes.json()).payload.color).toBe("#f4efe6");

    // Delete stroke
    const delRes = await handle.app.request(`/api/v1/elements/${createdIds[2]}`, {
      method: "DELETE",
    });
    expect(delRes.status).toBe(200);
    const afterDel = await (await handle.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(afterDel.elements).toHaveLength(2);
  });
});
