import type { DecorKind } from "../schemas";

export type DecorTab = "doodles" | "lines";

export type DecorSvgShape =
  | {
      type: "path";
      d: string;
      strokeWidth: number;
      opacity?: number;
      transform?: string;
      strokeDasharray?: string;
    }
  | {
      type: "circle";
      cx: number;
      cy: number;
      r: number;
      strokeWidth: number;
      opacity?: number;
    };

export interface DecorDefinition {
  kind: DecorKind;
  tab: DecorTab;
  label: string;
  defaultSize: readonly [number, number];
  viewBox: string;
  preserveAspectRatio?: string;
  shapes: readonly DecorSvgShape[];
}

export const DOODLE_CATALOG: readonly DecorDefinition[] = [
  {
    kind: "sparkle",
    tab: "doodles",
    label: "4-Point Sparkle",
    defaultSize: [68, 68],
    viewBox: "0 0 80 80",
    shapes: [
      {
        type: "path",
        d: "M40 8 Q42 35 72 40 Q42 44 40 72 Q37 44 8 40 Q37 35 40 8 Z",
        strokeWidth: 2.8,
      },
      {
        type: "path",
        d: "M40 14 Q41 36 65 40 Q41 43 40 66 Q38 43 15 40 Q38 36 40 14 Z",
        strokeWidth: 1.3,
        opacity: 0.55,
        transform: "rotate(4 40 40)",
      },
      {
        type: "path",
        d: "M62 12 L64 20 M58 16 L68 16",
        strokeWidth: 2.2,
      },
    ],
  },
  {
    kind: "starCluster",
    tab: "doodles",
    label: "Star Trio",
    defaultSize: [92, 64],
    viewBox: "0 0 96 68",
    shapes: [
      {
        type: "path",
        d: "M26 10 L30 24 L44 26 L32 34 L36 48 L25 39 L14 47 L18 33 L7 25 L21 23 Z",
        strokeWidth: 2.4,
      },
      {
        type: "path",
        d: "M68 14 L70 22 L78 23 L71 28 L73 36 L67 31 L60 35 L63 27 L57 22 L65 21 Z",
        strokeWidth: 2.2,
      },
      {
        type: "path",
        d: "M56 44 L58 50 L64 51 L59 54 L60 60 L55 56 L50 59 L52 54 L47 50 L53 49 Z",
        strokeWidth: 2,
      },
    ],
  },
  {
    kind: "heart",
    tab: "doodles",
    label: "Doodle Heart",
    defaultSize: [64, 64],
    viewBox: "0 0 80 80",
    shapes: [
      {
        type: "path",
        d: "M40 66 C18 50 10 34 16 22 C21 12 34 13 40 24 C46 13 59 12 64 22 C70 34 62 50 40 66 Z",
        strokeWidth: 3,
      },
      {
        type: "path",
        d: "M40 63 C22 49 14 35 19 25 C23 16 34 17 40 26 C46 17 57 16 61 25 C66 35 58 49 40 63 Z",
        strokeWidth: 1.4,
        opacity: 0.55,
      },
    ],
  },
  {
    kind: "circle",
    tab: "doodles",
    label: "Hand Circle",
    defaultSize: [160, 110],
    viewBox: "0 0 160 110",
    preserveAspectRatio: "none",
    shapes: [
      {
        type: "path",
        d: "M24 22 C60 6 132 10 148 48 C160 78 122 104 68 100 C20 96 4 70 14 38 C22 16 66 10 118 18",
        strokeWidth: 3,
      },
    ],
  },
  {
    kind: "flower",
    tab: "doodles",
    label: "Daisy Doodle",
    defaultSize: [74, 74],
    viewBox: "0 0 80 80",
    shapes: [
      {
        type: "circle",
        cx: 40,
        cy: 40,
        r: 8,
        strokeWidth: 2.6,
      },
      {
        type: "path",
        d: "M40 31 C34 14 46 14 40 31 M49 40 C66 34 66 46 49 40 M40 49 C46 66 34 66 40 49 M31 40 C14 46 14 34 31 40",
        strokeWidth: 2.4,
      },
      {
        type: "path",
        d: "M46 34 C58 20 66 28 46 34 M46 46 C60 58 52 66 46 46 M34 46 C22 60 14 52 34 46 M34 34 C20 22 28 14 34 34",
        strokeWidth: 2.2,
      },
    ],
  },
  {
    kind: "leafSprig",
    tab: "doodles",
    label: "Leaf Sprig",
    defaultSize: [86, 108],
    viewBox: "0 0 88 112",
    shapes: [
      { type: "path", d: "M24 102 Q36 58 64 14", strokeWidth: 2.6 },
      { type: "path", d: "M31 82 Q12 72 16 58 Q30 62 31 82 Z", strokeWidth: 2.2 },
      { type: "path", d: "M40 62 Q62 62 66 46 Q48 44 40 62 Z", strokeWidth: 2.2 },
      { type: "path", d: "M49 44 Q32 32 38 18 Q52 24 49 44 Z", strokeWidth: 2.2 },
      { type: "path", d: "M58 28 Q74 26 76 14 Q62 14 58 28 Z", strokeWidth: 2.2 },
    ],
  },
  {
    kind: "burst",
    tab: "doodles",
    label: "Emphasis Rays",
    defaultSize: [74, 62],
    viewBox: "0 0 80 68",
    shapes: [
      {
        type: "path",
        d: "M40 8 L40 24 M14 18 L27 29 M66 18 L53 29 M8 44 L24 42 M72 44 L56 42 M22 60 L32 49 M58 60 L48 49",
        strokeWidth: 3,
      },
    ],
  },
  {
    kind: "spiral",
    tab: "doodles",
    label: "Loose Spiral",
    defaultSize: [72, 72],
    viewBox: "0 0 80 80",
    shapes: [
      {
        type: "path",
        d: "M40 40 C42 34 49 35 49 42 C49 51 36 53 31 45 C25 35 33 22 45 22 C60 22 66 39 58 53 C49 68 25 68 16 52 C8 37 16 14 38 10",
        strokeWidth: 2.8,
      },
    ],
  },
] as const;

export const LINE_CATALOG: readonly DecorDefinition[] = [
  {
    kind: "swirl",
    tab: "lines",
    label: "Wavy Underline",
    defaultSize: [144, 42],
    viewBox: "0 0 150 44",
    shapes: [
      { type: "path", d: "M8 28 Q36 10 68 24 T138 18", strokeWidth: 3.2 },
      { type: "path", d: "M12 34 Q42 18 74 29 T142 23", strokeWidth: 1.5, opacity: 0.6 },
    ],
  },
  {
    kind: "zigzag",
    tab: "lines",
    label: "Zigzag Line",
    defaultSize: [148, 34],
    viewBox: "0 0 150 34",
    shapes: [
      {
        type: "path",
        d: "M6 24 L20 10 L35 25 L50 9 L66 24 L82 10 L98 25 L114 9 L130 24 L144 12",
        strokeWidth: 2.8,
      },
    ],
  },
  {
    kind: "scallop",
    tab: "lines",
    label: "Scallop Trim",
    defaultSize: [152, 32],
    viewBox: "0 0 154 34",
    shapes: [
      {
        type: "path",
        d: "M6 24 Q18 4 30 24 Q42 4 54 24 Q66 4 78 24 Q90 4 102 24 Q114 4 126 24 Q138 4 148 24",
        strokeWidth: 2.6,
      },
    ],
  },
  {
    kind: "bracket",
    tab: "lines",
    label: "Curly Brace",
    defaultSize: [46, 128],
    viewBox: "0 0 48 130",
    shapes: [
      {
        type: "path",
        d: "M34 8 C18 10 22 44 18 54 C15 62 8 65 8 65 C8 65 15 68 18 76 C22 86 18 120 34 122",
        strokeWidth: 3,
      },
    ],
  },
  {
    kind: "dottedLine",
    tab: "lines",
    label: "Dotted Divider",
    defaultSize: [154, 24],
    viewBox: "0 0 156 26",
    shapes: [
      {
        type: "path",
        d: "M8 13 Q78 9 148 14",
        strokeWidth: 3.6,
        strokeDasharray: "2 12",
      },
    ],
  },
  {
    kind: "sketchRule",
    tab: "lines",
    label: "Sketchy Rule",
    defaultSize: [160, 26],
    viewBox: "0 0 160 28",
    shapes: [
      { type: "path", d: "M6 12 Q80 8 154 13", strokeWidth: 2.6 },
      { type: "path", d: "M10 18 Q82 15 150 19", strokeWidth: 1.4, opacity: 0.6 },
    ],
  },
] as const;

export const DECOR_CATALOG: readonly DecorDefinition[] = [
  ...DOODLE_CATALOG,
  ...LINE_CATALOG,
] as const;

const DECOR_MAP: Record<DecorKind, DecorDefinition> = Object.fromEntries(
  DECOR_CATALOG.map((item) => [item.kind, item]),
) as Record<DecorKind, DecorDefinition>;

export function getDecorDefinition(kind: DecorKind): DecorDefinition {
  return DECOR_MAP[kind];
}
