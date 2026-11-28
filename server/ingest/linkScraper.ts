import crypto from "node:crypto";
import type { Fetcher } from "../app";
import type { LibraryItem, LibraryItemType } from "../../shared/schemas";
import type { LibraryRepo } from "../db/libraryRepo";
import type { MediaStore } from "../media/mediaStore";
import { generateImageThumbnail } from "../media/thumbnails";

export interface ScrapeUrlDeps {
  fetcher: Fetcher;
  mediaStore: MediaStore;
}

export interface ScrapeUrlInput {
  url: string;
  title?: string;
}

export interface ScrapedUrlResult {
  id: string;
  type: Extract<LibraryItemType, "image" | "bookmark">;
  title: string;
  sourceUrl: string;
  originalKey: string | null;
  thumbKey: string | null;
  mimeType: string | null;
  width: number | null;
  height: number | null;
}

export interface ExtractedHtmlMetadata {
  title: string | null;
  imageCandidates: string[];
}

export class InvalidCaptureUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidCaptureUrlError";
  }
}

const IMAGE_MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/svg+xml": "svg",
};

const IMAGE_EXT_TO_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  svg: "image/svg+xml",
};

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function decodeHtmlEntities(raw: string): string {
  return raw.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (match, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower in NAMED_ENTITIES) {
      return NAMED_ENTITIES[lower];
    }
    if (lower.startsWith("#x")) {
      const code = Number.parseInt(lower.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (lower.startsWith("#")) {
      const code = Number.parseInt(lower.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return match;
  });
}

export function isHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function getUrlImageExt(rawUrl: string): string | null {
  try {
    const pathname = new URL(rawUrl).pathname;
    const dot = pathname.lastIndexOf(".");
    if (dot < 0) return null;
    const ext = pathname.slice(dot + 1).toLowerCase();
    return ext in IMAGE_EXT_TO_MIME ? ext : null;
  } catch {
    return null;
  }
}

export function deriveTitleFromUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const segments = parsed.pathname.split("/").filter(Boolean);
    const lastSegment = segments[segments.length - 1];
    if (lastSegment) {
      let decoded = lastSegment;
      try {
        decoded = decodeURIComponent(lastSegment);
      } catch {
        // Keep raw segment if malformed percent-encoding
      }
      const dot = decoded.lastIndexOf(".");
      const stem = dot > 0 ? decoded.slice(0, dot) : decoded;
      const cleaned = stem.trim();
      if (cleaned) return cleaned.slice(0, 300);
    }
    return parsed.hostname.replace(/^www\./, "") || rawUrl.slice(0, 300);
  } catch {
    return rawUrl.slice(0, 300) || "Untitled";
  }
}

function parseTagAttributes(tagBody: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(tagBody)) !== null) {
    const name = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    attrs[name] = decodeHtmlEntities(value).trim();
  }
  return attrs;
}

function resolveHttpCandidate(candidate: string, baseUrl: string): string | null {
  const trimmed = candidate.trim();
  if (!trimmed) return null;
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

export function extractHtmlMetadata(html: string, pageUrl: string): ExtractedHtmlMetadata {
  let ogTitle: string | null = null;
  let twitterTitle: string | null = null;
  const ogImages: string[] = [];
  const twitterImages: string[] = [];
  const touchIcons: string[] = [];
  const favicons: string[] = [];

  const metaRegex = /<meta\b([^>]*?)>/gi;
  let metaMatch: RegExpExecArray | null;
  while ((metaMatch = metaRegex.exec(html)) !== null) {
    const attrs = parseTagAttributes(metaMatch[1]);
    const key = (attrs.property || attrs.name || "").toLowerCase();
    const content = attrs.content?.trim();
    if (!key || !content) continue;

    if (key === "og:title" && !ogTitle) {
      ogTitle = content;
    } else if (key === "twitter:title" && !twitterTitle) {
      twitterTitle = content;
    } else if (key === "og:image" || key === "og:image:secure_url" || key === "og:image:url") {
      ogImages.push(content);
    } else if (key === "twitter:image" || key === "twitter:image:src") {
      twitterImages.push(content);
    }
  }

  const linkRegex = /<link\b([^>]*?)>/gi;
  let linkMatch: RegExpExecArray | null;
  while ((linkMatch = linkRegex.exec(html)) !== null) {
    const attrs = parseTagAttributes(linkMatch[1]);
    const relTokens = (attrs.rel || "").toLowerCase().split(/\s+/).filter(Boolean);
    const href = attrs.href?.trim();
    if (!href || relTokens.length === 0) continue;

    if (relTokens.includes("apple-touch-icon") || relTokens.includes("apple-touch-icon-precomposed")) {
      touchIcons.push(href);
    } else if (relTokens.includes("icon")) {
      favicons.push(href);
    }
  }

  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const rawTagTitle = titleMatch
    ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, " ").trim()
    : null;

  const title = (ogTitle || twitterTitle || rawTagTitle || "").trim().slice(0, 300) || null;

  const rawCandidates = [...ogImages, ...twitterImages, ...touchIcons, ...favicons];
  const seen = new Set<string>();
  const imageCandidates: string[] = [];
  for (const raw of rawCandidates) {
    const resolved = resolveHttpCandidate(raw, pageUrl);
    if (resolved && !seen.has(resolved)) {
      seen.add(resolved);
      imageCandidates.push(resolved);
    }
  }

  return { title, imageCandidates };
}

async function tryCacheBookmarkThumbnail(
  deps: ScrapeUrlDeps,
  id: string,
  candidates: string[],
): Promise<{ thumbKey: string | null; width: number | null; height: number | null; mimeType: string | null }> {
  for (const candidateUrl of candidates) {
    try {
      const res = await deps.fetcher(candidateUrl, { redirect: "follow" });
      if (!res.ok) continue;

      const rawCt = res.headers.get("content-type") ?? "";
      const baseMime = rawCt.split(";")[0]?.trim().toLowerCase() ?? "";
      if (baseMime && (baseMime.startsWith("text/html") || baseMime === "application/xhtml+xml")) {
        continue;
      }

      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.byteLength === 0) continue;

      const effectiveMime =
        baseMime.startsWith("image/")
          ? baseMime
          : IMAGE_EXT_TO_MIME[getUrlImageExt(candidateUrl) ?? ""] ?? "image/png";

      const thumb = await generateImageThumbnail(bytes, effectiveMime);
      if (thumb.thumbBytes && thumb.thumbExt) {
        const thumbKey = await deps.mediaStore.putThumb(id, thumb.thumbExt, thumb.thumbBytes);
        return {
          thumbKey,
          width: thumb.width,
          height: thumb.height,
          mimeType: "image/webp",
        };
      }

      if (effectiveMime === "image/svg+xml") {
        const thumbKey = await deps.mediaStore.putThumb(id, "svg", bytes);
        return {
          thumbKey,
          width: null,
          height: null,
          mimeType: "image/svg+xml",
        };
      }
    } catch {
      // Try next candidate
    }
  }

  return { thumbKey: null, width: null, height: null, mimeType: null };
}

export async function scrapeUrl(
  deps: ScrapeUrlDeps,
  input: ScrapeUrlInput,
): Promise<ScrapedUrlResult> {
  const normalizedUrl = input.url.trim();
  if (!isHttpUrl(normalizedUrl)) {
    throw new InvalidCaptureUrlError("Only http:// and https:// URLs are supported");
  }

  const id = crypto.randomUUID();
  const explicitTitle = input.title?.trim() || "";
  const urlExt = getUrlImageExt(normalizedUrl);

  let response: Response;
  try {
    response = await deps.fetcher(normalizedUrl, { redirect: "follow" });
  } catch {
    return {
      id,
      type: "bookmark",
      title: explicitTitle || deriveTitleFromUrl(normalizedUrl),
      sourceUrl: normalizedUrl,
      originalKey: null,
      thumbKey: null,
      mimeType: null,
      width: null,
      height: null,
    };
  }

  if (!response.ok) {
    return {
      id,
      type: "bookmark",
      title: explicitTitle || deriveTitleFromUrl(normalizedUrl),
      sourceUrl: normalizedUrl,
      originalKey: null,
      thumbKey: null,
      mimeType: null,
      width: null,
      height: null,
    };
  }

  const rawContentType = response.headers.get("content-type") ?? "";
  const baseMime = rawContentType.split(";")[0]?.trim().toLowerCase() ?? "";
  const isHtml = baseMime === "text/html" || baseMime === "application/xhtml+xml";
  const isImageByMime = baseMime.startsWith("image/");
  const isImageByExt = Boolean(urlExt) && !isHtml;

  if (isImageByMime || isImageByExt) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    const ext =
      (isImageByMime ? IMAGE_MIME_TO_EXT[baseMime] : undefined) ??
      urlExt ??
      "png";
    const mimeType =
      (isImageByMime ? baseMime : undefined) ??
      IMAGE_EXT_TO_MIME[ext] ??
      "image/png";

    const originalKey = await deps.mediaStore.putOriginal(id, ext, bytes);
    const thumb = await generateImageThumbnail(bytes, mimeType);
    let thumbKey: string | null = null;
    if (thumb.thumbBytes && thumb.thumbExt) {
      thumbKey = await deps.mediaStore.putThumb(id, thumb.thumbExt, thumb.thumbBytes);
    }

    return {
      id,
      type: "image",
      title: explicitTitle || deriveTitleFromUrl(normalizedUrl),
      sourceUrl: normalizedUrl,
      originalKey,
      thumbKey,
      mimeType,
      width: thumb.width,
      height: thumb.height,
    };
  }

  const pageUrl = response.url || normalizedUrl;
  let html = "";
  try {
    html = await response.text();
  } catch {
    html = "";
  }

  const metadata = html
    ? extractHtmlMetadata(html, pageUrl)
    : { title: null, imageCandidates: [] };

  const cachedThumb = await tryCacheBookmarkThumbnail(deps, id, metadata.imageCandidates);

  return {
    id,
    type: "bookmark",
    title: explicitTitle || metadata.title || deriveTitleFromUrl(normalizedUrl),
    sourceUrl: normalizedUrl,
    originalKey: null,
    thumbKey: cachedThumb.thumbKey,
    mimeType: cachedThumb.mimeType,
    width: cachedThumb.width,
    height: cachedThumb.height,
  };
}

export async function ingestUrl(
  deps: ScrapeUrlDeps & { libraryRepo: LibraryRepo },
  input: ScrapeUrlInput & { tags?: string[] },
): Promise<LibraryItem> {
  const scraped = await scrapeUrl(deps, input);
  return deps.libraryRepo.createItem({
    ...scraped,
    tags: input.tags ?? [],
  });
}
