import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import type { Fetcher } from "../../server/app";
import { createTestApp, type TestAppHandle } from "../helpers/testApp";

async function makeImageBytes(
  format: "png" | "jpeg" | "gif" | "webp",
  width = 240,
  height = 180,
): Promise<Uint8Array<ArrayBuffer>> {
  const base = sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 196, g: 92, b: 64, alpha: 1 },
    },
  });
  const buf =
    format === "png"
      ? await base.png().toBuffer()
      : format === "jpeg"
        ? await base.jpeg().toBuffer()
        : format === "gif"
          ? await base.gif().toBuffer()
          : await base.webp().toBuffer();
  return Uint8Array.from(buf);
}

describe("Settings & Local Inbox Folder Sync HTTP API", () => {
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

  it("reads, validates, persists, and clears inboxFolderPath via GET/PATCH /api/v1/settings", async () => {
    const handle = setup();

    // Defaults to null when unset
    const initialRes = await handle.app.request("/api/v1/settings");
    expect(initialRes.status).toBe(200);
    expect(await initialRes.json()).toEqual({ inboxFolderPath: null });

    // Rejects non-existent path with 400
    const missingPath = path.join(handle.rootDir, "does-not-exist");
    const missingRes = await handle.app.request("/api/v1/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inboxFolderPath: missingPath }),
    });
    expect(missingRes.status).toBe(400);
    const missingBody = await missingRes.json();
    expect(missingBody.error).toMatch(/does not exist|not found/i);

    // Rejects regular file (not a directory) with 400
    const filePath = path.join(handle.rootDir, "not-a-dir.txt");
    fs.writeFileSync(filePath, "hello");
    const fileRes = await handle.app.request("/api/v1/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inboxFolderPath: filePath }),
    });
    expect(fileRes.status).toBe(400);
    const fileBody = await fileRes.json();
    expect(fileBody.error).toMatch(/not a directory/i);

    // Accepts an existing readable directory and persists across DB reopen
    const inboxDir = path.join(handle.rootDir, "my-inbox");
    fs.mkdirSync(inboxDir, { recursive: true });

    const saveRes = await handle.app.request("/api/v1/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inboxFolderPath: inboxDir }),
    });
    expect(saveRes.status).toBe(200);
    expect(await saveRes.json()).toEqual({ inboxFolderPath: inboxDir });

    // Persists after closing and reopening the SQLite database
    handle.reopen();
    const afterReopenRes = await handle.app.request("/api/v1/settings");
    expect(afterReopenRes.status).toBe(200);
    expect(await afterReopenRes.json()).toEqual({ inboxFolderPath: inboxDir });

    // Clears via empty string ""
    const clearEmptyRes = await handle.app.request("/api/v1/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inboxFolderPath: "   " }),
    });
    expect(clearEmptyRes.status).toBe(200);
    expect(await clearEmptyRes.json()).toEqual({ inboxFolderPath: null });

    // Save again and clear via null
    const saveAgainRes = await handle.app.request("/api/v1/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inboxFolderPath: inboxDir }),
    });
    expect(saveAgainRes.status).toBe(200);

    const clearNullRes = await handle.app.request("/api/v1/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inboxFolderPath: null }),
    });
    expect(clearNullRes.status).toBe(200);
    expect(await clearNullRes.json()).toEqual({ inboxFolderPath: null });

    const finalGetRes = await handle.app.request("/api/v1/settings");
    expect(finalGetRes.status).toBe(200);
    expect(await finalGetRes.json()).toEqual({ inboxFolderPath: null });
  });

  it("ingests images, GIFs, videos, and .txt/.md notes tagged 'inbox' and moves them to imported/", async () => {
    const handle = setup();

    // Unconfigured inbox returns 400
    const unconfiguredRes = await handle.app.request("/api/v1/inbox/sync", {
      method: "POST",
    });
    expect(unconfiguredRes.status).toBe(400);
    expect((await unconfiguredRes.json()).error).toMatch(/inbox folder/i);

    // Create and configure a real temporary inbox directory
    const inboxDir = path.join(handle.rootDir, "inbox");
    fs.mkdirSync(inboxDir, { recursive: true });
    const patchRes = await handle.app.request("/api/v1/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inboxFolderPath: inboxDir }),
    });
    expect(patchRes.status).toBe(200);

    // Drop image, GIF, video, .txt note, and .md note into the inbox
    fs.writeFileSync(path.join(inboxDir, "paper-texture.png"), await makeImageBytes("png", 320, 240));
    fs.writeFileSync(path.join(inboxDir, "wave-loop.gif"), await makeImageBytes("gif", 160, 120));
    fs.writeFileSync(
      path.join(inboxDir, "studio-clip.mp4"),
      Uint8Array.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]),
    );
    fs.writeFileSync(
      path.join(inboxDir, "kiln-notes.txt"),
      "Cone 6 reduction glaze ideas\nCheck iron oxide percentage.",
    );
    fs.writeFileSync(
      path.join(inboxDir, "palette-ideas.md"),
      "# Autumn Spread\n- Terracotta\n- Warm cream\n- Moss green",
    );

    const syncRes = await handle.app.request("/api/v1/inbox/sync", { method: "POST" });
    expect(syncRes.status).toBe(200);
    const body = await syncRes.json();

    expect(body.skipped).toEqual([]);
    expect(body.errors).toEqual([]);
    expect(body.imported).toHaveLength(5);

    const byTitle = new Map<string, (typeof body.imported)[number]>(
      body.imported.map((item: { title: string }) => [item.title, item]),
    );

    const pngItem = byTitle.get("paper-texture");
    expect(pngItem?.type).toBe("image");
    expect(pngItem?.tags).toEqual(["inbox"]);
    expect(pngItem?.originalKey).toMatch(/^originals\/[0-9a-f-]+\.png$/);
    expect(pngItem?.thumbKey).toMatch(/^thumbs\/[0-9a-f-]+\.webp$/);
    expect(pngItem?.width).toBe(320);
    expect(pngItem?.height).toBe(240);

    // Verify original and thumbnail are served via MediaStore
    const thumbRes = await handle.app.request(pngItem.thumbUrl);
    expect(thumbRes.status).toBe(200);
    expect(thumbRes.headers.get("content-type")).toBe("image/webp");

    const gifItem = byTitle.get("wave-loop");
    expect(gifItem?.type).toBe("image");
    expect(gifItem?.tags).toEqual(["inbox"]);
    expect(gifItem?.originalKey).toMatch(/^originals\/[0-9a-f-]+\.gif$/);
    expect(gifItem?.thumbKey).toMatch(/^thumbs\/[0-9a-f-]+\.webp$/);

    const videoItem = byTitle.get("studio-clip");
    expect(videoItem?.type).toBe("video");
    expect(videoItem?.tags).toEqual(["inbox"]);
    expect(videoItem?.originalKey).toMatch(/^originals\/[0-9a-f-]+\.mp4$/);

    const txtNote = byTitle.get("kiln-notes");
    expect(txtNote?.type).toBe("note");
    expect(txtNote?.tags).toEqual(["inbox"]);
    expect(txtNote?.content).toBe("Cone 6 reduction glaze ideas\nCheck iron oxide percentage.");

    const mdNote = byTitle.get("palette-ideas");
    expect(mdNote?.type).toBe("note");
    expect(mdNote?.tags).toEqual(["inbox"]);
    expect(mdNote?.content).toBe("# Autumn Spread\n- Terracotta\n- Warm cream\n- Moss green");

    // Verify all 5 files were moved out of inbox root and into <inbox>/imported/
    const remainingRootFiles = fs
      .readdirSync(inboxDir, { withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => e.name);
    expect(remainingRootFiles).toEqual([]);

    const importedFiles = fs.readdirSync(path.join(inboxDir, "imported")).sort();
    expect(importedFiles).toEqual([
      "kiln-notes.txt",
      "palette-ideas.md",
      "paper-texture.png",
      "studio-clip.mp4",
      "wave-loop.gif",
    ]);

    // Verify items are queryable via Library API with tag=inbox
    const libRes = await handle.app.request("/api/v1/library?tag=inbox");
    expect(libRes.status).toBe(200);
    const libBody = await libRes.json();
    expect(libBody.total).toBe(5);
  });

  it("routes .url, .webloc, and single-URL .txt/.md files through the Link-Scraper into bookmarks/images tagged 'inbox'", async () => {
    const thumbBytes = await makeImageBytes("png", 200, 150);
    const directImgBytes = await makeImageBytes("jpeg", 300, 220);

    const routes: Record<string, () => Response> = {
      "https://journal.example.test/botanical-prints": () =>
        new Response(
          `<!doctype html><html><head>
            <meta property="og:title" content="Botanical Press Archive" />
            <meta property="og:image" content="/cover.png" />
          </head></html>`,
          { status: 200, headers: { "Content-Type": "text/html" } },
        ),
      "https://journal.example.test/cover.png": () =>
        new Response(thumbBytes, { status: 200, headers: { "Content-Type": "image/png" } }),
      "https://design.example.test/editorial?a=1&b=2": () =>
        new Response(
          `<!doctype html><html><head>
            <title>Swiss Editorial Grids</title>
          </head></html>`,
          { status: 200, headers: { "Content-Type": "text/html" } },
        ),
      "https://gallery.example.test/ceramics": () =>
        new Response(
          `<!doctype html><html><head>
            <meta property="og:title" content="Woodfired Ceramics" />
          </head></html>`,
          { status: 200, headers: { "Content-Type": "text/html" } },
        ),
      "https://cdn.example.test/assets/linen-swatch.jpg": () =>
        new Response(directImgBytes, { status: 200, headers: { "Content-Type": "image/jpeg" } }),
    };

    const fetcher: Fetcher = async (input) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const handler = routes[url];
      return handler ? handler() : new Response("Not Found", { status: 404 });
    };

    const handle = setup(fetcher);
    const inboxDir = path.join(handle.rootDir, "link-inbox");
    fs.mkdirSync(inboxDir, { recursive: true });
    await handle.app.request("/api/v1/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inboxFolderPath: inboxDir }),
    });

    // 1. Windows .url shortcut
    fs.writeFileSync(
      path.join(inboxDir, "botanical.url"),
      "[InternetShortcut]\r\nURL=https://journal.example.test/botanical-prints\r\n",
    );

    // 2. Apple .webloc XML plist (with XML-escaped &amp;)
    fs.writeFileSync(
      path.join(inboxDir, "editorial.webloc"),
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>URL</key>
  <string>https://design.example.test/editorial?a=1&amp;b=2</string>
</dict>
</plist>`,
    );

    // 3. Single-URL .txt file (webpage)
    fs.writeFileSync(
      path.join(inboxDir, "ceramics-link.txt"),
      "  https://gallery.example.test/ceramics \n",
    );

    // 4. Single-URL .md file (direct image URL -> downloaded locally!)
    fs.writeFileSync(
      path.join(inboxDir, "swatch-link.md"),
      "https://cdn.example.test/assets/linen-swatch.jpg\n",
    );

    // 5. Multi-line .txt containing URLs + prose -> must stay a readable note, NOT a bookmark
    fs.writeFileSync(
      path.join(inboxDir, "reading-list.txt"),
      "Check later: https://gallery.example.test/ceramics\nAlso sketch borders.",
    );

    const syncRes = await handle.app.request("/api/v1/inbox/sync", { method: "POST" });
    expect(syncRes.status).toBe(200);
    const body = await syncRes.json();

    expect(body.skipped).toEqual([]);
    expect(body.errors).toEqual([]);
    expect(body.imported).toHaveLength(5);

    const bySource = new Map<string, (typeof body.imported)[number]>(
      body.imported
        .filter((i: { sourceUrl: string | null }) => i.sourceUrl)
        .map((i: { sourceUrl: string }) => [i.sourceUrl, i]),
    );

    const botanical = bySource.get("https://journal.example.test/botanical-prints");
    expect(botanical?.type).toBe("bookmark");
    expect(botanical?.title).toBe("Botanical Press Archive");
    expect(botanical?.thumbKey).toMatch(/^thumbs\/[0-9a-f-]+\.webp$/);
    expect(botanical?.tags).toEqual(["inbox"]);

    const editorial = bySource.get("https://design.example.test/editorial?a=1&b=2");
    expect(editorial?.type).toBe("bookmark");
    expect(editorial?.title).toBe("Swiss Editorial Grids");
    expect(editorial?.tags).toEqual(["inbox"]);

    const ceramics = bySource.get("https://gallery.example.test/ceramics");
    expect(ceramics?.type).toBe("bookmark");
    expect(ceramics?.title).toBe("Woodfired Ceramics");
    expect(ceramics?.tags).toEqual(["inbox"]);

    const linen = bySource.get("https://cdn.example.test/assets/linen-swatch.jpg");
    expect(linen?.type).toBe("image");
    expect(linen?.originalKey).toMatch(/^originals\/[0-9a-f-]+\.jpg$/);
    expect(linen?.thumbKey).toMatch(/^thumbs\/[0-9a-f-]+\.webp$/);
    expect(linen?.tags).toEqual(["inbox"]);

    const readingList = body.imported.find((i: { title: string }) => i.title === "reading-list");
    expect(readingList?.type).toBe("note");
    expect(readingList?.content).toContain("Check later: https://gallery.example.test/ceramics");
    expect(readingList?.tags).toEqual(["inbox"]);

    // All 5 files moved to imported/
    expect(fs.readdirSync(path.join(inboxDir, "imported")).sort()).toEqual([
      "botanical.url",
      "ceramics-link.txt",
      "editorial.webloc",
      "reading-list.txt",
      "swatch-link.md",
    ]);
  });
});
