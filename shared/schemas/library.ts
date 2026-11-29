import { z } from "zod";
import {
  IsoTimestampSchema,
  LibraryItemTypeSchema,
  RelativeAssetKeySchema,
  UuidSchema,
} from "./common";

export const LibraryItemSchema = z.object({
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
  tags: z.array(z.string()),
  boardUsageCount: z.number().int().nonnegative().default(0),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
});
export type LibraryItem = z.infer<typeof LibraryItemSchema>;

export const UpdateLibraryItemSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  sourceUrl: z.string().url().nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(60)).optional(),
  content: z.string().nullable().optional(),
});
export type UpdateLibraryItemInput = z.infer<typeof UpdateLibraryItemSchema>;

export const LibraryQuerySchema = z.object({
  q: z.string().optional(),
  tag: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(40),
  updatedSince: z.string().optional(),
});
export type LibraryQuery = z.infer<typeof LibraryQuerySchema>;

export const TagSummarySchema = z.object({
  name: z.string(),
  count: z.number().int().nonnegative(),
});
export type TagSummary = z.infer<typeof TagSummarySchema>;

export const LibraryListResponseSchema = z.object({
  items: z.array(LibraryItemSchema),
  nextCursor: z.string().nullable(),
  tags: z.array(TagSummarySchema),
  total: z.number().int().nonnegative(),
});
export type LibraryListResponse = z.infer<typeof LibraryListResponseSchema>;

export const CapturePayloadSchema = z.object({
  url: z.string().url().optional(),
  text: z.string().optional(),
  title: z.string().trim().max(300).optional(),
  tags: z.array(z.string().trim().min(1).max(60)).optional(),
  boardId: UuidSchema.optional(),
  x: z.number().optional(),
  y: z.number().optional(),
});
export type CapturePayload = z.infer<typeof CapturePayloadSchema>;
