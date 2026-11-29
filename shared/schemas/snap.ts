import { z } from "zod";
import { IsoTimestampSchema, UuidSchema } from "./common";

export const BoardItemKindSchema = z.enum([
  "placement",
  "note",
  "section",
  "arrow",
  "decor",
  "stroke",
]);
export type BoardItemKind = z.infer<typeof BoardItemKindSchema>;

export const SnapAnchorSchema = z.enum([
  "top-left",
  "top",
  "top-right",
  "right",
  "bottom-right",
  "bottom",
  "bottom-left",
  "left",
  "center",
  "start",
  "end",
  "mid",
  "custom",
]);
export type SnapAnchor = z.infer<typeof SnapAnchorSchema>;

export const BoardSnapSchema = z.object({
  id: UuidSchema,
  boardId: UuidSchema,
  sourceKind: BoardItemKindSchema,
  sourceId: UuidSchema,
  sourceAnchor: SnapAnchorSchema,
  targetKind: BoardItemKindSchema,
  targetId: UuidSchema,
  targetAnchor: SnapAnchorSchema,
  targetRx: z.number().min(0).max(1).default(0.5),
  targetRy: z.number().min(0).max(1).default(0.5),
  offsetX: z.number().default(0),
  offsetY: z.number().default(0),
  createdAt: IsoTimestampSchema,
});
export type BoardSnap = z.infer<typeof BoardSnapSchema>;

export const CreateBoardSnapSchema = z
  .object({
    sourceKind: BoardItemKindSchema,
    sourceId: UuidSchema,
    sourceAnchor: SnapAnchorSchema.default("center"),
    targetKind: BoardItemKindSchema,
    targetId: UuidSchema,
    targetAnchor: SnapAnchorSchema.default("center"),
    targetRx: z.number().min(0).max(1).default(0.5),
    targetRy: z.number().min(0).max(1).default(0.5),
    offsetX: z.number().default(0),
    offsetY: z.number().default(0),
  })
  .refine(
    (data) => !(data.sourceKind === data.targetKind && data.sourceId === data.targetId),
    "Cannot snap an item to itself",
  );
export type CreateBoardSnapInput = z.infer<typeof CreateBoardSnapSchema>;
