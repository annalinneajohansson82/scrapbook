import { afterEach, describe, expect, it } from "vitest";
import { FONT_LIST } from "../../shared/tokens";
import { createTestApp, type TestAppHandle } from "../helpers/testApp";

// Minimal valid 1x1 PNG
const TINY_PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0xf8, 0xcf, 0xc0, 0xf0,
  0x1f, 0x00, 0x05, 0x00, 0x01, 0xff, 0x89, 0x99, 0x3d, 0x1d, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45,
  0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

describe("Placement Framing, Polaroid Captions & Non-Destructive Crop HTTP Seam", () => {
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

  async function uploadPng(handle: TestAppHandle, filename = "film-roll.png") {
    const form = new FormData();
    form.append("file", new File([TINY_PNG_BYTES], filename, { type: "image/png" }));
    const res = await handle.app.request("/api/v1/library/upload", {
      method: "POST",
      body: form,
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      item: {
        id: string;
        title: string;
        originalUrl: string;
        thumbUrl: string;
      };
    };
    return body.item;
  }

  async function placeItem(handle: TestAppHandle, boardId: string, libraryItemId: string) {
    const res = await handle.app.request(`/api/v1/boards/${boardId}/placements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ libraryItemId, x: 100, y: 120, w: 260, h: 300 }),
    });
    expect(res.status).toBe(201);
    return (await res.json()) as { id: string };
  }

  it("persists all 4 photo frames, all 8 caption fonts, pt size bounds (8-96), captions, and non-destructive crop across reloads without mutating original media bytes", async () => {
    const handle = setupApp();
    const board = await createBoard(handle, "Polaroid Journal");
    const item = await uploadPng(handle, "kyoto-alley.png");
    const placement = await placeItem(handle, board.id, item.id);

    const originalMediaBefore = new Uint8Array(
      await (await handle.app.request(item.originalUrl)).arrayBuffer(),
    );

    // Cycle through all 4 frames
    for (const frame of ["polaroid", "taped", "torn", "none"] as const) {
      const res = await handle.app.request(`/api/v1/placements/${placement.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ frame }),
      });
      expect(res.status).toBe(200);
      expect((await res.json()).frame).toBe(frame);
    }

    // Verify all 8 journal font IDs are accepted
    expect(FONT_LIST).toHaveLength(8);
    for (const font of FONT_LIST) {
      const res = await handle.app.request(`/api/v1/placements/${placement.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ captionFont: font.id }),
      });
      expect(res.status).toBe(200);
      expect((await res.json()).captionFont).toBe(font.id);
    }

    // Verify pt boundary values 8 and 96
    for (const sizePt of [8, 96]) {
      const res = await handle.app.request(`/api/v1/placements/${placement.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ captionSizePt: sizePt }),
      });
      expect(res.status).toBe(200);
      expect((await res.json()).captionSizePt).toBe(sizePt);
    }

    // Apply polaroid frame + caption + font + pt + non-destructive crop
    const finalPatch = await handle.app.request(`/api/v1/placements/${placement.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        frame: "polaroid",
        boardNote: "Kyoto dusk, 35mm",
        captionFont: "italic",
        captionSizePt: 22,
        crop: { x: -12.5, y: 8, scale: 1.65 },
      }),
    });
    expect(finalPatch.status).toBe(200);

    // Reopen database to verify full durability
    handle.reopen();
    const detail = await (await handle.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(detail.placements[0]).toMatchObject({
      id: placement.id,
      frame: "polaroid",
      boardNote: "Kyoto dusk, 35mm",
      captionFont: "italic",
      captionSizePt: 22,
      crop: { x: -12.5, y: 8, scale: 1.65 },
    });

    // Uncrop back to null and verify persistence
    const uncropRes = await handle.app.request(`/api/v1/placements/${placement.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ crop: null }),
    });
    expect(uncropRes.status).toBe(200);
    expect((await uncropRes.json()).crop).toBeNull();

    handle.reopen();
    const afterUncrop = await (await handle.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(afterUncrop.placements[0].crop).toBeNull();

    // Original media file bytes are byte-for-byte identical
    const originalMediaAfter = new Uint8Array(
      await (await handle.app.request(item.originalUrl)).arrayBuffer(),
    );
    expect(Array.from(originalMediaAfter)).toEqual(Array.from(originalMediaBefore));
  });

  it("isolates frame, crop, and board-local caption per Board for the same Library Item", async () => {
    const handle = setupApp();
    const boardA = await createBoard(handle, "Travel Spread");
    const boardB = await createBoard(handle, "Color Study");
    const sharedPhoto = await uploadPng(handle, "shared-sea.png");

    const pA = await placeItem(handle, boardA.id, sharedPhoto.id);
    const pB = await placeItem(handle, boardB.id, sharedPhoto.id);

    // Customize Board A as Polaroid with crop + caption
    const resA = await handle.app.request(`/api/v1/placements/${pA.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        frame: "polaroid",
        boardNote: "Lisbon tram ride",
        captionFont: "marker",
        captionSizePt: 20,
        crop: { x: 15, y: -10, scale: 1.8 },
      }),
    });
    expect(resA.status).toBe(200);

    // Customize Board B as taped with different board-local caption & no crop
    const resB = await handle.app.request(`/api/v1/placements/${pB.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        frame: "taped",
        boardNote: "Palette reference only",
      }),
    });
    expect(resB.status).toBe(200);

    handle.reopen();

    const detailA = await (await handle.app.request(`/api/v1/boards/${boardA.id}`)).json();
    const detailB = await (await handle.app.request(`/api/v1/boards/${boardB.id}`)).json();

    expect(detailA.placements[0]).toMatchObject({
      frame: "polaroid",
      boardNote: "Lisbon tram ride",
      captionFont: "marker",
      captionSizePt: 20,
      crop: { x: 15, y: -10, scale: 1.8 },
    });

    expect(detailB.placements[0]).toMatchObject({
      frame: "taped",
      boardNote: "Palette reference only",
      captionFont: "hand",
      captionSizePt: 15,
      crop: null,
    });
  });

  it("rejects invalid frames, unknown fonts, out-of-range pt sizes, and non-positive crop scales with 400", async () => {
    const handle = setupApp();
    const board = await createBoard(handle, "Validation Board");
    const item = await uploadPng(handle, "check.png");
    const placement = await placeItem(handle, board.id, item.id);

    const invalidPayloads = [
      { frame: "gold-ornate" },
      { captionFont: "comic-sans" },
      { captionSizePt: 7 },
      { captionSizePt: 97 },
      { crop: { x: 0, y: 0, scale: 0 } },
      { crop: { x: 0, y: 0, scale: -1.2 } },
    ];

    for (const payload of invalidPayloads) {
      const res = await handle.app.request(`/api/v1/placements/${placement.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      expect(res.status).toBe(400);
    }
  });
});
