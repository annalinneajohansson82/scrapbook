import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  LibraryItemSchema,
  type LibraryItem,
  type LibraryItemType,
  type LibraryListResponse,
  type LibraryQuery,
  type TagSummary,
  type UpdateLibraryItemInput,
} from "../../shared/schemas";
import { buildMediaUrl } from "../media/mediaStore";

interface LibraryItemRow {
  id: string;
  type: LibraryItemType;
  title: string;
  source_url: string | null;
  original_key: string | null;
  thumb_key: string | null;
  mime_type: string | null;
  width: number | null;
  height: number | null;
  content: string | null;
  created_at: string;
  updated_at: string;
  board_usage_count?: number;
}

interface ItemTagRow {
  library_item_id: string;
  name: string;
}

interface TagCountRow {
  name: string;
  count: number;
}

export interface CreateLibraryItemInput {
  id?: string;
  type: LibraryItemType;
  title: string;
  sourceUrl?: string | null;
  originalKey?: string | null;
  thumbKey?: string | null;
  mimeType?: string | null;
  width?: number | null;
  height?: number | null;
  content?: string | null;
  tags?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface DeleteLibraryItemResult {
  deleted: boolean;
  originalKey: string | null;
  thumbKey: string | null;
}

export function normalizeTags(rawTags?: string[]): string[] {
  if (!rawTags || rawTags.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of rawTags) {
    const cleaned = raw.trim().replace(/^#+/, "").trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

interface CursorPayload {
  createdAt: string;
  id: string;
}

function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export function decodeCursor(cursor: string): CursorPayload | null {
  try {
    const decoded = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (
      decoded &&
      typeof decoded === "object" &&
      typeof decoded.createdAt === "string" &&
      typeof decoded.id === "string" &&
      decoded.createdAt.length > 0 &&
      decoded.id.length > 0
    ) {
      return { createdAt: decoded.createdAt, id: decoded.id };
    }
    return null;
  } catch {
    return null;
  }
}

function mapLibraryItemRow(row: LibraryItemRow, tags: string[]): LibraryItem {
  return LibraryItemSchema.parse({
    id: row.id,
    type: row.type,
    title: row.title,
    sourceUrl: row.source_url,
    originalKey: row.original_key,
    thumbKey: row.thumb_key,
    originalUrl: row.original_key ? buildMediaUrl(row.original_key) : null,
    thumbUrl: row.thumb_key ? buildMediaUrl(row.thumb_key) : null,
    mimeType: row.mime_type,
    width: row.width,
    height: row.height,
    content: row.content,
    tags,
    boardUsageCount: typeof row.board_usage_count === "number" ? row.board_usage_count : 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

export function createLibraryRepo(db: DatabaseSync) {
  function attachTags(itemId: string, tags: string[], now: string): void {
    const normalized = normalizeTags(tags);
    const findTagStmt = db.prepare(`SELECT id FROM tags WHERE LOWER(name) = LOWER(?) LIMIT 1`);
    const insertTagStmt = db.prepare(
      `INSERT INTO tags (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)`,
    );
    const linkTagStmt = db.prepare(
      `INSERT OR IGNORE INTO library_item_tags (library_item_id, tag_id) VALUES (?, ?)`,
    );

    for (const tagName of normalized) {
      const existing = findTagStmt.get(tagName) as { id: string } | undefined;
      let tagId = existing?.id;
      if (!tagId) {
        tagId = crypto.randomUUID();
        insertTagStmt.run(tagId, tagName, now, now);
      }
      linkTagStmt.run(itemId, tagId);
    }
  }

  function pruneUnusedTags(): void {
    db.prepare(
      `DELETE FROM tags WHERE id NOT IN (SELECT DISTINCT tag_id FROM library_item_tags)`,
    ).run();
  }

  function getTagsForItemIds(ids: string[]): Map<string, string[]> {
    const map = new Map<string, string[]>();
    if (ids.length === 0) return map;

    const placeholders = ids.map(() => "?").join(", ");
    const rows = db
      .prepare(
        `SELECT lit.library_item_id, t.name
         FROM library_item_tags lit
         JOIN tags t ON t.id = lit.tag_id
         WHERE lit.library_item_id IN (${placeholders})
         ORDER BY LOWER(t.name) ASC`,
      )
      .all(...ids) as unknown as ItemTagRow[];

    for (const row of rows) {
      const list = map.get(row.library_item_id);
      if (list) {
        list.push(row.name);
      } else {
        map.set(row.library_item_id, [row.name]);
      }
    }
    return map;
  }

  function listTagSummaries(): TagSummary[] {
    const rows = db
      .prepare(
        `SELECT t.name, COUNT(lit.library_item_id) AS count
         FROM tags t
         JOIN library_item_tags lit ON lit.tag_id = t.id
         GROUP BY t.id
         ORDER BY count DESC, LOWER(t.name) ASC`,
      )
      .all() as unknown as TagCountRow[];

    return rows.map((r) => ({ name: r.name, count: Number(r.count) }));
  }

  return {
    createItem(input: CreateLibraryItemInput): LibraryItem {
      const id = input.id ?? crypto.randomUUID();
      const now = input.createdAt ?? new Date().toISOString();
      const updatedAt = input.updatedAt ?? now;

      db.exec("SAVEPOINT library_create_item");
      try {
        db.prepare(
          `INSERT INTO library_items (
             id, type, title, source_url, original_key, thumb_key,
             mime_type, width, height, content, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          id,
          input.type,
          input.title,
          input.sourceUrl ?? null,
          input.originalKey ?? null,
          input.thumbKey ?? null,
          input.mimeType ?? null,
          input.width ?? null,
          input.height ?? null,
          input.content ?? null,
          now,
          updatedAt,
        );

        if (input.tags && input.tags.length > 0) {
          attachTags(id, input.tags, now);
        }

        db.exec("RELEASE SAVEPOINT library_create_item");
      } catch (err) {
        db.exec("ROLLBACK TO SAVEPOINT library_create_item");
        db.exec("RELEASE SAVEPOINT library_create_item");
        throw err;
      }

      const created = this.getItemById(id);
      if (!created) {
        throw new Error(`Failed to reload newly created library item ${id}`);
      }
      return created;
    },

    getItemById(id: string): LibraryItem | null {
      const row = db
        .prepare(
          `SELECT li.id, li.type, li.title, li.source_url, li.original_key, li.thumb_key,
                  li.mime_type, li.width, li.height, li.content, li.created_at, li.updated_at,
                  (SELECT COUNT(DISTINCT p.board_id) FROM placements p WHERE p.library_item_id = li.id) AS board_usage_count
           FROM library_items li
           WHERE li.id = ?`,
        )
        .get(id) as unknown as LibraryItemRow | undefined;

      if (!row) return null;
      const tagsMap = getTagsForItemIds([row.id]);
      return mapLibraryItemRow(row, tagsMap.get(row.id) ?? []);
    },

    listItems(query: LibraryQuery): LibraryListResponse {
      const whereClauses: string[] = [];
      const filterParams: (string | number)[] = [];

      const q = query.q?.trim();
      if (q) {
        const pattern = `%${q.toLowerCase()}%`;
        whereClauses.push(
          `(LOWER(li.title) LIKE ?
            OR LOWER(COALESCE(li.content, '')) LIKE ?
            OR LOWER(COALESCE(li.source_url, '')) LIKE ?
            OR EXISTS (
              SELECT 1 FROM library_item_tags lit
              JOIN tags t ON t.id = lit.tag_id
              WHERE lit.library_item_id = li.id AND LOWER(t.name) LIKE ?
            ))`,
        );
        filterParams.push(pattern, pattern, pattern, pattern);
      }

      const tag = query.tag?.trim().replace(/^#+/, "").trim();
      if (tag) {
        whereClauses.push(
          `EXISTS (
            SELECT 1 FROM library_item_tags lit
            JOIN tags t ON t.id = lit.tag_id
            WHERE lit.library_item_id = li.id AND LOWER(t.name) = LOWER(?)
          )`,
        );
        filterParams.push(tag);
      }

      const updatedSince = query.updatedSince?.trim();
      if (updatedSince) {
        whereClauses.push(`li.updated_at > ?`);
        filterParams.push(updatedSince);
      }

      const baseWhereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

      const countRow = db
        .prepare(`SELECT COUNT(*) AS total FROM library_items li ${baseWhereSql}`)
        .get(...filterParams) as unknown as { total: number };
      const total = Number(countRow?.total ?? 0);

      const pageWhereClauses = [...whereClauses];
      const pageParams = [...filterParams];

      if (query.cursor) {
        const decoded = decodeCursor(query.cursor);
        if (!decoded) {
          throw new InvalidCursorError("Invalid pagination cursor");
        }
        pageWhereClauses.push(
          `(li.created_at < ? OR (li.created_at = ? AND li.id < ?))`,
        );
        pageParams.push(decoded.createdAt, decoded.createdAt, decoded.id);
      }

      const pageWhereSql =
        pageWhereClauses.length > 0 ? `WHERE ${pageWhereClauses.join(" AND ")}` : "";

      const limit = query.limit ?? 40;
      const rows = db
        .prepare(
          `SELECT li.id, li.type, li.title, li.source_url, li.original_key, li.thumb_key,
                  li.mime_type, li.width, li.height, li.content, li.created_at, li.updated_at,
                  (SELECT COUNT(DISTINCT p.board_id) FROM placements p WHERE p.library_item_id = li.id) AS board_usage_count
           FROM library_items li
           ${pageWhereSql}
           ORDER BY li.created_at DESC, li.id DESC
           LIMIT ?`,
        )
        .all(...pageParams, limit + 1) as unknown as LibraryItemRow[];

      const hasMore = rows.length > limit;
      const pageRows = hasMore ? rows.slice(0, limit) : rows;
      const lastRow = pageRows[pageRows.length - 1];
      const nextCursor =
        hasMore && lastRow
          ? encodeCursor({ createdAt: lastRow.created_at, id: lastRow.id })
          : null;

      const tagsMap = getTagsForItemIds(pageRows.map((r) => r.id));
      const items = pageRows.map((row) => mapLibraryItemRow(row, tagsMap.get(row.id) ?? []));

      return {
        items,
        nextCursor,
        tags: listTagSummaries(),
        total,
      };
    },

    updateItem(id: string, input: UpdateLibraryItemInput): LibraryItem | null {
      const existing = this.getItemById(id);
      if (!existing) return null;

      const nextTitle = input.title ?? existing.title;
      const nextSourceUrl =
        input.sourceUrl !== undefined ? input.sourceUrl : (existing.sourceUrl ?? null);
      const nextContent =
        input.content !== undefined ? input.content : (existing.content ?? null);
      const now = new Date().toISOString();

      db.exec("BEGIN");
      try {
        db.prepare(
          `UPDATE library_items
           SET title = ?, source_url = ?, content = ?, updated_at = ?
           WHERE id = ?`,
        ).run(nextTitle, nextSourceUrl, nextContent, now, id);

        if (input.tags !== undefined) {
          db.prepare(`DELETE FROM library_item_tags WHERE library_item_id = ?`).run(id);
          attachTags(id, input.tags, now);
          pruneUnusedTags();
        }

        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }

      return this.getItemById(id);
    },

    deleteItem(id: string): DeleteLibraryItemResult {
      const existing = db
        .prepare(`SELECT original_key, thumb_key FROM library_items WHERE id = ?`)
        .get(id) as { original_key: string | null; thumb_key: string | null } | undefined;

      if (!existing) {
        return { deleted: false, originalKey: null, thumbKey: null };
      }

      db.exec("BEGIN");
      try {
        db.prepare(`DELETE FROM library_items WHERE id = ?`).run(id);
        pruneUnusedTags();
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }

      return {
        deleted: true,
        originalKey: existing.original_key,
        thumbKey: existing.thumb_key,
      };
    },
  };
}

export class InvalidCursorError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidCursorError";
  }
}

export type LibraryRepo = ReturnType<typeof createLibraryRepo>;
