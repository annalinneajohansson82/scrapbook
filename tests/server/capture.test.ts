import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import type { Fetcher } from "../../server/app";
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

async function makeGifBytes(width = 160, height = 120): Promise<Uint8Array<ArrayBuffer>> {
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

function createRouteFetcher(
  routes: Record<string, () => Response | Promise<Response>>,
): { fetcher: Fetcher; calls: string[] } {
  const calls: string[] = [];
  const fetcher: Fetcher = async (input) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    calls.push(url);
    const handler = routes[url];
    if (!handler) {
      return new Response("Not Found", { status: 404 });
    }
    return handler();
  };
  return { fetcher, calls };
}

describe("Capture, Anti-Link-Rot & Bookmarklet HTTP API", () => {
  const handles: TestAppHandle[] = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.cleanup();
    }
  });

  function setup(fetcher?: Fetcher) {
    const handle = createTestApp({ fetcher });
    handles.push(handle);
    return handle;
  }

  it("downloads image and GIF URLs locally into MediaStore (original + .webp thumbnail) to prevent link rot", async () => {
    const pngBytes = await makePngBytes(720, 480);
    const gifBytes = await makeGifBytes(160, 120);

    const pngUrl = "https://cdn.example.test/media/serve?id=42";
    const gifUrl = "https://assets.example.test/loops/sunset-waves.gif";

    const { fetcher, calls } = createRouteFetcher({
      [pngUrl]: () =>
        new Response(pngBytes, {
          status: 200,
          headers: { "Content-Type": "image/png" },
        }),
      [gifUrl]: () =>
        new Response(gifBytes, {
          status: 200,
          headers: { "Content-Type": "application/octet-stream" },
        }),
    });

    const handle = setup(fetcher);

    // 1) Image detected by Content-Type (even without file extension in URL)
    const pngRes = await handle.app.request("/api/v1/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: pngUrl,
        title: "Studio Pottery",
        tags: ["ceramics", "warm"],
      }),
    });
    expect(pngRes.status).toBe(201);
    const pngBody = await pngRes.json();
    expect(pngBody.item.id).toMatch(UUID_REGEX);
    expect(pngBody.item.type).toBe("image");
    expect(pngBody.item.title).toBe("Studio Pottery");
    expect(pngBody.item.sourceUrl).toBe(pngUrl);
    expect(pngBody.item.tags).toEqual(["ceramics", "warm"]);
    expect(pngBody.item.width).toBe(720);
    expect(pngBody.item.height).toBe(480);
    expect(pngBody.item.originalKey).toMatch(/^originals\/[0-9a-f-]+\.png$/);
    expect(pngBody.item.thumbKey).toMatch(/^thumbs\/[0-9a-f-]+\.webp$/);
    expect(pngBody.item.originalUrl).toBe(`/api/v1/media/${pngBody.item.originalKey}`);
    expect(pngBody.item.thumbUrl).toBe(`/api/v1/media/${pngBody.item.thumbKey}`);
    expect(calls).toContain(pngUrl);

    // Original and thumbnail are served locally from MediaStore
    const origRes = await handle.app.request(pngBody.item.originalUrl);
    expect(origRes.status).toBe(200);
    expect((await origRes.arrayBuffer()).byteLength).toBe(pngBytes.byteLength);

    const thumbRes = await handle.app.request(pngBody.item.thumbUrl);
    expect(thumbRes.status).toBe(200);
    expect(thumbRes.headers.get("content-type")).toBe("image/webp");
    const thumbMeta = await sharp(Buffer.from(await thumbRes.arrayBuffer())).metadata();
    expect(thumbMeta.format).toBe("webp");
    expect(thumbMeta.width).toBeLessThanOrEqual(480);

    // 2) GIF detected by URL extension even if server sends octet-stream
    const gifRes = await handle.app.request("/api/v1/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: gifUrl }),
    });
    expect(gifRes.status).toBe(201);
    const gifBody = await gifRes.json();
    expect(gifBody.item.type).toBe("image");
    expect(gifBody.item.title).toBe("sunset-waves");
    expect(gifBody.item.sourceUrl).toBe(gifUrl);
    expect(gifBody.item.originalKey).toMatch(/^originals\/[0-9a-f-]+\.gif$/);
    expect(gifBody.item.thumbKey).toMatch(/^thumbs\/[0-9a-f-]+\.webp$/);

    const gifThumb = await handle.app.request(gifBody.item.thumbUrl);
    expect(gifThumb.status).toBe(200);
    expect(gifThumb.headers.get("content-type")).toBe("image/webp");
  });

  it("scrapes webpage HTML metadata (og:title, <title>, relative og:image/twitter:image/favicon), caches thumbnails locally, and falls back gracefully on failures", async () => {
    const heroPng = await makePngBytes(600, 320);
    const twitterPng = await makePngBytes(400, 240);
    const faviconPng = await makePngBytes(64, 64);

    const ogPageUrl = "https://journal.example.test/articles/washi-paper";
    const ogImgUrl = "https://journal.example.test/images/washi-hero.png";

    const twitterPageUrl = "https://notes.example.test/posts/ink-study";
    const brokenOgImgUrl = "https://notes.example.test/broken-og.png";
    const twitterImgUrl = "https://notes.example.test/assets/ink-card.png";

    const faviconPageUrl = "https://minimal.example.test/about";
    const faviconUrl = "https://minimal.example.test/favicon.png";

    const offlinePageUrl = "https://offline.example.test/unavailable-guide";

    const { fetcher } = createRouteFetcher({
      [ogPageUrl]: () =>
        new Response(
          `<!doctype html><html><head>
            <title>Fallback Title</title>
            <meta property="og:title" content="Washi &amp; Ink Craft" />
            <meta content="../images/washi-hero.png" property="og:image" />
          </head><body>Hello</body></html>`,
          { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } },
        ),
      [ogImgUrl]: () =>
        new Response(heroPng, { status: 200, headers: { "Content-Type": "image/png" } }),

      [twitterPageUrl]: () =>
        new Response(
          `<!doctype html><html><head>
            <title>Sumi Ink &amp; Brush Study</title>
            <meta property="og:image" content="/broken-og.png" />
            <meta name="twitter:image" content="/assets/ink-card.png" />
          </head></html>`,
          { status: 200, headers: { "Content-Type": "text/html" } },
        ),
      [brokenOgImgUrl]: () => new Response("Gone", { status: 410 }),
      [twitterImgUrl]: () =>
        new Response(twitterPng, { status: 200, headers: { "Content-Type": "image/png" } }),

      [faviconPageUrl]: () =>
        new Response(
          `<!doctype html><html><head>
            <title>Minimal Studio</title>
            <link rel="icon" href="/favicon.png" />
          </head></html>`,
          { status: 200, headers: { "Content-Type": "text/html" } },
        ),
      [faviconUrl]: () =>
        new Response(faviconPng, { status: 200, headers: { "Content-Type": "image/png" } }),

      [offlinePageUrl]: () => {
        throw new Error("ECONNREFUSED");
      },
    });

    const handle = setup(fetcher);

    // 1) Webpage with og:title + relative og:image (content before property attribute)
    const ogRes = await handle.app.request("/api/v1/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: ogPageUrl, tags: ["paper"] }),
    });
    expect(ogRes.status).toBe(201);
    const ogBody = await ogRes.json();
    expect(ogBody.item.type).toBe("bookmark");
    expect(ogBody.item.title).toBe("Washi & Ink Craft");
    expect(ogBody.item.sourceUrl).toBe(ogPageUrl);
    expect(ogBody.item.tags).toEqual(["paper"]);
    expect(ogBody.item.thumbKey).toMatch(/^thumbs\/[0-9a-f-]+\.webp$/);
    expect(ogBody.item.thumbUrl).toBe(`/api/v1/media/${ogBody.item.thumbKey}`);
    const ogThumbRes = await handle.app.request(ogBody.item.thumbUrl);
    expect(ogThumbRes.status).toBe(200);
    expect(ogThumbRes.headers.get("content-type")).toBe("image/webp");

    // 2) Webpage falling back from broken og:image to twitter:image + <title>
    const twRes = await handle.app.request("/api/v1/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: twitterPageUrl }),
    });
    expect(twRes.status).toBe(201);
    const twBody = await twRes.json();
    expect(twBody.item.type).toBe("bookmark");
    expect(twBody.item.title).toBe("Sumi Ink & Brush Study");
    expect(twBody.item.thumbKey).toMatch(/^thumbs\/[0-9a-f-]+\.webp$/);

    // 3) Webpage falling back to favicon when no og:image / twitter:image exist
    const favRes = await handle.app.request("/api/v1/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: faviconPageUrl }),
    });
    expect(favRes.status).toBe(201);
    const favBody = await favRes.json();
    expect(favBody.item.type).toBe("bookmark");
    expect(favBody.item.title).toBe("Minimal Studio");
    expect(favBody.item.thumbKey).toMatch(/^thumbs\/[0-9a-f-]+\.webp$/);

    // 4) Unreachable webpage gracefully creates bookmark with fallback title and null thumbnail
    const offlineRes = await handle.app.request("/api/v1/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: offlinePageUrl }),
    });
    expect(offlineRes.status).toBe(201);
    const offlineBody = await offlineRes.json();
    expect(offlineBody.item.type).toBe("bookmark");
    expect(offlineBody.item.title).toBe("unavailable-guide");
    expect(offlineBody.item.sourceUrl).toBe(offlinePageUrl);
    expect(offlineBody.item.thumbKey).toBeNull();
    expect(offlineBody.item.thumbUrl).toBeNull();
  });

  it("captures plain text as a note Library Item, validates invalid payloads, and serves CORS headers + OPTIONS preflight for browser bookmarklets", async () => {
    const handle = setup();

    // OPTIONS preflight from an arbitrary HTTPS origin (including Chrome Private Network Access header)
    const preflight = await handle.app.request("/api/v1/capture", {
      method: "OPTIONS",
      headers: {
        Origin: "https://editorial-site.example",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type",
        "Access-Control-Request-Private-Network": "true",
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe("*");
    expect(preflight.headers.get("access-control-allow-methods")).toContain("POST");
    expect(preflight.headers.get("access-control-allow-headers")?.toLowerCase()).toContain(
      "content-type",
    );
    expect(preflight.headers.get("access-control-allow-private-network")).toBe("true");

    // Plain text capture creates a note Library Item and includes CORS header
    const noteRes = await handle.app.request("/api/v1/capture", {
      method: "POST",
      headers: {
        Origin: "https://editorial-site.example",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: "Warm cotton rag paper\nTry pairing with burnt sienna ink.",
        tags: ["palette", "paper"],
      }),
    });
    expect(noteRes.status).toBe(201);
    expect(noteRes.headers.get("access-control-allow-origin")).toBe("*");
    const noteBody = await noteRes.json();
    expect(noteBody.item.type).toBe("note");
    expect(noteBody.item.title).toBe("Warm cotton rag paper");
    expect(noteBody.item.content).toBe(
      "Warm cotton rag paper\nTry pairing with burnt sienna ink.",
    );
    expect(noteBody.item.tags).toEqual(["palette", "paper"]);

    // Rejects empty payload, whitespace-only text, and non-http(s) URLs (still with CORS header)
    const emptyRes = await handle.app.request("/api/v1/capture", {
      method: "POST",
      headers: { Origin: "https://editorial-site.example", "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(emptyRes.status).toBe(400);
    expect(emptyRes.headers.get("access-control-allow-origin")).toBe("*");

    const blankTextRes = await handle.app.request("/api/v1/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "   \n  " }),
    });
    expect(blankTextRes.status).toBe(400);

    const jsUrlRes = await handle.app.request("/api/v1/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "javascript:alert(1)" }),
    });
    expect(jsUrlRes.status).toBe(400);
  });

  it("atomically creates Library Item + Board Placement when boardId is supplied on /capture and /library/upload, and rolls back on missing board", async () => {
    const pngBytes = await makePngBytes(500, 400);
    const imgUrl = "https://cdn.example.test/art/cobalt-bowl.png";
    const { fetcher } = createRouteFetcher({
      [imgUrl]: () =>
        new Response(pngBytes, { status: 200, headers: { "Content-Type": "image/png" } }),
    });

    const handle = setup(fetcher);

    // Create a board
    const boardRes = await handle.app.request("/api/v1/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Capture Spread" }),
    });
    expect(boardRes.status).toBe(201);
    const board = await boardRes.json();

    // 1) /api/v1/capture with valid boardId creates both Library Item & Placement
    const capRes = await handle.app.request("/api/v1/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: imgUrl,
        boardId: board.id,
        x: 220,
        y: 140,
        tags: ["cobalt"],
      }),
    });
    expect(capRes.status).toBe(201);
    const capBody = await capRes.json();
    expect(capBody.item.type).toBe("image");
    expect(capBody.item.boardUsageCount).toBe(1);
    expect(capBody.placement).toMatchObject({
      boardId: board.id,
      libraryItemId: capBody.item.id,
      x: 220,
      y: 140,
    });

    const detail = await (await handle.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(detail.placements).toHaveLength(1);
    expect(detail.placements[0].id).toBe(capBody.placement.id);

    // 2) /api/v1/capture with nonexistent boardId returns 404 and leaves Library untouched
    const missingBoardId = "00000000-0000-4000-8000-000000000099";
    const badCapRes = await handle.app.request("/api/v1/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: imgUrl,
        boardId: missingBoardId,
        x: 50,
        y: 60,
      }),
    });
    expect(badCapRes.status).toBe(404);

    // 3) /api/v1/library/upload with nonexistent boardId returns 404 and leaves Library untouched
    const form = new FormData();
    form.append("file", new File([pngBytes], "orphan-check.png", { type: "image/png" }));
    form.append("boardId", missingBoardId);
    form.append("x", "90");
    form.append("y", "100");
    const badUploadRes = await handle.app.request("/api/v1/library/upload", {
      method: "POST",
      body: form,
    });
    expect(badUploadRes.status).toBe(404);

    // Confirm only the 1 valid item exists in the Library
    const lib = await (await handle.app.request("/api/v1/library")).json();
    expect(lib.items).toHaveLength(1);
    expect(lib.items[0].id).toBe(capBody.item.id);
  });

  it("serves a ready-to-drag javascript: bookmarklet snippet from GET /api/v1/bookmarklet targeting the running server origin", async () => {
    const handle = setup();

    const res = await handle.app.request("http://127.0.0.1:3001/api/v1/bookmarklet");
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.origin).toBe("http://127.0.0.1:3001");
    expect(body.captureUrl).toBe("http://127.0.0.1:3001/api/v1/capture");
    expect(body.label).toBe("Save to Scrapbook");
    expect(body.code).toMatch(/^javascript:/);
    expect(body.code).toContain("http://127.0.0.1:3001/api/v1/capture");
    expect(body.code).toContain("location.href");
    expect(body.code).toContain("document.title");
    expect(body.code).toContain("Saved to Scrapbook");

    // Supports explicit origin query param (e.g. when served behind Vite proxy or LAN host)
    const customRes = await handle.app.request(
      "http://127.0.0.1:3001/api/v1/bookmarklet?origin=http://localhost:5173",
    );
    expect(customRes.status).toBe(200);
    const customBody = await customRes.json();
    expect(customBody.origin).toBe("http://localhost:5173");
    expect(customBody.captureUrl).toBe("http://localhost:5173/api/v1/capture");
    expect(customBody.code).toContain("http://localhost:5173/api/v1/capture");
  });

  it("supports creating a schema-compatible Board Note element via POST /api/v1/boards/:id/elements", async () => {
    const handle = setup();
    const board = await (
      await handle.app.request("/api/v1/boards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Paste Notes Board" }),
      })
    ).json();

    const createRes = await handle.app.request(`/api/v1/boards/${board.id}/elements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "note",
        payload: {
          x: 240,
          y: 180,
          w: 220,
          h: 150,
          rotation: 0,
          text: "Pasted journal thought",
          font: "hand",
          fontSizePt: 18,
          textColor: "#231f1d",
          bgColor: "#fef3c7",
        },
      }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    expect(created.id).toMatch(UUID_REGEX);
    expect(created.boardId).toBe(board.id);
    expect(created.kind).toBe("note");
    expect(created.z).toBe(1);
    expect(created.payload.text).toBe("Pasted journal thought");

    const detail = await (await handle.app.request(`/api/v1/boards/${board.id}`)).json();
    expect(detail.elements).toHaveLength(1);
    expect(detail.elements[0].id).toBe(created.id);

    const missingBoardRes = await handle.app.request(
      `/api/v1/boards/00000000-0000-4000-8000-000000000099/elements`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "note",
          payload: {
            x: 0,
            y: 0,
            w: 200,
            h: 140,
            text: "Nope",
            textColor: "#231f1d",
            bgColor: "#fef3c7",
          },
        }),
      },
    );
    expect(missingBoardRes.status).toBe(404);
  });
});
