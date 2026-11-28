import { z } from "zod";
import {
  ArrowBrushStyleSchema,
  ArrowStyleSchema,
  BrushStyleSchema,
  DecorKindSchema,
  FontIdSchema,
  FontSizePtSchema,
  IsoTimestampSchema,
  SectionBorderSchema,
  SectionLabelStyleSchema,
  UuidSchema,
} from "./common";

export const NotePayloadSchema = z.object({
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
  rotation: z.number().default(0),
  text: z.string().default(""),
  font: FontIdSchema.default("hand"),
  fontSizePt: FontSizePtSchema.default(18),
  textColor: z.string().min(1),
  bgColor: z.string().min(1),
});
export type NotePayload = z.infer<typeof NotePayloadSchema>;

export const SectionPayloadSchema = z.object({
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
  label: z.string().default("Section"),
  borderStyle: SectionBorderSchema.default("sketch"),
  borderColor: z.string().min(1),
  labelStyle: SectionLabelStyleSchema.default("tape"),
  labelFont: FontIdSchema.default("hand"),
  labelSizePt: FontSizePtSchema.default(16),
  labelColor: z.string().min(1),
});
export type SectionPayload = z.infer<typeof SectionPayloadSchema>;

export const ArrowPayloadSchema = z.object({
  x1: z.number(),
  y1: z.number(),
  x2: z.number(),
  y2: z.number(),
  style: ArrowStyleSchema.default("curved"),
  flip: z.union([z.literal(1), z.literal(-1)]).default(1),
  color: z.string().min(1),
  brush: ArrowBrushStyleSchema.default("pen"),
});
export type ArrowPayload = z.infer<typeof ArrowPayloadSchema>;

export const DecorPayloadSchema = z.object({
  kind: DecorKindSchema,
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
  rotation: z.number().default(0),
  color: z.string().min(1),
});
export type DecorPayload = z.infer<typeof DecorPayloadSchema>;

export const StrokePayloadSchema = z.object({
  points: z.array(z.tuple([z.number(), z.number()])).min(1),
  color: z.string().min(1),
  brush: BrushStyleSchema.default("pen"),
});
export type StrokePayload = z.infer<typeof StrokePayloadSchema>;

const BaseElementFields = {
  id: UuidSchema,
  boardId: UuidSchema,
  z: z.number().int(),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
};

export const BoardElementSchema = z.discriminatedUnion("kind", [
  z.object({ ...BaseElementFields, kind: z.literal("note"), payload: NotePayloadSchema }),
  z.object({ ...BaseElementFields, kind: z.literal("section"), payload: SectionPayloadSchema }),
  z.object({ ...BaseElementFields, kind: z.literal("arrow"), payload: ArrowPayloadSchema }),
  z.object({ ...BaseElementFields, kind: z.literal("decor"), payload: DecorPayloadSchema }),
  z.object({ ...BaseElementFields, kind: z.literal("stroke"), payload: StrokePayloadSchema }),
]);
export type BoardElement = z.infer<typeof BoardElementSchema>;

export const CreateBoardElementSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("note"), z: z.number().int().optional(), payload: NotePayloadSchema }),
  z.object({
    kind: z.literal("section"),
    z: z.number().int().optional(),
    payload: SectionPayloadSchema,
  }),
  z.object({ kind: z.literal("arrow"), z: z.number().int().optional(), payload: ArrowPayloadSchema }),
  z.object({ kind: z.literal("decor"), z: z.number().int().optional(), payload: DecorPayloadSchema }),
  z.object({
    kind: z.literal("stroke"),
    z: z.number().int().optional(),
    payload: StrokePayloadSchema,
  }),
]);
export type CreateBoardElementInput = z.infer<typeof CreateBoardElementSchema>;

export const UpdateBoardElementSchema = z.object({
  z: z.number().int().optional(),
  payload: z.record(z.unknown()).optional(),
});
export type UpdateBoardElementInput = z.infer<typeof UpdateBoardElementSchema>;
