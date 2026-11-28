import type { AssetBucket } from "../../shared/schemas";

export interface StoredMedia {
  key: string;
  bucket: AssetBucket;
  filename: string;
  bytes: Uint8Array;
  contentType: string;
}

export interface MediaStore {
  putOriginal(id: string, ext: string, bytes: Uint8Array): Promise<string>;
  putThumb(id: string, ext: string, bytes: Uint8Array): Promise<string>;
  get(key: string): Promise<StoredMedia | null>;
  delete(key: string): Promise<boolean>;
}

const VALID_BUCKETS = new Set<AssetBucket>(["originals", "thumbs"]);
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;

export function parseMediaKey(key: string): { bucket: AssetBucket; filename: string } | null {
  if (!key || key.includes("..") || key.includes("\\") || key.startsWith("/")) {
    return null;
  }
  const parts = key.split("/");
  if (parts.length !== 2) return null;
  const [bucket, filename] = parts;
  if (!VALID_BUCKETS.has(bucket as AssetBucket)) return null;
  if (!filename || !SAFE_FILENAME_RE.test(filename)) return null;
  return { bucket: bucket as AssetBucket, filename };
}

export function buildMediaUrl(key: string): string {
  const parsed = parseMediaKey(key);
  if (!parsed) {
    throw new Error(`Invalid relative MediaStore key: ${key}`);
  }
  return `/api/v1/media/${parsed.bucket}/${parsed.filename}`;
}

const MIME_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  txt: "text/plain; charset=utf-8",
  md: "text/markdown; charset=utf-8",
};

export function contentTypeForFilename(filename: string): string {
  const dotIdx = filename.lastIndexOf(".");
  if (dotIdx < 0) return "application/octet-stream";
  const ext = filename.slice(dotIdx + 1).toLowerCase();
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
}
