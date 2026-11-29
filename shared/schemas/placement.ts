import { z } from "zod";
import {
  FontIdSchema,
  FontSizePtSchema,
  IsoTimestampSchema,
  LibraryItemTypeSchema,
  PhotoFrameSchema,
  RelativeAssetKeySchema,
  UuidSchema,
} from "./common";

export const CropSchema = z.object({
  x: z.number(),
  y: z.number(),
  scale: z.number().positive(),
});
export type Crop = z.infer<typeof CropSchema>;

export const PlacementLibraryItemSchema = z.object({
  id: UuidSchema,
  type: LibraryItemTypeSchema,
  title: z.string().min(1).max(300),
  sourceUrl: z.string().url().nullable().optional(),
  originalKey: RelativeAssetKeySchema.nullable().optional(),
  thumbKey: RelativeAssetKeySchema.nullable().optional(),
  originalUrl: z.string().nullable().optional(),
  thumbUrl: z.string().nullable().optional(),
  mimeType: z.string().nullable().optional(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  content: z.string().nullable().optional(),
  tags: z.array(z.string()).default([]),
});
export type PlacementLibraryItem = z.infer<typeof PlacementLibraryItemSchema>;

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

export const PlacementWithItemSchema = PlacementSchema.extend({
  libraryItem: PlacementLibraryItemSchema,
});
export type PlacementWithItem = z.infer<typeof PlacementWithItemSchema>;

export const CreatePlacementSchema = z.object({
  libraryItemId: UuidSchema,
  x: z.number().default(120),
  y: z.number().default(120),
  w: z.number().positive().optional(),
  h: z.number().positive().optional(),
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
