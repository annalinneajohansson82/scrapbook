import { afterEach, describe, expect, it } from "vitest";
import {
  FONT_LIST,
  DARK_INK,
  LIGHT_INK,
} from "../../shared/tokens";
import {
  SectionBorderSchema,
  SectionLabelStyleSchema,
} from "../../shared/schemas";
import { createTestApp, type TestAppHandle } from "../helpers/testApp";

describe("Customizable Sections HTTP Seam (/api/v1/boards/:id/elements & /api/v1/elements/:id)", () => {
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

  async function createBoard(
    handle: TestAppHandle,
    name = "Journal Spread",
    pageBackground?: Record<string, unknown>,
  ) {
    const res = await handle.app.request("/api/v1/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, ...(pageBackground ? { pageBackground } : {}) }),
    });
    expect(res.status).toBe(201);
    return (await res.json()) as { id: string; name: string };
  }

  it("creates, reads on board detail, updates across all 7 border styles, 5 heading looks, 8 fonts, pt sizes, and colors, persists across reopen, and deletes without polluting the Library", async () => {
    const handle = setupApp();
    const board = await createBoard(handle, "Autumn Spread");

    const createRes = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "section",
        payload: {
          x: 80,
          y: 120,
          w: 440,
          h: 320,
          label: "Color Palette",
          borderStyle: "sketch",
          borderColor: DARK_INK,
          labelStyle: "tape",
          labelFont: "hand",
          labelSizePt: 18,
          labelColor: DARK_INK,
        },
      }),
    });

    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    expect(created.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(created.boardId).toBe(board.id);
    expect(created.kind).toBe("section");
    expect(created.payload).toEqual({
      x: 80,
      y: 120,
      w: 440,
      h: 320,
      label: "Color Palette",
      borderStyle: "sketch",
      borderColor: DARK_INK,
      labelStyle: "tape",
      labelFont: "hand",
      labelSizePt: 18,
      labelColor: DARK_INK,
    });

    // Sections stay board-local; Library remains empty
    const libRes = await handle.app.request("/api/v1/library");
    expect(libRes.status).toBe(200);
    const lib = await libRes.json();
    expect(lib.items).toEqual([]);
    expect(lib.total).toBe(0);

    // Cycle through all 7 border styles
    for (const borderStyle of SectionBorderSchema.options) {
      const patchRes = await handle.app.request(`/api/v1/elements/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload: { borderStyle } }),
      });
      expect(patchRes.status).toBe(200);
      const patched = await patchRes.json();
      expect(patched.payload.borderStyle).toBe(borderStyle);
    }

    // Cycle through all 5 heading looks
    for (const labelStyle of SectionLabelStyleSchema.options) {
      const patchRes = await handle.app.request(`/api/v1/elements/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload: { labelStyle } }),
      });
      expect(patchRes.status).toBe(200);
      const patched = await patchRes.json();
      expect(patched.payload.labelStyle).toBe(labelStyle);
    }

    // Cycle through all 8 journal fonts
    for (const font of FONT_LIST) {
      const patchRes = await handle.app.request(`/api/v1/elements/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload: { labelFont: font.id } }),
      });
      expect(patchRes.status).toBe(200);
      const patched = await patchRes.json();
      expect(patched.payload.labelFont).toBe(font.id);
    }

    // Patch geometry, heading, border/label styling, pt bounds, and light ink color
    const finalPatchRes = await handle.app.request(`/api/v1/elements/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        payload: {
          x: 150,
          y: 210,
          w: 520,
          h: 380,
          label: "Ceramics & Clay",
          borderStyle: "corners",
          borderColor: LIGHT_INK,
          labelStyle: "tab",
          labelFont: "serif",
          labelSizePt: 28,
          labelColor: LIGHT_INK,
        },
      }),
    });
    expect(finalPatchRes.status).toBe(200);

    // Reopen SQLite and confirm full persistence on GET /api/v1/boards/:id
    handle.reopen();
    const detailRes = await handle.app.request(`/api/v1/boards/${board.id}`);
    expect(detailRes.status).toBe(200);
    const detail = await detailRes.json();
    expect(detail.elements).toHaveLength(1);
    expect(detail.elements[0]).toMatchObject({
      id: created.id,
      kind: "section",
      payload: {
        x: 150,
        y: 210,
        w: 520,
        h: 380,
        label: "Ceramics & Clay",
        borderStyle: "corners",
        borderColor: LIGHT_INK,
        labelStyle: "tab",
        labelFont: "serif",
        labelSizePt: 28,
        labelColor: LIGHT_INK,
      },
    });

    // Delete cleanly
    const delRes = await handle.app.request(`/api/v1/elements/${created.id}`, {
      method: "DELETE",
    });
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ deleted: true, id: created.id });

    const afterDel = await (await handle.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(afterDel.elements).toEqual([]);
  });

  it("enforces schema validation for section border styles, heading looks, fonts, pt bounds (8–96), and dimensions", async () => {
    const handle = setupApp();
    const board = await createBoard(handle, "Validation Board");

    // Reject unknown borderStyle on POST
    const badBorderCreate = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "section",
        payload: {
          x: 0,
          y: 0,
          w: 300,
          h: 200,
          borderStyle: "neon",
          borderColor: DARK_INK,
          labelColor: DARK_INK,
        },
      }),
    });
    expect(badBorderCreate.status).toBe(400);

    // Reject non-positive dimensions on POST
    const badDims = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "section",
        payload: {
          x: 0,
          y: 0,
          w: 0,
          h: 200,
          borderColor: DARK_INK,
          labelColor: DARK_INK,
        },
      }),
    });
    expect(badDims.status).toBe(400);

    // Create a valid section relying on schema defaults
    const validRes = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "section",
        payload: {
          x: 40,
          y: 60,
          w: 360,
          h: 240,
          borderColor: DARK_INK,
          labelColor: DARK_INK,
        },
      }),
    });
    expect(validRes.status).toBe(201);
    const section = await validRes.json();
    expect(section.payload).toMatchObject({
      label: "Section",
      borderStyle: "sketch",
      labelStyle: "tape",
      labelFont: "hand",
      labelSizePt: 16,
    });

    // Reject invalid labelStyle, labelFont, labelSizePt < 8, labelSizePt > 96 on PATCH
    const invalidPatches = [
      { labelStyle: "ribbon" },
      { labelFont: "comic-sans" },
      { labelSizePt: 7 },
      { labelSizePt: 97 },
      { w: -10 },
      { h: 0 },
      { borderColor: "" },
      { labelColor: "" },
    ];

    for (const badPayload of invalidPatches) {
      const res = await handle.app.request(`/api/v1/elements/${section.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload: badPayload }),
      });
      expect(res.status).toBe(400);
    }

    // Boundary pt sizes 8 and 96 succeed
    for (const boundaryPt of [8, 96]) {
      const res = await handle.app.request(`/api/v1/elements/${section.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload: { labelSizePt: boundaryPt } }),
      });
      expect(res.status).toBe(200);
      expect((await res.json()).payload.labelSizePt).toBe(boundaryPt);
    }

    // Sections cannot be promoted to the Library
    const promoteRes = await handle.app.request(`/api/v1/elements/${section.id}/promote`, {
      method: "POST",
    });
    expect(promoteRes.status).toBe(400);
  });
});
