import type { FontId, PageBackground } from "./schemas";

export const DARK_INK = "#231f1d";
export const LIGHT_INK = "#f4efe6";

export const DEFAULT_PAGE_COLOR = "#f6f1e7";

export const DEFAULT_PAGE_BACKGROUND: PageBackground = {
  mode: "color",
  color: DEFAULT_PAGE_COLOR,
  fit: "cover",
  dim: 0.45,
  pattern: "dot",
};

export const INK_COLORS = [
  "#231f1d",
  "#f4efe6",
  "#c85a3a",
  "#b4832c",
  "#4b7f66",
  "#5b5fc7",
  "#c44b82",
  "#8b5cf6",
] as const;

export const PAPER_COLORS = [
  "transparent",
  "#fef3c7",
  "#f5efe6",
  "#e6efe8",
  "#fce7f3",
  "#1e2028",
] as const;

export const PAGE_BG_LIGHT_SWATCHES = [
  "#f6f1e7",
  "#faf9f6",
  "#ebe3d5",
  "#f2e7e5",
  "#e3eae4",
] as const;

export const PAGE_BG_DARK_SWATCHES = [
  "#1a1715",
  "#0d0e11",
  "#111815",
  "#131826",
  "#3b231c",
] as const;

export const PAGE_BG_SWATCHES = [
  ...PAGE_BG_LIGHT_SWATCHES,
  ...PAGE_BG_DARK_SWATCHES,
] as const;

export interface FontDefinition {
  id: FontId;
  label: string;
  fontFamily: string;
  fontStyle?: "italic" | "normal";
  letterSpacing?: string;
}

export const FONT_DEFINITIONS: Record<FontId, FontDefinition> = {
  hand: {
    id: "hand",
    label: "Caveat (Handwritten)",
    fontFamily: '"Caveat", "Bradley Hand", cursive',
  },
  script: {
    id: "script",
    label: "Reenie Beanie (Pencil)",
    fontFamily: '"Reenie Beanie", "Caveat", cursive',
    letterSpacing: "0.02em",
  },
  marker: {
    id: "marker",
    label: "Permanent Marker",
    fontFamily: '"Permanent Marker", "Comic Sans MS", cursive',
  },
  serif: {
    id: "serif",
    label: "Playfair (Editorial Serif)",
    fontFamily: '"Playfair Display", Georgia, serif',
  },
  italic: {
    id: "italic",
    label: "Cormorant (Romantic Italic)",
    fontFamily: '"Cormorant Garamond", Georgia, serif',
    fontStyle: "italic",
  },
  display: {
    id: "display",
    label: "Fraunces (Vintage Display)",
    fontFamily: '"Fraunces", Georgia, serif',
  },
  mono: {
    id: "mono",
    label: "Space Mono (Typewriter)",
    fontFamily: '"Space Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  sans: {
    id: "sans",
    label: "Inter (Clean Sans)",
    fontFamily: '-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif',
  },
};

export const FONT_LIST: FontDefinition[] = Object.values(FONT_DEFINITIONS);

export const PT_MIN = 8;
export const PT_MAX = 96;

export const ZOOM_MIN = 0.35;
export const ZOOM_MAX = 2.4;

export const CHROME_TOKENS = {
  accent: "#6366f1",
  accentHover: "#4f46e5",
  dangerText: "#fda4af",
  pillBg: "rgba(22, 24, 29, 0.88)",
  toolbarBg: "rgba(22, 24, 29, 0.9)",
  popoverBg: "rgba(20, 22, 27, 0.96)",
  drawerBg: "rgba(18, 20, 24, 0.96)",
  cardBg: "#20232b",
  textPrimary: "#f4f4f5",
  textSecondary: "#e4e4e7",
  textMuted: "#a1a1aa",
} as const;
