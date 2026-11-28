import sharp from "sharp";

export interface ThumbnailOptions {
  maxWidth?: number;
  quality?: number;
}

export interface ThumbnailResult {
  thumbBytes: Uint8Array | null;
  thumbExt: "webp" | null;
  width: number | null;
  height: number | null;
}

const DEFAULT_MAX_WIDTH = 480;
const DEFAULT_QUALITY = 80;

const RASTER_IMAGE_MIME_PREFIX = "image/";
const NON_THUMB_IMAGE_MIMES = new Set(["image/svg+xml"]);

/**
 * Generates a lightweight `.webp` display thumbnail for raster images and GIFs
 * and extracts natural pixel dimensions. Gracefully returns nulls for
 * non-images, SVGs, or undecodable inputs so uploads never crash.
 */
export async function generateImageThumbnail(
  bytes: Uint8Array,
  mimeType?: string | null,
  options?: ThumbnailOptions,
): Promise<ThumbnailResult> {
  if (bytes.byteLength === 0) {
    return { thumbBytes: null, thumbExt: null, width: null, height: null };
  }

  const normalizedMime = mimeType?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (
    normalizedMime &&
    (!normalizedMime.startsWith(RASTER_IMAGE_MIME_PREFIX) ||
      NON_THUMB_IMAGE_MIMES.has(normalizedMime))
  ) {
    return { thumbBytes: null, thumbExt: null, width: null, height: null };
  }

  const maxWidth = options?.maxWidth ?? DEFAULT_MAX_WIDTH;
  const quality = options?.quality ?? DEFAULT_QUALITY;

  try {
    const input = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const meta = await sharp(input, { failOn: "none" }).metadata();

    const rawWidth = typeof meta.width === "number" && meta.width > 0 ? meta.width : null;
    const rawHeight = typeof meta.height === "number" && meta.height > 0 ? meta.height : null;

    // Account for EXIF orientations 5..8 which transpose width/height
    const transposed = typeof meta.orientation === "number" && meta.orientation >= 5;
    const width = transposed ? rawHeight : rawWidth;
    const height = transposed ? rawWidth : rawHeight;

    const webpBuf = await sharp(input, { failOn: "none", animated: false })
      .rotate()
      .resize({
        width: maxWidth,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality })
      .toBuffer();

    return {
      thumbBytes: new Uint8Array(webpBuf.buffer, webpBuf.byteOffset, webpBuf.byteLength),
      thumbExt: "webp",
      width,
      height,
    };
  } catch {
    return { thumbBytes: null, thumbExt: null, width: null, height: null };
  }
}
