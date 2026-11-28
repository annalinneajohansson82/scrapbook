import { z } from "zod";
import {
  IsoTimestampSchema,
  PaperPatternSchema,
  RelativeAssetKeySchema,
  UuidSchema,
} from "./common";

export const PageBackgroundSchema = z.object({
  mode: z.enum(["color", "image"]).default("color"),
  color: z.string().min(1).default("#f6f1e7"),
  imageAssetKey: RelativeAssetKeySchema.optional(),
  fit: z.enum(["cover", "tile"]).default("cover"),
  dim: z.number().min(0).max(0.85).default(0.45),
  pattern: PaperPatternSchema.default("dot"),
});
export type PageBackground = z.infer<typeof PageBackgroundSchema>;

export const BoardSchema = z.object({
  id: UuidSchema,
  name: z.string().min(1).max(120),
  pageBackground: PageBackgroundSchema,
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
  placementCount: z.number().int().nonnegative().optional(),
});
export type Board = z.infer<typeof BoardSchema>;

export const CreateBoardSchema = z.object({
  name: z.string().trim().min(1, "Board name is required").max(120),
  pageBackground: PageBackgroundSchema.partial().optional(),
});
export type CreateBoardInput = z.infer<typeof CreateBoardSchema>;

export const UpdatePageBackgroundSchema = PageBackgroundSchema.extend({
  imageAssetKey: RelativeAssetKeySchema.nullable().optional(),
}).partial();
export type UpdatePageBackgroundInput = z.infer<typeof UpdatePageBackgroundSchema>;

export const UpdateBoardSchema = z
  .object({
    name: z.string().trim().min(1, "Board name cannot be empty").max(120).optional(),
    pageBackground: UpdatePageBackgroundSchema.optional(),
  })
  .refine(
    (data) => data.name !== undefined || data.pageBackground !== undefined,
    "At least one field (name or pageBackground) must be provided",
  );
export type UpdateBoardInput = z.infer<typeof UpdateBoardSchema>;
