import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  PlacementWithItemSchema,
  type CreatePlacementInput,
  type LibraryItemType,
  type PlacementWithItem,
  type UpdatePlacementInput,
} from "../../shared/schemas";
import { buildMediaUrl } from "../media/mediaStore";

interface JoinedPlacementRow {
  id: string;
  board_id: string;
  library_item_id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  z: number;
  crop: string | null;
  frame: string;
  board_note: string;
  caption_font: string;
  caption_size_pt: number;
  created_at: string;
  updated_at: string;
  item_type: LibraryItemType;
  item_title: string;
  item_source_url: string | null;
  item_original_key: string | null;
  item_thumb_key: string | null;
  item_mime_type: string | null;
  item_width: number | null;
  item_height: number | null;
  item_content: string | null;
}

interface ItemTagRow {
  library_item_id: string;
  name: string;
}

interface LibraryItemSizeRow {
  id: string;
  type: LibraryItemType;
  width: number | null;
  height: number | null;
}

export class PlacementReferenceError extends Error {
  readonly code: "BOARD_NOT_FOUND" | "LIBRARY_ITEM_NOT_FOUND";

  constructor(code: "BOARD_NOT_FOUND" | "LIBRARY_ITEM_NOT_FOUND", message: string) {
    super(message);
    this.name = "PlacementReferenceError";
    this.code = code;
  }
}

export function computeDefaultPlacementSize(item: {
  type: LibraryItemType;
  width?: number | null;
  height?: number | null;
}): { w: number; h: number } {
  if (item.type === "note") {
    return { w: 240, h: 180 };
  }
  if (item.type === "bookmark") {
    return { w: 260, h: 200 };
  }
  if (item.type === "video") {
    return { w: 280, h: 190 };
  }
  if (item.width && item.height && item.width > 0 && item.height > 0) {
    const targetW = 240;
    const scaledH = Math.round((targetW * item.height) / item.width);
    const clampedH = Math.max(120, Math.min(360, scaledH));
    return { w: targetW, h: clampedH };
  }
  return { w: 240, h: 240 };
}

const JOINED_SELECT = `
  SELECT
    p.id, p.board_id, p.library_item_id,
    p.x, p.y, p.w, p.h, p.rotation, p.z, p.crop,
    p.frame, p.board_note, p.caption_font, p.caption_size_pt,
    p.created_at, p.updated_at,
    li.type AS item_type,
    li.title AS item_title,
    li.source_url AS item_source_url,
    li.original_key AS item_original_key,
    li.thumb_key AS item_thumb_key,
    li.mime_type AS item_mime_type,
    li.width AS item_width,
    li.height AS item_height,
    li.content AS item_content
  FROM placements p
  JOIN library_items li ON li.id = p.library_item_id
`;

function mapJoinedPlacementRow(row: JoinedPlacementRow, tags: string[]): PlacementWithItem {
  return PlacementWithItemSchema.parse({
    id: row.id,
    boardId: row.board_id,
    libraryItemId: row.library_item_id,
    x: row.x,
    y: row.y,
    w: row.w,
    h: row.h,
    rotation: row.rotation,
    z: row.z,
    crop: row.crop ? JSON.parse(row.crop) : null,
    frame: row.frame,
    boardNote: row.board_note,
    captionFont: row.caption_font,
    captionSizePt: row.caption_size_pt,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    libraryItem: {
      id: row.library_item_id,
      type: row.item_type,
      title: row.item_title,
      sourceUrl: row.item_source_url,
      originalKey: row.item_original_key,
      thumbKey: row.item_thumb_key,
      originalUrl: row.item_original_key ? buildMediaUrl(row.item_original_key) : null,
      thumbUrl: row.item_thumb_key ? buildMediaUrl(row.item_thumb_key) : null,
      mimeType: row.item_mime_type,
      width: row.item_width,
      height: row.item_height,
      content: row.item_content,
      tags,
    },
  });
}

export function createPlacementsRepo(db: DatabaseSync) {
  function getTagsForItemIds(ids: string[]): Map<string, string[]> {
    const map = new Map<string, string[]>();
    const unique = Array.from(new Set(ids));
    if (unique.length === 0) return map;

    const placeholders = unique.map(() => "?").join(", ");
    const rows = db
      .prepare(
        `SELECT lit.library_item_id, t.name
         FROM library_item_tags lit
         JOIN tags t ON t.id = lit.tag_id
         WHERE lit.library_item_id IN (${placeholders})
         ORDER BY LOWER(t.name) ASC`,
      )
      .all(...unique) as unknown as ItemTagRow[];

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

  function nextZForBoard(boardId: string): number {
    const row = db
      .prepare(
        `SELECT MAX(max_z) AS top_z FROM (
           SELECT COALESCE(MAX(z), 0) AS max_z FROM placements WHERE board_id = ?
           UNION ALL
           SELECT COALESCE(MAX(z), 0) AS max_z FROM board_elements WHERE board_id = ?
         )`,
      )
      .get(boardId, boardId) as unknown as { top_z: number | null } | undefined;
    return Number(row?.top_z ?? 0) + 1;
  }

  return {
    listByBoardId(boardId: string): PlacementWithItem[] {
      const rows = db
        .prepare(
          `${JOINED_SELECT}
           WHERE p.board_id = ?
           ORDER BY p.z ASC, p.created_at ASC, p.id ASC`,
        )
        .all(boardId) as unknown as JoinedPlacementRow[];

      const tagsMap = getTagsForItemIds(rows.map((r) => r.library_item_id));
      return rows.map((row) =>
        mapJoinedPlacementRow(row, tagsMap.get(row.library_item_id) ?? []),
      );
    },

    getById(id: string): PlacementWithItem | null {
      const row = db
        .prepare(
          `${JOINED_SELECT}
           WHERE p.id = ?`,
        )
        .get(id) as unknown as JoinedPlacementRow | undefined;

      if (!row) return null;
      const tagsMap = getTagsForItemIds([row.library_item_id]);
      return mapJoinedPlacementRow(row, tagsMap.get(row.library_item_id) ?? []);
    },

    createPlacement(boardId: string, input: CreatePlacementInput): PlacementWithItem {
      const boardExists = db
        .prepare(`SELECT id FROM boards WHERE id = ?`)
        .get(boardId) as { id: string } | undefined;
      if (!boardExists) {
        throw new PlacementReferenceError("BOARD_NOT_FOUND", "Board not found");
      }

      const itemRow = db
        .prepare(`SELECT id, type, width, height FROM library_items WHERE id = ?`)
        .get(input.libraryItemId) as unknown as LibraryItemSizeRow | undefined;
      if (!itemRow) {
        throw new PlacementReferenceError("LIBRARY_ITEM_NOT_FOUND", "Library item not found");
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const defaultSize = computeDefaultPlacementSize(itemRow);
      const w = input.w ?? defaultSize.w;
      const h = input.h ?? defaultSize.h;
      const z = input.z ?? nextZForBoard(boardId);

      db.prepare(
        `INSERT INTO placements (
           id, board_id, library_item_id,
           x, y, w, h, rotation, z, crop,
           frame, board_note, caption_font, caption_size_pt,
           created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        boardId,
        input.libraryItemId,
        input.x,
        input.y,
        w,
        h,
        input.rotation,
        z,
        input.crop ? JSON.stringify(input.crop) : null,
        input.frame,
        input.boardNote,
        input.captionFont,
        input.captionSizePt,
        now,
        now,
      );

      const created = this.getById(id);
      if (!created) {
        throw new Error(`Failed to reload newly created placement ${id}`);
      }
      return created;
    },

    updatePlacement(id: string, input: UpdatePlacementInput): PlacementWithItem | null {
      const existing = this.getById(id);
      if (!existing) return null;

      const nextX = input.x ?? existing.x;
      const nextY = input.y ?? existing.y;
      const nextW = input.w ?? existing.w;
      const nextH = input.h ?? existing.h;
      const nextRotation = input.rotation ?? existing.rotation;
      const nextZ = input.z ?? existing.z;
      const nextCrop = input.crop !== undefined ? input.crop : (existing.crop ?? null);
      const nextFrame = input.frame ?? existing.frame;
      const nextBoardNote = input.boardNote ?? existing.boardNote;
      const nextCaptionFont = input.captionFont ?? existing.captionFont;
      const nextCaptionSizePt = input.captionSizePt ?? existing.captionSizePt;
      const now = new Date().toISOString();

      db.prepare(
        `UPDATE placements
         SET x = ?, y = ?, w = ?, h = ?, rotation = ?, z = ?,
             crop = ?, frame = ?, board_note = ?, caption_font = ?, caption_size_pt = ?,
             updated_at = ?
         WHERE id = ?`,
      ).run(
        nextX,
        nextY,
        nextW,
        nextH,
        nextRotation,
        nextZ,
        nextCrop ? JSON.stringify(nextCrop) : null,
        nextFrame,
        nextBoardNote,
        nextCaptionFont,
        nextCaptionSizePt,
        now,
        id,
      );

      return this.getById(id);
    },

    deletePlacement(id: string): boolean {
      const result = db.prepare(`DELETE FROM placements WHERE id = ?`).run(id);
      return Number(result.changes) > 0;
    },
  };
}

export type PlacementsRepo = ReturnType<typeof createPlacementsRepo>;
