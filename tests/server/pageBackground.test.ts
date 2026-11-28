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

describe("Page Backgrounds & Default Ink Adaptation HTTP Seam", () => {
  const handles: TestAppHandle[] = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.cleanup();
    }
  });

  function setup() {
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
    return res.json();
  }

  it("persists full PageBackground fields (mode, color, imageAssetKey, fit, dim, pattern), supports clearing imageAssetKey, and validates dim bounds", async () => {
    const handle = setup();
    const board = await createBoard(handle, "Texture Spread");

    // Upload a Library image to obtain a real relative originalKey
    const uploadForm = new FormData();
    uploadForm.append("file", new File([TINY_PNG_BYTES], "paper-grain.png", { type: "image/png" }));
    const uploadRes = await handle.app.request("/api/v1/library/upload", {
      method: "POST",
      body: uploadForm,
    });
    expect(uploadRes.status).toBe(201);
    const { item } = await uploadRes.json();

    // Update full PageBackground
    const patchRes = await handle.app.request(`/api/v1/boards/${board.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pageBackground: {
          mode: "image",
          color: "#131826",
          imageAssetKey: item.originalKey,
          fit: "tile",
          dim: 0.65,
          pattern: "graph",
        },
      }),
    });
    expect(patchRes.status).toBe(200);
    const updated = await patchRes.json();
    expect(updated.pageBackground).toEqual({
      mode: "image",
      color: "#131826",
      imageAssetKey: item.originalKey,
      fit: "tile",
      dim: 0.65,
      pattern: "graph",
    });

    // Reject dim out of 0..0.85 range
    const badDimRes = await handle.app.request(`/api/v1/boards/${board.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pageBackground: { dim: 0.95 } }),
    });
    expect(badDimRes.status).toBe(400);

    // Reopen SQLite and verify full persistence
    const reopened = handle.reopen();
    const detailRes = await reopened.app.request(`/api/v1/boards/${board.id}`);
    expect(detailRes.status).toBe(200);
    const detail = await detailRes.json();
    expect(detail.board.pageBackground).toEqual({
      mode: "image",
      color: "#131826",
      imageAssetKey: item.originalKey,
      fit: "tile",
      dim: 0.65,
      pattern: "graph",
    });

    // Clear background image explicitly with imageAssetKey: null
    const clearRes = await reopened.app.request(`/api/v1/boards/${board.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pageBackground: {
          mode: "color",
          color: "#f6f1e7",
          imageAssetKey: null,
          pattern: "none",
        },
      }),
    });
    expect(clearRes.status).toBe(200);
    const cleared = await clearRes.json();
    expect(cleared.pageBackground.mode).toBe("color");
    expect(cleared.pageBackground.color).toBe("#f6f1e7");
    expect(cleared.pageBackground.imageAssetKey).toBeUndefined();
    expect(cleared.pageBackground.pattern).toBe("none");

    // Reopen again to verify cleared imageAssetKey persisted
    const reopened2 = handle.reopen();
    const detail2 = await (await reopened2.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(detail2.board.pageBackground.imageAssetKey).toBeUndefined();
    expect(detail2.board.pageBackground.mode).toBe("color");
  });

  it("uploads a custom background image via POST /api/v1/boards/:id/background-image using relative MediaStore keys and rejects non-images", async () => {
    const handle = setup();
    const board = await createBoard(handle, "Uploaded BG Board");

    // Non-image upload is rejected with 400
    const badForm = new FormData();
    badForm.append("file", new File(["hello"], "notes.txt", { type: "text/plain" }));
    const badRes = await handle.app.request(`/api/v1/boards/${board.id}/background-image`, {
      method: "POST",
      body: badForm,
    });
    expect(badRes.status).toBe(400);

    // Missing board returns 404
    const missingForm = new FormData();
    missingForm.append("file", new File([TINY_PNG_BYTES], "bg.png", { type: "image/png" }));
    const missingRes = await handle.app.request(
      "/api/v1/boards/00000000-0000-0000-0000-000000000000/background-image",
      {
        method: "POST",
        body: missingForm,
      },
    );
    expect(missingRes.status).toBe(404);

    // Valid image upload stores via MediaStore with relative key and sets board background
    const goodForm = new FormData();
    goodForm.append("file", new File([TINY_PNG_BYTES], "linen-bg.png", { type: "image/png" }));
    const uploadRes = await handle.app.request(`/api/v1/boards/${board.id}/background-image`, {
      method: "POST",
      body: goodForm,
    });
    expect(uploadRes.status).toBe(200);
    const body = await uploadRes.json();

    expect(body.board.pageBackground.mode).toBe("image");
    expect(body.imageAssetKey).toMatch(/^originals\/[a-zA-Z0-9._-]+\.png$/);
    expect(body.board.pageBackground.imageAssetKey).toBe(body.imageAssetKey);
    expect(body.imageAssetKey).not.toContain(handle.mediaDir);
    expect(body.imageAssetKey).not.toMatch(/^https?:\/\//);

    // Media endpoint serves the exact uploaded bytes
    const mediaRes = await handle.app.request(`/api/v1/media/${body.imageAssetKey}`);
    expect(mediaRes.status).toBe(200);
    const servedBytes = new Uint8Array(await mediaRes.arrayBuffer());
    expect(servedBytes).toEqual(TINY_PNG_BYTES);

    // Persists across SQLite reopen
    const reopened = handle.reopen();
    const detail = await (await reopened.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(detail.board.pageBackground.mode).toBe("image");
    expect(detail.board.pageBackground.imageAssetKey).toBe(body.imageAssetKey);
  });

  it("applies Default Ink Adaptation across light↔dark color and background-image transitions while preserving custom accents and opaque notes", async () => {
    const handle = setup();
    const board = await createBoard(handle, "Ink Adaptation Spread");

    async function seedElement(kind: string, payload: Record<string, unknown>) {
      const res = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, payload }),
      });
      expect(res.status).toBe(201);
      return res.json();
    }

    const defaultDecor = await seedElement("decor", {
      kind: "sparkle",
      x: 10,
      y: 10,
      w: 68,
      h: 68,
      rotation: 0,
      color: "#231f1d",
    });
    const customDecor = await seedElement("decor", {
      kind: "heart",
      x: 90,
      y: 10,
      w: 64,
      h: 64,
      rotation: 0,
      color: "#c85a3a",
    });
    const defaultArrow = await seedElement("arrow", {
      x1: 0,
      y1: 0,
      x2: 120,
      y2: 40,
      style: "curved",
      flip: 1,
      color: "#231f1d",
      brush: "pen",
    });
    const customArrow = await seedElement("arrow", {
      x1: 0,
      y1: 50,
      x2: 120,
      y2: 90,
      style: "swoosh",
      flip: -1,
      color: "#5b5fc7",
      brush: "marker",
    });
    const defaultStroke = await seedElement("stroke", {
      points: [
        [0, 0],
        [40, 20],
      ],
      color: "#231f1d",
      brush: "pen",
    });
    const customStroke = await seedElement("stroke", {
      points: [
        [10, 10],
        [50, 30],
      ],
      color: "#4b7f66",
      brush: "highlighter",
    });
    const defaultSection = await seedElement("section", {
      x: 20,
      y: 100,
      w: 300,
      h: 200,
      label: "Mood",
      borderStyle: "sketch",
      borderColor: "#231f1d",
      labelStyle: "tape",
      labelFont: "hand",
      labelSizePt: 18,
      labelColor: "#231f1d",
    });
    const mixedSection = await seedElement("section", {
      x: 340,
      y: 100,
      w: 300,
      h: 200,
      label: "Accent",
      borderStyle: "dashed",
      borderColor: "#231f1d",
      labelStyle: "underline",
      labelFont: "serif",
      labelSizePt: 20,
      labelColor: "#b4832c",
    });
    const transparentDefaultNote = await seedElement("note", {
      x: 50,
      y: 340,
      w: 220,
      h: 120,
      rotation: 0,
      text: "Margin headline",
      font: "serif",
      fontSizePt: 24,
      textColor: "#231f1d",
      bgColor: "transparent",
    });
    const transparentCustomNote = await seedElement("note", {
      x: 300,
      y: 340,
      w: 220,
      h: 120,
      rotation: 0,
      text: "Rose headline",
      font: "italic",
      fontSizePt: 20,
      textColor: "#c44b82",
      bgColor: "transparent",
    });
    const opaqueCardNote = await seedElement("note", {
      x: 550,
      y: 340,
      w: 220,
      h: 120,
      rotation: 0,
      text: "Sticky yellow card",
      font: "hand",
      fontSizePt: 18,
      textColor: "#231f1d",
      bgColor: "#fef3c7",
    });

    // 1. Light (#f6f1e7) -> Dark (#1a1715): default dark ink flips to #f4efe6
    const toDarkRes = await handle.app.request(`/api/v1/boards/${board.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pageBackground: { mode: "color", color: "#1a1715" } }),
    });
    expect(toDarkRes.status).toBe(200);
    const toDark = await toDarkRes.json();
    expect(toDark.inkAdapted).toBe(true);

    const byId = (elements: Array<{ id: string; payload: Record<string, unknown> }>, id: string) =>
      elements.find((e) => e.id === id)?.payload;

    expect(byId(toDark.elements, defaultDecor.id)?.color).toBe("#f4efe6");
    expect(byId(toDark.elements, customDecor.id)?.color).toBe("#c85a3a");
    expect(byId(toDark.elements, defaultArrow.id)?.color).toBe("#f4efe6");
    expect(byId(toDark.elements, customArrow.id)?.color).toBe("#5b5fc7");
    expect(byId(toDark.elements, defaultStroke.id)?.color).toBe("#f4efe6");
    expect(byId(toDark.elements, customStroke.id)?.color).toBe("#4b7f66");
    expect(byId(toDark.elements, defaultSection.id)?.borderColor).toBe("#f4efe6");
    expect(byId(toDark.elements, defaultSection.id)?.labelColor).toBe("#f4efe6");
    expect(byId(toDark.elements, mixedSection.id)?.borderColor).toBe("#f4efe6");
    expect(byId(toDark.elements, mixedSection.id)?.labelColor).toBe("#b4832c");
    expect(byId(toDark.elements, transparentDefaultNote.id)?.textColor).toBe("#f4efe6");
    expect(byId(toDark.elements, transparentCustomNote.id)?.textColor).toBe("#c44b82");
    expect(byId(toDark.elements, opaqueCardNote.id)?.textColor).toBe("#231f1d");

    // Verify adapted colors persisted in SQLite across reopen
    const reopened = handle.reopen();
    const afterReopen = await (await reopened.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(byId(afterReopen.elements, defaultDecor.id)?.color).toBe("#f4efe6");
    expect(byId(afterReopen.elements, transparentDefaultNote.id)?.textColor).toBe("#f4efe6");
    expect(byId(afterReopen.elements, opaqueCardNote.id)?.textColor).toBe("#231f1d");

    // 2. Dark (#1a1715) -> Dark (#131826): same polarity, no adaptation
    const darkToDarkRes = await reopened.app.request(`/api/v1/boards/${board.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pageBackground: { mode: "color", color: "#131826" } }),
    });
    const darkToDark = await darkToDarkRes.json();
    expect(darkToDark.inkAdapted).toBe(false);
    expect(byId(darkToDark.elements, defaultDecor.id)?.color).toBe("#f4efe6");

    // 3. Dark (#131826) -> Light (#f6f1e7): default light ink flips back to #231f1d
    const toLightRes = await reopened.app.request(`/api/v1/boards/${board.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pageBackground: { mode: "color", color: "#f6f1e7" } }),
    });
    const toLight = await toLightRes.json();
    expect(toLight.inkAdapted).toBe(true);
    expect(byId(toLight.elements, defaultDecor.id)?.color).toBe("#231f1d");
    expect(byId(toLight.elements, defaultArrow.id)?.color).toBe("#231f1d");
    expect(byId(toLight.elements, defaultStroke.id)?.color).toBe("#231f1d");
    expect(byId(toLight.elements, defaultSection.id)?.borderColor).toBe("#231f1d");
    expect(byId(toLight.elements, defaultSection.id)?.labelColor).toBe("#231f1d");
    expect(byId(toLight.elements, mixedSection.id)?.borderColor).toBe("#231f1d");
    expect(byId(toLight.elements, mixedSection.id)?.labelColor).toBe("#b4832c");
    expect(byId(toLight.elements, transparentDefaultNote.id)?.textColor).toBe("#231f1d");
    expect(byId(toLight.elements, opaqueCardNote.id)?.textColor).toBe("#231f1d");

    // 4. Light (#f6f1e7) -> Uploaded background image (dark polarity): flips to #f4efe6
    const bgForm = new FormData();
    bgForm.append("file", new File([TINY_PNG_BYTES], "dark-backdrop.png", { type: "image/png" }));
    const uploadBgRes = await reopened.app.request(`/api/v1/boards/${board.id}/background-image`, {
      method: "POST",
      body: bgForm,
    });
    expect(uploadBgRes.status).toBe(200);
    const uploadBg = await uploadBgRes.json();
    expect(uploadBg.inkAdapted).toBe(true);
    expect(byId(uploadBg.elements, defaultDecor.id)?.color).toBe("#f4efe6");
    expect(byId(uploadBg.elements, transparentDefaultNote.id)?.textColor).toBe("#f4efe6");
    expect(byId(uploadBg.elements, customDecor.id)?.color).toBe("#c85a3a");

    // 5. Removing background image (returning to light #f6f1e7): flips back to #231f1d
    const removeBgRes = await reopened.app.request(`/api/v1/boards/${board.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pageBackground: { mode: "color", imageAssetKey: null },
      }),
    });
    const removeBg = await removeBgRes.json();
    expect(removeBg.inkAdapted).toBe(true);
    expect(byId(removeBg.elements, defaultDecor.id)?.color).toBe("#231f1d");
    expect(byId(removeBg.elements, transparentDefaultNote.id)?.textColor).toBe("#231f1d");
  });
});
