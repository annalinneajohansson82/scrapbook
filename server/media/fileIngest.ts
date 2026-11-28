import crypto from "node:crypto";
import path from "node:path";
import type { LibraryItem, LibraryItemType } from "../../shared/schemas";
import type { LibraryRepo } from "../db/libraryRepo";
import type { MediaStore } from "./mediaStore";
import { generateImageThumbnail } from "./thumbnails";

const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp", "gif", "avif", "svg"]);
const VIDEO_EXTS = new Set(["mp4", "webm", "mov"]);
const NOTE_EXTS = new Set(["txt", "md"]);

const MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/svg+xml": "svg",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "text/plain": "txt",
  "text/markdown": "md",
};

const EXT_TO_MIME: Record<string, string> = {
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
  txt: "text/plain",
  md: "text/markdown",
};

export interface ClassifiedFile {
  type: Extract<LibraryItemType, "image" | "video" | "note">;
  ext: string;
  mimeType: string;
}

export function classifyLocalFile(
  filename: string,
  mimeType?: string | null,
): ClassifiedFile | null {
  const extFromName = path.extname(filename).replace(/^\.+/, "").toLowerCase();
  const baseMime = mimeType?.split(";")[0]?.trim().toLowerCase() ?? "";
  const ext = extFromName || MIME_TO_EXT[baseMime] || "";

  if (!ext) return null;

  if (IMAGE_EXTS.has(ext) || (!extFromName && baseMime.startsWith("image/"))) {
    return {
      type: "image",
      ext,
      mimeType: EXT_TO_MIME[ext] ?? (baseMime || "image/png"),
    };
  }

  if (VIDEO_EXTS.has(ext) || (!extFromName && baseMime.startsWith("video/"))) {
    return {
      type: "video",
      ext,
      mimeType: EXT_TO_MIME[ext] ?? (baseMime || "video/mp4"),
    };
  }

  if (NOTE_EXTS.has(ext) || (!extFromName && (baseMime === "text/plain" || baseMime === "text/markdown"))) {
    return {
      type: "note",
      ext,
      mimeType: EXT_TO_MIME[ext] ?? (baseMime || "text/plain"),
    };
  }

  return null;
}

export function deriveTitleFromFilename(filename: string): string {
  const base = path.basename(filename).trim();
  if (!base) return "Untitled";
  const ext = path.extname(base);
  const stem = ext ? base.slice(0, -ext.length).trim() : base;
  return stem || base || "Untitled";
}

export interface IngestLocalFileInput {
  filename: string;
  mimeType?: string | null;
  bytes: Uint8Array;
  title?: string;
  tags?: string[];
  sourceUrl?: string | null;
}

export async function ingestLocalFile(
  deps: { mediaStore: MediaStore; libraryRepo: LibraryRepo },
  input: IngestLocalFileInput,
): Promise<LibraryItem> {
  const classified = classifyLocalFile(input.filename, input.mimeType);
  if (!classified) {
    throw new UnsupportedFileTypeError(input.filename, input.mimeType ?? undefined);
  }

  const id = crypto.randomUUID();
  const title = input.title?.trim() || deriveTitleFromFilename(input.filename);
  const originalKey = await deps.mediaStore.putOriginal(id, classified.ext, input.bytes);

  let thumbKey: string | null = null;
  let width: number | null = null;
  let height: number | null = null;
  let content: string | null = null;

  if (classified.type === "image") {
    const thumb = await generateImageThumbnail(input.bytes, classified.mimeType);
    width = thumb.width;
    height = thumb.height;
    if (thumb.thumbBytes && thumb.thumbExt) {
      thumbKey = await deps.mediaStore.putThumb(id, thumb.thumbExt, thumb.thumbBytes);
    }
  } else if (classified.type === "note") {
    content = new TextDecoder("utf-8").decode(input.bytes);
  }

  return deps.libraryRepo.createItem({
    id,
    type: classified.type,
    title,
    sourceUrl: input.sourceUrl ?? null,
    originalKey,
    thumbKey,
    mimeType: classified.mimeType,
    width,
    height,
    content,
    tags: input.tags ?? [],
  });
}

export class UnsupportedFileTypeError extends Error {
  readonly filename: string;
  readonly mimeType?: string;

  constructor(filename: string, mimeType?: string) {
    super(`Unsupported file type: ${filename || mimeType || "unknown"}`);
    this.name = "UnsupportedFileTypeError";
    this.filename = filename;
    this.mimeType = mimeType;
  }
}
