import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { ZodError, ZodTypeAny } from "zod";
import {
  ArrowPayloadSchema,
  BoardElementSchema,
  DecorPayloadSchema,
  NotePayloadSchema,
  SectionPayloadSchema,
  StrokePayloadSchema,
  type BoardElement,
  type CreateBoardElementInput,
  type UpdateBoardElementInput,
} from "../../shared/schemas";

interface BoardElementRow {
  id: string;
  board_id: string;
  kind: string;
  z: number;
  payload: string;
  created_at: string;
  updated_at: string;
}

const PAYLOAD_SCHEMA_BY_KIND: Record<BoardElement["kind"], ZodTypeAny> = {
  note: NotePayloadSchema,
  section: SectionPayloadSchema,
  arrow: ArrowPayloadSchema,
  decor: DecorPayloadSchema,
  stroke: StrokePayloadSchema,
};

export class ElementReferenceError extends Error {
  readonly code: "BOARD_NOT_FOUND";

  constructor(code: "BOARD_NOT_FOUND", message: string) {
    super(message);
    this.name = "ElementReferenceError";
    this.code = code;
  }
}

export class ElementValidationError extends Error {
  readonly details: ReturnType<ZodError["flatten"]>;

  constructor(message: string, error: ZodError) {
    super(message);
    this.name = "ElementValidationError";
    this.details = error.flatten();
  }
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

export function createElementsRepo(db: DatabaseSync) {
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
    listByBoardId(boardId: string): BoardElement[] {
      const rows = db
        .prepare(
          `SELECT id, board_id, kind, z, payload, created_at, updated_at
           FROM board_elements
           WHERE board_id = ?
           ORDER BY z ASC, created_at ASC, id ASC`,
        )
        .all(boardId) as unknown as BoardElementRow[];

      return rows.map(mapElementRow);
    },

    getById(id: string): BoardElement | null {
      const row = db
        .prepare(
          `SELECT id, board_id, kind, z, payload, created_at, updated_at
           FROM board_elements
           WHERE id = ?`,
        )
        .get(id) as unknown as BoardElementRow | undefined;

      return row ? mapElementRow(row) : null;
    },

    createElement(boardId: string, input: CreateBoardElementInput): BoardElement {
      const boardExists = db
        .prepare(`SELECT id FROM boards WHERE id = ?`)
        .get(boardId) as { id: string } | undefined;
      if (!boardExists) {
        throw new ElementReferenceError("BOARD_NOT_FOUND", "Board not found");
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const z = input.z ?? nextZForBoard(boardId);

      db.prepare(
        `INSERT INTO board_elements (id, board_id, kind, z, payload, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(id, boardId, input.kind, z, JSON.stringify(input.payload), now, now);

      const created = this.getById(id);
      if (!created) {
        throw new Error(`Failed to reload newly created element ${id}`);
      }
      return created;
    },

    updateElement(id: string, input: UpdateBoardElementInput): BoardElement | null {
      const existing = this.getById(id);
      if (!existing) return null;

      const nextZ = input.z ?? existing.z;
      let nextPayload: unknown = existing.payload;

      if (input.payload !== undefined) {
        const merged = { ...existing.payload, ...input.payload };
        const schema = PAYLOAD_SCHEMA_BY_KIND[existing.kind];
        const parsed = schema.safeParse(merged);
        if (!parsed.success) {
          throw new ElementValidationError(
            `Invalid ${existing.kind} payload update`,
            parsed.error,
          );
        }
        nextPayload = parsed.data;
      }

      const now = new Date().toISOString();

      db.prepare(
        `UPDATE board_elements
         SET z = ?, payload = ?, updated_at = ?
         WHERE id = ?`,
      ).run(nextZ, JSON.stringify(nextPayload), now, id);

      return this.getById(id);
    },

    deleteElement(id: string): boolean {
      const result = db.prepare(`DELETE FROM board_elements WHERE id = ?`).run(id);
      return Number(result.changes) > 0;
    },
  };
}

export type ElementsRepo = ReturnType<typeof createElementsRepo>;
