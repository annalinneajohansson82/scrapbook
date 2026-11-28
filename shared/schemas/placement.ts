import { z } from "zod";
import {
  FontIdSchema,
  FontSizePtSchema,
  IsoTimestampSchema,
  PhotoFrameSchema,
  UuidSchema,
} from "./common";

export const CropSchema = z.object({
  x: z.number(),
  y: z.number(),
  scale: z.number().positive(),
});
export type Crop = z.infer<typeof CropSchema>;

export const PlacementSchema = z.object({
  id: UuidSchema,
  boardId: UuidSchema,
  libraryItemId: UuidSchema,
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
  rotation: z.number().default(0),
  z: z.number().int().default(0),
  crop: CropSchema.nullable().optional(),
  frame: PhotoFrameSchema.default("none"),
  boardNote: z.string().default(""),
  captionFont: FontIdSchema.default("hand"),
  captionSizePt: FontSizePtSchema.default(15),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
});
export type Placement = z.infer<typeof PlacementSchema>;

export const CreatePlacementSchema = z.object({
  libraryItemId: UuidSchema,
  x: z.number().default(120),
  y: z.number().default(120),
  w: z.number().positive().default(240),
  h: z.number().positive().default(240),
  rotation: z.number().default(0),
  z: z.number().int().optional(),
  crop: CropSchema.nullable().optional(),
  frame: PhotoFrameSchema.default("none"),
  boardNote: z.string().default(""),
  captionFont: FontIdSchema.default("hand"),
  captionSizePt: FontSizePtSchema.default(15),
});
export type CreatePlacementInput = z.infer<typeof CreatePlacementSchema>;

export const UpdatePlacementSchema = z.object({
  x: z.number().optional(),
  y: z.number().optional(),
  w: z.number().positive().optional(),
  h: z.number().positive().optional(),
  rotation: z.number().optional(),
  z: z.number().int().optional(),
  crop: CropSchema.nullable().optional(),
  frame: PhotoFrameSchema.optional(),
  boardNote: z.string().optional(),
  captionFont: FontIdSchema.optional(),
  captionSizePt: FontSizePtSchema.optional(),
});
export type UpdatePlacementInput = z.infer<typeof UpdatePlacementSchema>;
