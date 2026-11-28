import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import { createTestApp, type TestAppHandle } from "../helpers/testApp";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function makePngBytes(width = 640, height = 420): Promise<Uint8Array<ArrayBuffer>> {
  const buf = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 200, g: 90, b: 58, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
  return Uint8Array.from(buf);
}

async function makeGifBytes(width = 120, height = 90): Promise<Uint8Array<ArrayBuffer>> {
  const buf = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 75, g: 127, b: 102, alpha: 1 },
    },
  })
    .gif()
    .toBuffer();
  return Uint8Array.from(buf);
}

describe("Library HTTP API (/api/v1/library)", () => {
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

  it("uploads images and GIFs, stores originals + generated .webp thumbnails, and returns relative media URLs", async () => {
    const { app } = setup();

    const pngBytes = await makePngBytes(800, 600);
    const gifBytes = await makeGifBytes(120, 90);

    const form = new FormData();
    form.append("file", new File([pngBytes], "autumn-leaves.png", { type: "image/png" }));
    form.append("file", new File([gifBytes], "sparkle-loop.gif", { type: "image/gif" }));
    form.append("tags", "autumn, editorial");

    const uploadRes = await app.request("/api/v1/library/upload", {
      method: "POST",
      body: form,
    });
    expect(uploadRes.status).toBe(201);

    const body = await uploadRes.json();
    expect(body.items).toHaveLength(2);
    expect(body.item.id).toBe(body.items[0].id);

    const [pngItem, gifItem] = body.items;
    expect(pngItem.id).toMatch(UUID_REGEX);
    expect(pngItem.type).toBe("image");
    expect(pngItem.title).toBe("autumn-leaves");
    expect(pngItem.width).toBe(800);
    expect(pngItem.height).toBe(600);
    expect(pngItem.mimeType).toBe("image/png");
    expect(pngItem.tags).toEqual(["autumn", "editorial"]);
    expect(pngItem.boardUsageCount).toBe(0);
    expect(pngItem.originalKey).toMatch(/^originals\/[0-9a-f-]+\.png$/);
    expect(pngItem.thumbKey).toMatch(/^thumbs\/[0-9a-f-]+\.webp$/);
    expect(pngItem.originalUrl).toBe(`/api/v1/media/${pngItem.originalKey}`);
    expect(pngItem.thumbUrl).toBe(`/api/v1/media/${pngItem.thumbKey}`);
    expect(pngItem.originalUrl).not.toContain("localhost");

    // Verify original bytes are served intact
    const origRes = await app.request(pngItem.originalUrl);
    expect(origRes.status).toBe(200);
    expect(origRes.headers.get("content-type")).toBe("image/png");
    const servedOrig = new Uint8Array(await origRes.arrayBuffer());
    expect(servedOrig.byteLength).toBe(pngBytes.byteLength);

    // Verify generated thumbnail is a real resized WebP image
    const thumbRes = await app.request(pngItem.thumbUrl);
    expect(thumbRes.status).toBe(200);
    expect(thumbRes.headers.get("content-type")).toBe("image/webp");
    const thumbBuf = Buffer.from(await thumbRes.arrayBuffer());
    expect(thumbBuf.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(thumbBuf.subarray(8, 12).toString("ascii")).toBe("WEBP");
    const thumbMeta = await sharp(thumbBuf).metadata();
    expect(thumbMeta.format).toBe("webp");
    expect(thumbMeta.width).toBeLessThanOrEqual(480);

    // Verify GIF also gets a .webp thumbnail while keeping original .gif
    expect(gifItem.type).toBe("image");
    expect(gifItem.title).toBe("sparkle-loop");
    expect(gifItem.originalKey).toMatch(/^originals\/[0-9a-f-]+\.gif$/);
    expect(gifItem.thumbKey).toMatch(/^thumbs\/[0-9a-f-]+\.webp$/);
    const gifThumbRes = await app.request(gifItem.thumbUrl);
    expect(gifThumbRes.status).toBe(200);
    expect(gifThumbRes.headers.get("content-type")).toBe("image/webp");
  });

  it("uploads short videos and .txt/.md notes with readable content and rejects unsupported/empty uploads", async () => {
    const { app } = setup();

    // Upload a short video clip
    const mp4Bytes = Uint8Array.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
    const videoForm = new FormData();
    videoForm.append("file", new File([mp4Bytes], "rain-loop.mp4", { type: "video/mp4" }));
    const videoRes = await app.request("/api/v1/library/upload", {
      method: "POST",
      body: videoForm,
    });
    expect(videoRes.status).toBe(201);
    const videoBody = await videoRes.json();
    expect(videoBody.item.type).toBe("video");
    expect(videoBody.item.title).toBe("rain-loop");
    expect(videoBody.item.thumbKey).toBeNull();
    expect(videoBody.item.thumbUrl).toBeNull();
    expect(videoBody.item.originalKey).toMatch(/^originals\/[0-9a-f-]+\.mp4$/);
    const servedVideo = await app.request(videoBody.item.originalUrl);
    expect(servedVideo.status).toBe(200);
    expect(servedVideo.headers.get("content-type")).toBe("video/mp4");

    // Upload .md and .txt note files
    const mdContent = "# Kyoto Paper Notes\nWarm textured handmade washi paper.";
    const txtContent = "Color palette ideas: terracotta, sage, ink.";
    const notesForm = new FormData();
    notesForm.append("files", new File([mdContent], "kyoto-notes.md", { type: "text/markdown" }));
    notesForm.append("files", new File([txtContent], "palette-ideas.txt", { type: "text/plain" }));
    const notesRes = await app.request("/api/v1/library/upload", {
      method: "POST",
      body: notesForm,
    });
    expect(notesRes.status).toBe(201);
    const notesBody = await notesRes.json();
    expect(notesBody.items).toHaveLength(2);

    const [mdItem, txtItem] = notesBody.items;
    expect(mdItem.type).toBe("note");
    expect(mdItem.title).toBe("kyoto-notes");
    expect(mdItem.content).toBe(mdContent);
    expect(mdItem.thumbUrl).toBeNull();
    expect(txtItem.type).toBe("note");
    expect(txtItem.title).toBe("palette-ideas");
    expect(txtItem.content).toBe(txtContent);

    // Reject empty multipart upload
    const emptyForm = new FormData();
    const emptyRes = await app.request("/api/v1/library/upload", {
      method: "POST",
      body: emptyForm,
    });
    expect(emptyRes.status).toBe(400);

    // Reject unsupported binary file type
    const badForm = new FormData();
    badForm.append(
      "file",
      new File([Uint8Array.from([0x4d, 0x5a])], "malware.exe", { type: "application/x-msdownload" }),
    );
    const badRes = await app.request("/api/v1/library/upload", {
      method: "POST",
      body: badForm,
    });
    expect(badRes.status).toBe(400);
  });

  it("supports paginated listing, search across title/tags/content, tag chip filtering, updatedSince, and distinct boardUsageCount", async () => {
    const { app, db } = setup();

    const uploadNote = async (filename: string, content: string, tags: string) => {
      const form = new FormData();
      form.append("file", new File([content], filename, { type: "text/plain" }));
      form.append("tags", tags);
      const res = await app.request("/api/v1/library/upload", { method: "POST", body: form });
      expect(res.status).toBe(201);
      return (await res.json()).item;
    };

    const item1 = await uploadNote("terracotta-study.txt", "Warm clay pigments", "ceramics, warm");
    // Ensure strictly increasing timestamps for deterministic ordering and updatedSince test
    await new Promise((r) => setTimeout(r, 10));
    const item2 = await uploadNote("kyoto-shrine.txt", "Mossy stone lanterns in rain", "travel, warm");
    await new Promise((r) => setTimeout(r, 10));
    const item3 = await uploadNote("type-specimen.txt", "Editorial serif pairings", "typography");

    // Create two Boards and place item2 on BOTH (twice on boardA, once on boardB => distinct board count = 2)
    const boardARes = await app.request("/api/v1/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Board A" }),
    });
    const boardA = await boardARes.json();
    const boardBRes = await app.request("/api/v1/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Board B" }),
    });
    const boardB = await boardBRes.json();

    const now = new Date().toISOString();
    const insertPlacement = db.prepare(
      `INSERT INTO placements (id, board_id, library_item_id, x, y, w, h, created_at, updated_at)
       VALUES (?, ?, ?, 10, 10, 200, 200, ?, ?)`,
    );
    insertPlacement.run("11111111-1111-4111-8111-111111111111", boardA.id, item2.id, now, now);
    insertPlacement.run("22222222-2222-4222-8222-222222222222", boardA.id, item2.id, now, now);
    insertPlacement.run("33333333-3333-4333-8333-333333333333", boardB.id, item2.id, now, now);

    // Cursor pagination: limit=2 -> page 1 has 2 items + nextCursor, page 2 has 1 item + null cursor
    const page1Res = await app.request("/api/v1/library?limit=2");
    expect(page1Res.status).toBe(200);
    const page1 = await page1Res.json();
    expect(page1.total).toBe(3);
    expect(page1.items).toHaveLength(2);
    expect(page1.items.map((i: { id: string }) => i.id)).toEqual([item3.id, item2.id]);
    expect(page1.nextCursor).toBeTruthy();
    expect(page1.tags).toEqual(
      expect.arrayContaining([
        { name: "warm", count: 2 },
        { name: "ceramics", count: 1 },
        { name: "travel", count: 1 },
        { name: "typography", count: 1 },
      ]),
    );

    // Distinct board count verified
    const listedItem2 = page1.items.find((i: { id: string }) => i.id === item2.id);
    expect(listedItem2.boardUsageCount).toBe(2);

    const page2Res = await app.request(
      `/api/v1/library?limit=2&cursor=${encodeURIComponent(page1.nextCursor)}`,
    );
    expect(page2Res.status).toBe(200);
    const page2 = await page2Res.json();
    expect(page2.items.map((i: { id: string }) => i.id)).toEqual([item1.id]);
    expect(page2.nextCursor).toBeNull();

    // Invalid cursor returns 400
    const badCursorRes = await app.request("/api/v1/library?cursor=not-valid-base64");
    expect(badCursorRes.status).toBe(400);

    // Search by title
    const byTitle = await (await app.request("/api/v1/library?q=kyoto")).json();
    expect(byTitle.items.map((i: { id: string }) => i.id)).toEqual([item2.id]);

    // Search by tag
    const byTagSearch = await (await app.request("/api/v1/library?q=ceramics")).json();
    expect(byTagSearch.items.map((i: { id: string }) => i.id)).toEqual([item1.id]);

    // Search by note content
    const byContent = await (await app.request("/api/v1/library?q=serif")).json();
    expect(byContent.items.map((i: { id: string }) => i.id)).toEqual([item3.id]);

    // Tag chip filter (case-insensitive, supports optional # prefix)
    const tagFiltered = await (await app.request("/api/v1/library?tag=WARM")).json();
    expect(tagFiltered.items.map((i: { id: string }) => i.id)).toEqual([item2.id, item1.id]);

    // updatedSince incremental filter
    const sinceRes = await app.request(
      `/api/v1/library?updatedSince=${encodeURIComponent(item1.updatedAt)}`,
    );
    expect(sinceRes.status).toBe(200);
    const sinceBody = await sinceRes.json();
    expect(sinceBody.items.map((i: { id: string }) => i.id)).toEqual([item3.id, item2.id]);
  });

  it("updates shared metadata via PATCH and removes DB record, Placements, and MediaStore files on DELETE", async () => {
    const handle = setup();
    const pngBytes = await makePngBytes(600, 400);

    const form = new FormData();
    form.append("file", new File([pngBytes], "vase-photo.png", { type: "image/png" }));
    form.append("tags", "old-tag");
    const uploadRes = await handle.app.request("/api/v1/library/upload", {
      method: "POST",
      body: form,
    });
    const { item } = await uploadRes.json();

    // Edit title, tags, and sourceUrl
    const patchRes = await handle.app.request(`/api/v1/library/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Handmade Terracotta Vase",
        tags: ["ceramics", "studio"],
        sourceUrl: "https://example.com/vase",
      }),
    });
    expect(patchRes.status).toBe(200);
    const updated = await patchRes.json();
    expect(updated.title).toBe("Handmade Terracotta Vase");
    expect(updated.tags).toEqual(["ceramics", "studio"]);
    expect(updated.sourceUrl).toBe("https://example.com/vase");

    // Verify invalid URL rejected with 400 and missing id returns 404
    const badPatch = await handle.app.request(`/api/v1/library/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sourceUrl: "not-a-url" }),
    });
    expect(badPatch.status).toBe(400);

    const missingPatch = await handle.app.request(
      "/api/v1/library/00000000-0000-0000-0000-000000000000",
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Nope" }),
      },
    );
    expect(missingPatch.status).toBe(404);

    // Reopen DB to confirm persistence and old-tag pruning
    const reopened = handle.reopen();
    const listAfterReopen = await (await reopened.app.request("/api/v1/library")).json();
    expect(listAfterReopen.items[0].title).toBe("Handmade Terracotta Vase");
    expect(listAfterReopen.items[0].sourceUrl).toBe("https://example.com/vase");
    expect(listAfterReopen.tags.map((t: { name: string }) => t.name)).toEqual(["ceramics", "studio"]);

    // Attach a placement on a board to confirm cascade delete
    const boardRes = await reopened.app.request("/api/v1/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Cascade Board" }),
    });
    const board = await boardRes.json();
    const now = new Date().toISOString();
    reopened.db
      .prepare(
        `INSERT INTO placements (id, board_id, library_item_id, x, y, w, h, created_at, updated_at)
         VALUES (?, ?, ?, 0, 0, 100, 100, ?, ?)`,
      )
      .run("44444444-4444-4444-8444-444444444444", board.id, item.id, now, now);

    // Delete item -> DB record, placements, unused tags, AND MediaStore original + thumb files are removed
    const delRes = await reopened.app.request(`/api/v1/library/${item.id}`, {
      method: "DELETE",
    });
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ deleted: true, id: item.id });

    // Media files cleaned up from MediaStore
    expect((await reopened.app.request(item.originalUrl)).status).toBe(404);
    expect((await reopened.app.request(item.thumbUrl)).status).toBe(404);

    // Placement cascaded away
    const boardDetail = await (await reopened.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(boardDetail.placements).toEqual([]);

    // Library is empty and tags pruned
    const listAfterDelete = await (await reopened.app.request("/api/v1/library")).json();
    expect(listAfterDelete.items).toEqual([]);
    expect(listAfterDelete.tags).toEqual([]);

    // Deleting again returns 404
    const delAgain = await reopened.app.request(`/api/v1/library/${item.id}`, {
      method: "DELETE",
    });
    expect(delAgain.status).toBe(404);
  });
});
