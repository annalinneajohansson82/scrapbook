import { afterEach, describe, expect, it } from "vitest";
import { createTestApp, type TestAppHandle } from "../helpers/testApp";

describe("Board Elements & Notes HTTP API (/api/v1/boards/:id/elements & /api/v1/elements/:id)", () => {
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

  async function createBoard(handle: TestAppHandle, name = "Journal Spread") {
    const res = await handle.app.request("/api/v1/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    expect(res.status).toBe(201);
    return (await res.json()) as { id: string; name: string };
  }

  it("creates, reads on board detail, updates, persists across reopen, and deletes a note Board Element without polluting the Library", async () => {
    const handle = setupApp();
    const board = await createBoard(handle, "Morning Pages");

    // Create a Note Board Element
    const createRes = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "note",
        payload: {
          x: 140,
          y: 200,
          w: 260,
          h: 150,
          rotation: -3,
          text: "Warm sunlight through linen curtains",
          font: "hand",
          fontSizePt: 22,
          textColor: "#231f1d",
          bgColor: "#fef3c7",
        },
      }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();

    expect(created.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(created.boardId).toBe(board.id);
    expect(created.kind).toBe("note");
    expect(created.z).toBe(1);
    expect(created.payload).toEqual({
      x: 140,
      y: 200,
      w: 260,
      h: 150,
      rotation: -3,
      text: "Warm sunlight through linen curtains",
      font: "hand",
      fontSizePt: 22,
      textColor: "#231f1d",
      bgColor: "#fef3c7",
    });

    // Central Library must remain completely empty (ADR-0002)
    const libRes = await handle.app.request("/api/v1/library");
    expect(libRes.status).toBe(200);
    const libBody = await libRes.json();
    expect(libBody.items).toEqual([]);
    expect(libBody.total).toBe(0);

    // GET /api/v1/boards/:id returns the persisted note element
    const detailRes = await handle.app.request(`/api/v1/boards/${board.id}`);
    expect(detailRes.status).toBe(200);
    const detail = await detailRes.json();
    expect(detail.elements).toHaveLength(1);
    expect(detail.elements[0]).toMatchObject({
      id: created.id,
      kind: "note",
      payload: {
        text: "Warm sunlight through linen curtains",
        font: "hand",
        fontSizePt: 22,
      },
    });

    // PATCH partial payload + z update (switching to transparent headline in serif 36pt)
    const patchRes = await handle.app.request(`/api/v1/elements/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        z: 9,
        payload: {
          font: "serif",
          fontSizePt: 36,
          bgColor: "transparent",
          textColor: "#c85a3a",
          rotation: 4,
        },
      }),
    });
    expect(patchRes.status).toBe(200);
    const updated = await patchRes.json();
    expect(updated.z).toBe(9);
    expect(updated.payload).toEqual({
      x: 140,
      y: 200,
      w: 260,
      h: 150,
      rotation: 4,
      text: "Warm sunlight through linen curtains",
      font: "serif",
      fontSizePt: 36,
      textColor: "#c85a3a",
      bgColor: "transparent",
    });

    // Persistence across SQLite reopen
    handle.reopen();
    const reopenedDetail = await (await handle.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(reopenedDetail.elements).toHaveLength(1);
    expect(reopenedDetail.elements[0]).toMatchObject({
      id: created.id,
      z: 9,
      payload: {
        font: "serif",
        fontSizePt: 36,
        bgColor: "transparent",
        textColor: "#c85a3a",
        rotation: 4,
      },
    });

    // DELETE removes the element
    const delRes = await handle.app.request(`/api/v1/elements/${created.id}`, {
      method: "DELETE",
    });
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ deleted: true, id: created.id });

    const afterDel = await (await handle.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(afterDel.elements).toEqual([]);
  });

  it("promotes a note Board Element into a reusable note Library Item while leaving the Board Note intact", async () => {
    const handle = setupApp();
    const board = await createBoard(handle, "Quotes Spread");

    const noteRes = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "note",
        payload: {
          x: 80,
          y: 90,
          w: 240,
          h: 140,
          rotation: 0,
          text: "Wabi-sabi ceramics\nImperfection as beauty",
          font: "italic",
          fontSizePt: 20,
          textColor: "#231f1d",
          bgColor: "#f5efe6",
        },
      }),
    });
    expect(noteRes.status).toBe(201);
    const note = await noteRes.json();

    // Promote note with default derived title
    const promoteRes = await handle.app.request(`/api/v1/elements/${note.id}/promote`, {
      method: "POST",
    });
    expect(promoteRes.status).toBe(201);
    const promoted = await promoteRes.json();

    expect(promoted.item).toMatchObject({
      type: "note",
      title: "Wabi-sabi ceramics",
      content: "Wabi-sabi ceramics\nImperfection as beauty",
      boardUsageCount: 0,
    });
    expect(promoted.element).toMatchObject({
      id: note.id,
      kind: "note",
      payload: {
        text: "Wabi-sabi ceramics\nImperfection as beauty",
      },
    });

    // Library now contains the promoted note item
    const libRes = await handle.app.request("/api/v1/library");
    const libBody = await libRes.json();
    expect(libBody.items).toHaveLength(1);
    expect(libBody.items[0].id).toBe(promoted.item.id);

    // Original Board Note stays completely intact on the board
    const detail = await (await handle.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(detail.elements).toHaveLength(1);
    expect(detail.elements[0].id).toBe(note.id);

    // Promote a blank note with explicit tags falls back to "Untitled Note"
    const blankNote = await (
      await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "note",
          payload: {
            x: 20,
            y: 20,
            w: 200,
            h: 120,
            rotation: 0,
            text: "   ",
            font: "hand",
            fontSizePt: 18,
            textColor: "#231f1d",
            bgColor: "transparent",
          },
        }),
      })
    ).json();

    const blankPromoteRes = await handle.app.request(
      `/api/v1/elements/${blankNote.id}/promote`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tags: ["journal", "ideas"] }),
      },
    );
    expect(blankPromoteRes.status).toBe(201);
    const blankPromoted = await blankPromoteRes.json();
    expect(blankPromoted.item.title).toBe("Untitled Note");
    expect(blankPromoted.item.tags).toEqual(["ideas", "journal"]);

    // Non-note element cannot be promoted -> 400
    const section = await (
      await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "section",
          payload: {
            x: 10,
            y: 10,
            w: 400,
            h: 300,
            label: "Palette",
            borderStyle: "sketch",
            borderColor: "#231f1d",
            labelStyle: "tape",
            labelFont: "hand",
            labelSizePt: 16,
            labelColor: "#231f1d",
          },
        }),
      })
    ).json();

    const nonNotePromote = await handle.app.request(
      `/api/v1/elements/${section.id}/promote`,
      { method: "POST" },
    );
    expect(nonNotePromote.status).toBe(400);

    // Missing element -> 404
    const missingPromote = await handle.app.request(
      `/api/v1/elements/00000000-0000-4000-8000-000000000099/promote`,
      { method: "POST" },
    );
    expect(missingPromote.status).toBe(404);
  });

  it("supports all 5 BoardElement kinds (note, section, arrow, decor, stroke) and enforces validation errors", async () => {
    const handle = setupApp();
    const board = await createBoard(handle, "Full Spread");

    const payloads = [
      {
        kind: "note",
        payload: {
          x: 10,
          y: 20,
          w: 220,
          h: 120,
          rotation: 0,
          text: "Headline",
          font: "display",
          fontSizePt: 28,
          textColor: "#231f1d",
          bgColor: "transparent",
        },
      },
      {
        kind: "section",
        payload: {
          x: 0,
          y: 0,
          w: 500,
          h: 400,
          label: "Color Studies",
          borderStyle: "corners",
          borderColor: "#231f1d",
          labelStyle: "pill",
          labelFont: "serif",
          labelSizePt: 18,
          labelColor: "#231f1d",
        },
      },
      {
        kind: "arrow",
        payload: {
          x1: 50,
          y1: 60,
          x2: 200,
          y2: 180,
          style: "swoosh",
          flip: -1,
          color: "#c85a3a",
          brush: "marker",
        },
      },
      {
        kind: "decor",
        payload: {
          kind: "sparkle",
          x: 300,
          y: 80,
          w: 68,
          h: 68,
          rotation: 12,
          color: "#b4832c",
        },
      },
      {
        kind: "stroke",
        payload: {
          points: [
            [10, 10],
            [40, 25],
            [80, 15],
          ],
          color: "#4b7f66",
          brush: "highlighter",
        },
      },
    ];

    const createdIds: string[] = [];
    for (const [idx, body] of payloads.entries()) {
      const res = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      expect(res.status).toBe(201);
      const created = await res.json();
      expect(created.z).toBe(idx + 1);
      createdIds.push(created.id);
    }

    const detail = await (await handle.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(detail.elements.map((e: { kind: string }) => e.kind)).toEqual([
      "note",
      "section",
      "arrow",
      "decor",
      "stroke",
    ]);

    // Reject out-of-bounds pt font size on PATCH (min 8, max 96)
    const badPtRes = await handle.app.request(`/api/v1/elements/${createdIds[0]}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload: { fontSizePt: 120 } }),
    });
    expect(badPtRes.status).toBe(400);

    // Reject empty PATCH
    const emptyPatch = await handle.app.request(`/api/v1/elements/${createdIds[0]}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(emptyPatch.status).toBe(400);

    // Missing board / missing element -> 404
    const missingBoard = await handle.app.request(
      `/api/v1/boards/00000000-0000-4000-8000-000000000001/elements`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloads[0]),
      },
    );
    expect(missingBoard.status).toBe(404);

    const missingPatch = await handle.app.request(
      `/api/v1/elements/00000000-0000-4000-8000-000000000002`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ z: 2 }),
      },
    );
    expect(missingPatch.status).toBe(404);

    const missingDel = await handle.app.request(
      `/api/v1/elements/00000000-0000-4000-8000-000000000002`,
      { method: "DELETE" },
    );
    expect(missingDel.status).toBe(404);
  });
});
