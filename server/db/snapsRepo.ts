import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  BoardSnapSchema,
  type BoardItemKind,
  type BoardSnap,
  type CreateBoardSnapInput,
} from "../../shared/schemas";

interface BoardSnapRow {
  id: string;
  board_id: string;
  source_kind: string;
  source_id: string;
  source_anchor: string;
  target_kind: string;
  target_id: string;
  target_anchor: string;
  target_rx: number;
  target_ry: number;
  offset_x: number;
  offset_y: number;
  created_at: string;
}

export class SnapReferenceError extends Error {
  readonly code: "BOARD_NOT_FOUND" | "SOURCE_NOT_FOUND" | "TARGET_NOT_FOUND";

  constructor(
    code: "BOARD_NOT_FOUND" | "SOURCE_NOT_FOUND" | "TARGET_NOT_FOUND",
    message: string,
  ) {
    super(message);
    this.name = "SnapReferenceError";
    this.code = code;
  }
}

function mapSnapRow(row: BoardSnapRow): BoardSnap {
  return BoardSnapSchema.parse({
    id: row.id,
    boardId: row.board_id,
    sourceKind: row.source_kind,
    sourceId: row.source_id,
    sourceAnchor: row.source_anchor,
    targetKind: row.target_kind,
    targetId: row.target_id,
    targetAnchor: row.target_anchor,
    targetRx: row.target_rx,
    targetRy: row.target_ry,
    offsetX: row.offset_x,
    offsetY: row.offset_y,
    createdAt: row.created_at,
  });
}

export function createSnapsRepo(db: DatabaseSync) {
  function itemExistsOnBoard(boardId: string, kind: BoardItemKind, id: string): boolean {
    if (kind === "placement") {
      const row = db
        .prepare(`SELECT id FROM placements WHERE id = ? AND board_id = ?`)
        .get(id, boardId) as { id: string } | undefined;
      return Boolean(row);
    }
    const row = db
      .prepare(`SELECT id FROM board_elements WHERE id = ? AND board_id = ? AND kind = ?`)
      .get(id, boardId, kind) as { id: string } | undefined;
    return Boolean(row);
  }

  return {
    listByBoardId(boardId: string): BoardSnap[] {
      const rows = db
        .prepare(
          `SELECT id, board_id, source_kind, source_id, source_anchor,
                  target_kind, target_id, target_anchor,
                  target_rx, target_ry, offset_x, offset_y, created_at
           FROM board_snaps
           WHERE board_id = ?
           ORDER BY created_at ASC, id ASC`,
        )
        .all(boardId) as unknown as BoardSnapRow[];

      return rows.map(mapSnapRow);
    },

    getById(id: string): BoardSnap | null {
      const row = db
        .prepare(
          `SELECT id, board_id, source_kind, source_id, source_anchor,
                  target_kind, target_id, target_anchor,
                  target_rx, target_ry, offset_x, offset_y, created_at
           FROM board_snaps
           WHERE id = ?`,
        )
        .get(id) as unknown as BoardSnapRow | undefined;

      return row ? mapSnapRow(row) : null;
    },

    createSnap(boardId: string, input: CreateBoardSnapInput): BoardSnap {
      const boardExists = db
        .prepare(`SELECT id FROM boards WHERE id = ?`)
        .get(boardId) as { id: string } | undefined;
      if (!boardExists) {
        throw new SnapReferenceError("BOARD_NOT_FOUND", "Board not found");
      }

      if (!itemExistsOnBoard(boardId, input.sourceKind, input.sourceId)) {
        throw new SnapReferenceError("SOURCE_NOT_FOUND", "Source item not found on board");
      }
      if (!itemExistsOnBoard(boardId, input.targetKind, input.targetId)) {
        throw new SnapReferenceError("TARGET_NOT_FOUND", "Target item not found on board");
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const isArrowEnd =
        input.sourceKind === "arrow" &&
        (input.sourceAnchor === "start" || input.sourceAnchor === "end");

      db.exec("BEGIN");
      try {
        if (isArrowEnd) {
          // Each arrow endpoint binds to at most one target at a time
          db.prepare(
            `DELETE FROM board_snaps
             WHERE board_id = ? AND source_kind = 'arrow' AND source_id = ? AND source_anchor = ?`,
          ).run(boardId, input.sourceId, input.sourceAnchor);
        } else {
          // Replace any existing rigid snap link between the same pair of items
          db.prepare(
            `DELETE FROM board_snaps
             WHERE board_id = ?
               AND NOT (source_kind = 'arrow' AND source_anchor IN ('start', 'end'))
               AND (
                 (source_kind = ? AND source_id = ? AND target_kind = ? AND target_id = ?)
                 OR (source_kind = ? AND source_id = ? AND target_kind = ? AND target_id = ?)
               )`,
          ).run(
            boardId,
            input.sourceKind,
            input.sourceId,
            input.targetKind,
            input.targetId,
            input.targetKind,
            input.targetId,
            input.sourceKind,
            input.sourceId,
          );
        }

        db.prepare(
          `INSERT INTO board_snaps (
             id, board_id, source_kind, source_id, source_anchor,
             target_kind, target_id, target_anchor,
             target_rx, target_ry, offset_x, offset_y, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          id,
          boardId,
          input.sourceKind,
          input.sourceId,
          input.sourceAnchor,
          input.targetKind,
          input.targetId,
          input.targetAnchor,
          input.targetRx,
          input.targetRy,
          input.offsetX,
          input.offsetY,
          now,
        );
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }

      const created = this.getById(id);
      if (!created) {
        throw new Error(`Failed to reload newly created snap ${id}`);
      }
      return created;
    },

    deleteSnap(id: string): boolean {
      const result = db.prepare(`DELETE FROM board_snaps WHERE id = ?`).run(id);
      return Number(result.changes) > 0;
    },

    deleteSnapsForItem(boardId: string, kind: BoardItemKind, itemId: string): number {
      const result = db
        .prepare(
          `DELETE FROM board_snaps
           WHERE board_id = ?
             AND (
               (source_kind = ? AND source_id = ?)
               OR (target_kind = ? AND target_id = ?)
             )`,
        )
        .run(boardId, kind, itemId, kind, itemId);
      return Number(result.changes);
    },
  };
}

export type SnapsRepo = ReturnType<typeof createSnapsRepo>;
