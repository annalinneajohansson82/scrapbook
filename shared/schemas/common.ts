import { z } from "zod";

export const FontIdSchema = z.enum([
  "hand",
  "script",
  "marker",
  "serif",
  "italic",
  "display",
  "mono",
  "sans",
]);
export type FontId = z.infer<typeof FontIdSchema>;

export const PaperPatternSchema = z.enum(["dot", "lined", "graph", "none"]);
export type PaperPattern = z.infer<typeof PaperPatternSchema>;

export const PhotoFrameSchema = z.enum(["none", "polaroid", "taped", "torn"]);
export type PhotoFrame = z.infer<typeof PhotoFrameSchema>;

export const SectionBorderSchema = z.enum([
  "sketch",
  "dashed",
  "dotted",
  "solid",
  "double",
  "corners",
  "none",
]);
export type SectionBorder = z.infer<typeof SectionBorderSchema>;

export const SectionLabelStyleSchema = z.enum([
  "tape",
  "pill",
  "tab",
  "underline",
  "plain",
]);
export type SectionLabelStyle = z.infer<typeof SectionLabelStyleSchema>;

export const ArrowStyleSchema = z.enum([
  "curved",
  "swoosh",
  "straight",
  "double",
  "dashed",
  "loop",
]);
export type ArrowStyle = z.infer<typeof ArrowStyleSchema>;

export const BrushStyleSchema = z.enum(["pen", "marker", "highlighter"]);
export type BrushStyle = z.infer<typeof BrushStyleSchema>;

export const ArrowBrushStyleSchema = z.enum(["pen", "marker"]);
export type ArrowBrushStyle = z.infer<typeof ArrowBrushStyleSchema>;

export const DecorKindSchema = z.enum([
  // Doodles (8)
  "sparkle",
  "starCluster",
  "heart",
  "circle",
  "flower",
  "leafSprig",
  "burst",
  "spiral",
  // Lines & Dividers (6)
  "swirl",
  "zigzag",
  "scallop",
  "bracket",
  "dottedLine",
  "sketchRule",
]);
export type DecorKind = z.infer<typeof DecorKindSchema>;

export const LibraryItemTypeSchema = z.enum(["image", "video", "bookmark", "note"]);
export type LibraryItemType = z.infer<typeof LibraryItemTypeSchema>;

export const AssetBucketSchema = z.enum(["originals", "thumbs"]);
export type AssetBucket = z.infer<typeof AssetBucketSchema>;

/**
 * Relative MediaStore key (e.g. "originals/<uuid>.png" or "thumbs/<uuid>.webp").
 * Rejects absolute paths, URL origins, and path traversal segments.
 */
export const RelativeAssetKeySchema = z
  .string()
  .regex(
    /^(originals|thumbs)\/[a-zA-Z0-9._-]+$/,
    "Asset key must be a relative MediaStore key under originals/ or thumbs/",
  );

export const FontSizePtSchema = z.number().min(8).max(96);

export const IsoTimestampSchema = z.string().min(1);
export const UuidSchema = z.string().uuid();
