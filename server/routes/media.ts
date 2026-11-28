import { Hono } from "hono";
import { parseMediaKey, type MediaStore } from "../media/mediaStore";

export function createMediaRouter(mediaStore: MediaStore) {
  const router = new Hono();

  router.get("/:bucket/:filename", async (c) => {
    const bucket = c.req.param("bucket");
    const filename = c.req.param("filename");
    const key = `${bucket}/${filename}`;

    if (!parseMediaKey(key)) {
      return c.json({ error: "Invalid media key" }, 400);
    }

    const media = await mediaStore.get(key);
    if (!media) {
      return c.json({ error: "Media not found" }, 404);
    }

    const copy = new Uint8Array(media.bytes.byteLength);
    copy.set(media.bytes);

    return new Response(copy.buffer, {
      status: 200,
      headers: {
        "Content-Type": media.contentType,
        "Content-Length": String(media.bytes.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  });

  return router;
}
