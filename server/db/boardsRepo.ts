import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  BoardElementSchema,
  PageBackgroundSchema,
  PlacementSchema,
  type Board,
  type BoardElement,
  type CreateBoardInput,
  type PageBackground,
  type Placement,
  type UpdateBoardInput,
} from "../../shared/schemas";
import { DEFAULT_PAGE_BACKGROUND } from "../../shared/tokens";

interface BoardRow {
  id: string;
  name: string;
  page_background: string;
  created_at: string;
  updated_at: string;
  placement_count?: number;
}

interface PlacementRow {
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
}

interface BoardElementRow {
  id: string;
  board_id: string;
  kind: string;
  z: number;
  payload: string;
  created_at: string;
  updated_at: string;
}

export interface BoardDetail {
  board: Board;
  placements: Placement[];
  elements: BoardElement[];
}

function parsePageBackground(raw: string): PageBackground {
  const parsed = JSON.parse(raw);
  return PageBackgroundSchema.parse(parsed);
}

function mapBoardRow(row: BoardRow): Board {
  const board: Board = {
    id: row.id,
    name: row.name,
    pageBackground: parsePageBackground(row.page_background),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (typeof row.placement_count === "number") {
    board.placementCount = row.placement_count;
  }
  return board;
}

function mapPlacementRow(row: PlacementRow): Placement {
  return PlacementSchema.parse({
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
  });
}

function mapElementRow(row: BoardElementRow): BoardElement {
  return BoardElementSchema.parse({
    id: row.id,
    boardId: row.board_id,
    kind: row.kind,
    z: row.z,
    payload: JSON.parse(row.payload),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

export function createBoardsRepo(db: DatabaseSync) {
  return {
    listBoards(): Board[] {
      const rows = db
        .prepare(
          `SELECT b.id, b.name, b.page_background, b.created_at, b.updated_at,
                  (SELECT COUNT(*) FROM placements p WHERE p.board_id = b.id) AS placement_count
           FROM boards b
           ORDER BY b.created_at ASC, b.id ASC`,
        )
        .all() as unknown as BoardRow[];

      return rows.map(mapBoardRow);
    },

    getBoardById(id: string): Board | null {
      const row = db
        .prepare(
          `SELECT b.id, b.name, b.page_background, b.created_at, b.updated_at,
                  (SELECT COUNT(*) FROM placements p WHERE p.board_id = b.id) AS placement_count
           FROM boards b
           WHERE b.id = ?`,
        )
        .get(id) as unknown as BoardRow | undefined;

      return row ? mapBoardRow(row) : null;
    },

    getBoardDetail(id: string): BoardDetail | null {
      const board = this.getBoardById(id);
      if (!board) return null;

      const placementRows = db
        .prepare(
          `SELECT id, board_id, library_item_id, x, y, w, h, rotation, z, crop,
                  frame, board_note, caption_font, caption_size_pt, created_at, updated_at
           FROM placements
           WHERE board_id = ?
           ORDER BY z ASC, created_at ASC`,
        )
        .all(id) as unknown as PlacementRow[];

      const elementRows = db
        .prepare(
          `SELECT id, board_id, kind, z, payload, created_at, updated_at
           FROM board_elements
           WHERE board_id = ?
           ORDER BY z ASC, created_at ASC`,
        )
        .all(id) as unknown as BoardElementRow[];

      return {
        board,
        placements: placementRows.map(mapPlacementRow),
        elements: elementRows.map(mapElementRow),
      };
    },

    createBoard(input: CreateBoardInput): Board {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const pageBackground = PageBackgroundSchema.parse({
        ...DEFAULT_PAGE_BACKGROUND,
        ...(input.pageBackground ?? {}),
      });

      db.prepare(
        `INSERT INTO boards (id, name, page_background, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
      ).run(id, input.name, JSON.stringify(pageBackground), now, now);

      return {
        id,
        name: input.name,
        pageBackground,
        createdAt: now,
        updatedAt: now,
        placementCount: 0,
      };
    },

    updateBoard(id: string, input: UpdateBoardInput): Board | null {
      const existing = this.getBoardById(id);
      if (!existing) return null;

      const nextName = input.name ?? existing.name;
      const mergedBg = input.pageBackground
        ? PageBackgroundSchema.parse({
            ...existing.pageBackground,
            ...input.pageBackground,
          })
        : existing.pageBackground;

      const now = new Date().toISOString();

      db.prepare(
        `UPDATE boards
         SET name = ?, page_background = ?, updated_at = ?
         WHERE id = ?`,
      ).run(nextName, JSON.stringify(mergedBg), now, id);

      return {
        ...existing,
        name: nextName,
        pageBackground: mergedBg,
        updatedAt: now,
      };
    },

    deleteBoard(id: string): boolean {
      const result = db.prepare(`DELETE FROM boards WHERE id = ?`).run(id);
      return Number(result.changes) > 0;
    },
  };
}

export type BoardsRepo = ReturnType<typeof createBoardsRepo>;
