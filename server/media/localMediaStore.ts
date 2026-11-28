import fs from "node:fs/promises";
import path from "node:path";
import type { AssetBucket } from "../../shared/schemas";
import {
  contentTypeForFilename,
  parseMediaKey,
  type MediaStore,
  type StoredMedia,
} from "./mediaStore";

const SAFE_ID_RE = /^[a-zA-Z0-9_-]+$/;
const SAFE_EXT_RE = /^[a-zA-Z0-9]+$/;

function normalizeExt(ext: string): string {
  const cleaned = ext.replace(/^\.+/, "").toLowerCase();
  if (!cleaned || !SAFE_EXT_RE.test(cleaned)) {
    throw new Error(`Invalid media file extension: ${ext}`);
  }
  return cleaned;
}

function validateId(id: string): string {
  if (!id || !SAFE_ID_RE.test(id)) {
    throw new Error(`Invalid media asset id: ${id}`);
  }
  return id;
}

export class LocalDiskMediaStore implements MediaStore {
  private readonly rootDir: string;

  constructor(mediaDir: string) {
    this.rootDir = path.resolve(mediaDir);
  }

  private resolveSafePath(bucket: AssetBucket, filename: string): string {
    const bucketDir = path.resolve(this.rootDir, bucket);
    const fullPath = path.resolve(bucketDir, filename);
    if (!fullPath.startsWith(bucketDir + path.sep)) {
      throw new Error(`Unsafe media path rejected: ${bucket}/${filename}`);
    }
    return fullPath;
  }

  private async put(bucket: AssetBucket, id: string, ext: string, bytes: Uint8Array): Promise<string> {
    const safeId = validateId(id);
    const safeExt = normalizeExt(ext);
    const filename = `${safeId}.${safeExt}`;
    const bucketDir = path.resolve(this.rootDir, bucket);
    await fs.mkdir(bucketDir, { recursive: true });
    const fullPath = this.resolveSafePath(bucket, filename);
    await fs.writeFile(fullPath, bytes);
    return `${bucket}/${filename}`;
  }

  async putOriginal(id: string, ext: string, bytes: Uint8Array): Promise<string> {
    return this.put("originals", id, ext, bytes);
  }

  async putThumb(id: string, ext: string, bytes: Uint8Array): Promise<string> {
    return this.put("thumbs", id, ext, bytes);
  }

  async get(key: string): Promise<StoredMedia | null> {
    const parsed = parseMediaKey(key);
    if (!parsed) return null;

    const fullPath = this.resolveSafePath(parsed.bucket, parsed.filename);
    try {
      const buf = await fs.readFile(fullPath);
      return {
        key: `${parsed.bucket}/${parsed.filename}`,
        bucket: parsed.bucket,
        filename: parsed.filename,
        bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
        contentType: contentTypeForFilename(parsed.filename),
      };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        return null;
      }
      throw err;
    }
  }

  async delete(key: string): Promise<boolean> {
    const parsed = parseMediaKey(key);
    if (!parsed) return false;

    const fullPath = this.resolveSafePath(parsed.bucket, parsed.filename);
    try {
      await fs.unlink(fullPath);
      return true;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        return false;
      }
      throw err;
    }
  }
}
