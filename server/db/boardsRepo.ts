import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  BoardElementSchema,
  PageBackgroundSchema,
  type Board,
  type BoardElement,
  type BoardSnap,
  type CreateBoardInput,
  type PageBackground,
  type PlacementWithItem,
  type UpdateBoardInput,
} from "../../shared/schemas";
import {
  adaptBoardElementsForBg,
  isBoardDark,
} from "../../shared/domain/inkAdaptation";
import { DEFAULT_PAGE_BACKGROUND } from "../../shared/tokens";
import { createElementsRepo, type ElementsRepo } from "./elementsRepo";
import { createPlacementsRepo, type PlacementsRepo } from "./placementsRepo";
import { createSnapsRepo, type SnapsRepo } from "./snapsRepo";

interface BoardRow {
  id: string;
  name: string;
  page_background: string;
  created_at: string;
  updated_at: string;
  placement_count?: number;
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
  placements: PlacementWithItem[];
  elements: BoardElement[];
  snaps: BoardSnap[];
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

export interface BoardUpdateResult {
  board: Board;
  elements: BoardElement[];
  inkAdapted: boolean;
}

export function createBoardsRepo(
  db: DatabaseSync,
  placementsRepo?: PlacementsRepo,
  elementsRepo?: ElementsRepo,
  snapsRepo?: SnapsRepo,
) {
  const placements = placementsRepo ?? createPlacementsRepo(db);
  const elements = elementsRepo ?? createElementsRepo(db);
  const snaps = snapsRepo ?? createSnapsRepo(db);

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

      const joinedPlacements = placements.listByBoardId(id);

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
        placements: joinedPlacements,
        elements: elementRows.map(mapElementRow),
        snaps: snaps.listByBoardId(id),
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

    updateBoardWithElements(id: string, input: UpdateBoardInput): BoardUpdateResult | null {
      const existing = this.getBoardById(id);
      if (!existing) return null;

      const nextName = input.name ?? existing.name;
      let mergedBg = existing.pageBackground;
      if (input.pageBackground) {
        const rawMerged: Record<string, unknown> = {
          ...existing.pageBackground,
          ...input.pageBackground,
        };
        if (input.pageBackground.imageAssetKey === null) {
          delete rawMerged.imageAssetKey;
        }
        mergedBg = PageBackgroundSchema.parse(rawMerged);
      }

      const polarityChanged = isBoardDark(existing.pageBackground) !== isBoardDark(mergedBg);
      const now = new Date().toISOString();

      let finalElements: BoardElement[];

      db.exec("BEGIN");
      try {
        db.prepare(
          `UPDATE boards
           SET name = ?, page_background = ?, updated_at = ?
           WHERE id = ?`,
        ).run(nextName, JSON.stringify(mergedBg), now, id);

        const currentElements = elements.listByBoardId(id);
        if (polarityChanged && currentElements.length > 0) {
          const adapted = adaptBoardElementsForBg(
            currentElements,
            existing.pageBackground,
            mergedBg,
          );
          for (const changedEl of adapted.changedElements) {
            elements.updateElement(changedEl.id, { payload: changedEl.payload });
          }
          finalElements = elements.listByBoardId(id);
        } else {
          finalElements = currentElements;
        }
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }

      return {
        board: {
          ...existing,
          name: nextName,
          pageBackground: mergedBg,
          updatedAt: now,
        },
        elements: finalElements,
        inkAdapted: polarityChanged,
      };
    },

    updateBoard(id: string, input: UpdateBoardInput): Board | null {
      return this.updateBoardWithElements(id, input)?.board ?? null;
    },

    deleteBoard(id: string): boolean {
      const result = db.prepare(`DELETE FROM boards WHERE id = ?`).run(id);
      return Number(result.changes) > 0;
    },
  };
}

export type BoardsRepo = ReturnType<typeof createBoardsRepo>;
