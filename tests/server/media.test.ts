import { afterEach, describe, expect, it } from "vitest";
import { buildMediaUrl } from "../../server/media/mediaStore";
import { createTestApp, type TestAppHandle } from "../helpers/testApp";

describe("MediaStore & Media HTTP endpoint (/api/v1/media/:bucket/:filename)", () => {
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

  it("stores originals and thumbs strictly by relative asset keys and serves them via /api/v1/media", async () => {
    const { app, mediaStore } = setup();

    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const webpBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00]);

    const origKey = await mediaStore.putOriginal("asset-123", "png", pngBytes);
    const thumbKey = await mediaStore.putThumb("asset-123", "webp", webpBytes);

    expect(origKey).toBe("originals/asset-123.png");
    expect(thumbKey).toBe("thumbs/asset-123.webp");
    expect(buildMediaUrl(origKey)).toBe("/api/v1/media/originals/asset-123.png");
    expect(buildMediaUrl(thumbKey)).toBe("/api/v1/media/thumbs/asset-123.webp");

    const origRes = await app.request(buildMediaUrl(origKey));
    expect(origRes.status).toBe(200);
    expect(origRes.headers.get("Content-Type")).toBe("image/png");
    expect(origRes.headers.get("Cache-Control")).toContain("immutable");
    expect(new Uint8Array(await origRes.arrayBuffer())).toEqual(pngBytes);

    const thumbRes = await app.request(buildMediaUrl(thumbKey));
    expect(thumbRes.status).toBe(200);
    expect(thumbRes.headers.get("Content-Type")).toBe("image/webp");
    expect(new Uint8Array(await thumbRes.arrayBuffer())).toEqual(webpBytes);

    const deleted = await mediaStore.delete(origKey);
    expect(deleted).toBe(true);
    expect(await mediaStore.delete(origKey)).toBe(false);

    const afterDeleteRes = await app.request(buildMediaUrl(origKey));
    expect(afterDeleteRes.status).toBe(404);
  });

  it("rejects invalid buckets and traversal attempts", async () => {
    const { app, mediaStore } = setup();

    expect(await mediaStore.get("../secret.txt")).toBeNull();
    expect(await mediaStore.get("/etc/passwd")).toBeNull();
    expect(await mediaStore.get("other/file.png")).toBeNull();

    const invalidBucketRes = await app.request("/api/v1/media/other/file.png");
    expect(invalidBucketRes.status).toBe(400);

    const traversalRes = await app.request("/api/v1/media/originals/..%2Fsecret.png");
    expect(traversalRes.status).toBe(400);
  });
});
