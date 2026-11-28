# Scrapbook v1 — Technical & UI Prototype Exploration Notes

Verified directly against `/home/anna/scrapbook` (branch `feat/scrapbook-v1`, prototype branch `prototype/junk-journal-ui:moodboard-prototype.html`, commit `8807888`) and the live Linux WSL2 runtime environment.

---

## 1. UI Prototype (Variant A) — Exact Design & SVG Reference

### 1.1 Palette, Paper Defaults, Swatches & Ink Adaptation

- **Default Board Page Background:**
  ```ts
  { mode: "color", color: "#f6f1e7", imageAssetKey: undefined, fit: "cover", dim: 0.45, pattern: "dot" }
  ```
- **Default Polarity Ink Constants:**
  - `DARK_INK = "#231f1d"` (default on light paper)
  - `LIGHT_INK = "#f4efe6"` (default on dark paper or background image)
- **Ink Color Swatches (`INK_COLORS`, 8 total):**
  ```ts
  ["#231f1d", "#f4efe6", "#c85a3a", "#b4832c", "#4b7f66", "#5b5fc7", "#c44b82", "#8b5cf6"]
  ```
  *(Note: Section color picker in prototype showed `INK_COLORS.slice(0, 7)`, or expose all 8 consistently.)*
- **Note Card Paper Swatches (`PAPER_COLORS`, 6 total):**
  ```ts
  ["transparent", "#fef3c7", "#f5efe6", "#e6efe8", "#fce7f3", "#1e2028"]
  ```
  - Transparent swatch button fill: `repeating-conic-gradient(#555 0% 25%, #222 0% 50%) 50% / 8px 8px`
- **Page Background Curated Swatches (10 total — 5 light, 5 dark):**
  - Light: `#f6f1e7`, `#faf9f6`, `#ebe3d5`, `#f2e7e5`, `#e3eae4`
  - Dark: `#1a1715`, `#0d0e11`, `#111815`, `#131826`, `#3b231c`
  - Plus custom `<input type="color">` picker (`+` dashed circle).
- **Variant A Floating Chrome Tokens:**
  - Accent / active / selection outline: `#6366f1` (hover `#4f46e5`, glow `rgba(99,102,241,0.45)` / `0.5`)
  - Delete / danger text: `#fda4af`
  - Floating pills (`va-pill`): `background: rgba(22, 24, 29, 0.88)`, `border: 1px solid rgba(255,255,255,0.1)`, `backdrop-filter: blur(14px)`, `border-radius: 999px`, `box-shadow: 0 10px 30px rgba(0,0,0,0.45)`, `padding: 6px 10px`
  - Left toolbar (`va-left-tools`): `background: rgba(22, 24, 29, 0.9)`, `border: 1px solid rgba(255,255,255,0.1)`, `backdrop-filter: blur(14px)`, `border-radius: 16px`, `padding: 6px`, `box-shadow: 0 12px 32px rgba(0,0,0,0.5)`
  - Popovers (`va-bg-popover`, `va-decor-popover`): `background: rgba(20, 22, 27, 0.96)`, `border: 1px solid rgba(255,255,255,0.12)`, `backdrop-filter: blur(18px)`, `border-radius: 14px`, `box-shadow: 0 18px 44px rgba(0,0,0,0.58)`, `color: #f4f4f5`
  - Ink pill (`va-ink-pill`): `background: rgba(20, 22, 27, 0.94)`, `backdrop-filter: blur(14px)`, `border-radius: 14px`, `padding: 10px`
  - Library drawer (`va-drawer`): `width: 360px` (expanded: `width: 100%`), `background: rgba(18, 20, 24, 0.96)`, `border-left: 1px solid rgba(255,255,255,0.1)`, `backdrop-filter: blur(18px)`, `box-shadow: -16px 0 40px rgba(0,0,0,0.5)`
  - Library card (`lib-card`): `background: #20232b`, `border: 1px solid rgba(255,255,255,0.08)`, `border-radius: 10px`
  - Text tokens on dark chrome: primary `#f4f4f5` / `#fff`, secondary `#e4e4e7`, muted `#a1a1aa`

### 1.2 Luminance Formula & Default Ink Adaptation

```ts
export function isColorDark(hex: string): boolean {
  const h = String(hex || "").replace("#", "");
  if (h.length !== 6) return false;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 < 145;
}

export function isBoardDark(bg: PageBackground | undefined): boolean {
  if (!bg) return false;
  if (bg.mode === "image" && bg.imageAssetKey) return true;
  return isColorDark(bg.color);
}
```

- **Adaptation rule (`adaptBoardInkForBg`):** When `wasDark !== nowDark`:
  - `fromInk = wasDark ? LIGHT_INK : DARK_INK`
  - `toInk = nowDark ? LIGHT_INK : DARK_INK`
  - Case-insensitive exact match swap (`col.toLowerCase() === fromInk.toLowerCase() ? toInk : col`) on:
    - `decor.color`
    - `arrow.color`
    - `stroke.color`
    - `section.borderColor` and `section.labelColor`
    - `note.textColor` **only when** `note.bgColor === "transparent"`
    - active UI `inkColor`
  - Custom accent colors (anything other than `fromInk`) are left untouched.
- **Board switch ink sync (`syncDefaultInkToBoard`):** When switching boards, if active `inkColor` is either `DARK_INK` or `LIGHT_INK`, snap it to the newly active board's default ink.

### 1.3 Paper Pattern & Background Image Layers

Layered inside `.canvas-viewport` (`z-index: 0`, `pointer-events: none`) beneath `.canvas-world` (`z-index: 1`):
1. **Background Image (`.canvas-bg-image`)** when `mode === "image"` and image present:
   - `background-size: fit === "tile" ? "260px auto" : "cover"`
   - `background-repeat: fit === "tile" ? "repeat" : "no-repeat"`
   - `background-position: center`
2. **Dim Overlay Scrim (`.canvas-bg-scrim`)** when image active:
   - `background: rgba(10, 11, 14, ${dim ?? 0.45})` (slider `min="0" max="0.85" step="0.05"`)
3. **Paper Pattern Overlay (`.canvas-bg-grid`)** when `pattern !== "none"`:
   - Line color adapts to polarity:
     - Light page (`!isBoardDark(bg)`): `lineCol = "rgba(45,38,30,0.12)"`
     - Dark page / image (`isBoardDark(bg)`): `lineCol = "rgba(255,255,255,0.1)"`
     *(Note: prototype line 2253 used `> 155` for `isLightColor` separately from `< 145` in `isColorDark`; unifying both on `!isBoardDark(bg)` removes the 145–155 gap.)*
   - **`dot`:** `background-image: radial-gradient(${lineCol} 1.2px, transparent 1.2px); background-size: 26px 26px;`
   - **`lined`:** `background-image: repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, ${lineCol} 31px, ${lineCol} 32px);`
   - **`graph`:** `background-image: linear-gradient(to right, ${lineCol} 1px, transparent 1px), linear-gradient(to bottom, ${lineCol} 1px, transparent 1px); background-size: 28px 28px;`
   - **`none`:** no grid element rendered.

### 1.4 The 8 Journal Fonts (`FontId`)

**Google Fonts URL (verified from `moodboard-prototype.html` line 9):**
```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&family=Cormorant+Garamond:ital,wght@0,600;1,600&family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Inter:wght@400;500;600;700&family=Permanent+Marker&family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=Reenie+Beanie&family=Space+Mono:wght@400;700&display=swap" rel="stylesheet" />
```
*(Prototype line 9 loads the 7 display/handwriting/serif/mono families and relies on system `Inter` for `sans`; adding `Inter:wght@400;500;600;700` guarantees consistent rendering on Linux/WSL where Inter is not installed locally.)*

| `FontId` | Label | Exact CSS `font-family` & Extra Rules |
|---|---|---|
| `hand` | Caveat (Handwritten) | `"Caveat", "Bradley Hand", cursive` |
| `script` | Reenie Beanie (Pencil) | `"Reenie Beanie", "Caveat", cursive` + `letter-spacing: 0.02em;` |
| `marker` | Permanent Marker | `"Permanent Marker", "Comic Sans MS", cursive` |
| `serif` | Playfair (Editorial Serif) | `"Playfair Display", Georgia, serif` |
| `italic` | Cormorant (Romantic Italic) | `"Cormorant Garamond", Georgia, serif` + `font-style: italic;` |
| `display` | Fraunces (Vintage Display) | `"Fraunces", Georgia, serif` |
| `mono` | Space Mono (Typewriter) | `"Space Mono", ui-monospace, SFMono-Regular, Menlo, monospace` |
| `sans` | Inter (Clean Sans) | `-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif` |

**Typography `pt` Stepper (`.pt-stepper`):**
- Pill control: `− | <input type="number" min="8" max="96"> pt | +` (Polaroid caption & section used `8`–`72` in prototype, spec standardizes `8pt`–`96pt` across all text surfaces).
- Applied directly as CSS `font-size: ${sizePt}pt;`.

### 1.5 Variant A Floating Chrome Layout

- **Top Bar (`.va-top-bar`):** `position: fixed; top: 16px; left: 16px; right: 16px; display: flex; justify-content: space-between; pointer-events: none; z-index: 50;`
  - **Top-Left Pill:** Brand mark `✦`, Board `<select>` switcher + item count, plus v1 board actions: `+ New`, `Rename`, `Delete` (disabled or guarded when deleting last/active board so state is never orphaned).
  - **Top-Right Pill:** `🎨 Background` (toggles `.va-bg-popover` at `top: 66px; right: 16px; width: 290px`), `+ Capture / Paste`, `Bookmarklet` (per Ticket 09), and `Library (N)` (toggles slide-out right drawer; opening drawer closes BG popover and vice versa).
- **Left Floating Toolbar (`.va-left-tools`):** `position: fixed; left: 16px; top: 50%; transform: translateY(-50%); z-index: 50;`
  - Vertical stack of `38×38px` (`border-radius: 10px`) tool buttons:
    1. `select` (`↖`, Select & Move)
    2. `pan` (`✋`, Pan Canvas)
    3. `section` (`▢`, Labeled Section)
    4. `note` (`📝`, Board Note)
    5. `arrow` (`↗`, Arrow Connector — opens `.va-decor-popover` at `left: 72px; top: 50%` with 6 arrow previews, ink colors, `pen`/`marker` toggle)
    6. `pen` (`✎`, Freehand Sketch — opens `.va-ink-pill` at `left: 72px; top: 50%` with ink colors + `pen`/`marker`/`highlighter` toggle)
    - Divider (`.va-tool-sep`)
    7. `decor` (`✦`, opens `Doodles & Lines` popover at `left: 72px; top: 50%; width: 274px; max-height: 76vh`)
- **Floating Contextual Selection Bar (`.va-pill.va-context-bar`):**
  - `position: fixed; top: 70px; left: 50%; transform: translateX(-50%); z-index: 60; max-width: 92vw; flex-wrap: wrap; justify-content: center; gap: 4px; padding: 5px 8px;`
  - Shown when a single entity is selected (plus multi-select Remove action):
    - **Placement:** title, `Frame: <style>`, (if `polaroid`: caption font `<select>` + `pt` stepper), `Crop`/`Uncrop`, `Caption`, `Set as BG`, `↑`, `↓`, `Remove`
    - **Note:** font `<select>`, `pt` stepper, text color (`A`) 8 swatches, paper BG (`BG`) 6 swatches (incl. `transparent`), `↑`, `↓`, `Save to Library`, `Remove`
    - **Section:** border `<select>` (7), heading look `<select>` (5), font `<select>` (8), `pt` stepper, color swatches, `Rename`, `Remove`
    - **Arrow:** style `<select>` (6), `⇄ Flip`, `Fine Pen`/`Marker` toggle, ink color swatches, `Remove`
    - **Decor:** ink color swatches, `↑`, `↓`, `Remove`
- **Bottom-Right Zoom Pill (`.va-pill.va-zoom-pill`):**
  - `position: fixed; right: 16px; bottom: 16px; z-index: 50; transition: right 0.22s ease;`
  - Shifts to `right: 376px` when Library drawer is open (and not expanded).
  - Controls: `−` (`* 0.87`), `${Math.round(zoom * 100)}%` (resets camera), `+` (`* 1.15`). Zoom bounds: `0.35`–`2.4`. Wheel zoom factor: `1.08` / `0.92` anchored to cursor.
- **Right Slide-Out Library Drawer (`.va-drawer`):**
  - `position: fixed; top: 0; right: 0; bottom: 0; width: 360px; z-index: 55; transform: translateX(100%);`
  - `.open`: `transform: translateX(0);`
  - `.expanded`: `width: 100%; border-left: none;`
  - Header: title + count, `Sync` + Inbox Settings buttons (Ticket 10), Upload button, `Full Screen` / `Split Drawer` toggle, `✕` close, search input, clickable tag chips (`All`, `#tag...`).
  - Masonry grid (`.va-masonry`): `column-count: 2; column-gap: 10px; padding: 14px;` in drawer mode; `column-count: 5; column-gap: 14px; padding: 20px 28px 80px;` when expanded.

### 1.6 Placement Photo Frames (`none`, `polaroid`, `taped`, `torn`)

- **Base Node (`.canvas-node` / `.canvas-node-inner`):**
  - `border-radius: 8px; overflow: hidden;`, selected gets `outline: 2px solid #6366f1; outline-offset: 2px;`.
  - Handles when selected: `.handle-resize` (`right: -6px; bottom: -6px; 13×13px; border-radius: 3px; background: #fff; border: 2px solid #6366f1;`), `.handle-rotate` (`top: -26px; left: 50%; 14×14px` circle + `1.5×12px` stem).
- **`polaroid` (`.canvas-node.frame-polaroid .canvas-node-inner`):**
  - `display: flex; flex-direction: column; background: #faf6ee; padding: 10px 10px 0 10px; border-radius: 3px; box-shadow: 0 14px 32px rgba(0,0,0,0.4), 0 1px 3px rgba(0,0,0,0.22);`
  - `.polaroid-photo`: `flex: 1; min-height: 0; position: relative; overflow: hidden; border-radius: 1px; box-shadow: inset 0 0 0 1px rgba(0,0,0,0.1);`
  - `.polaroid-chin`: `min-height: 44px; padding: 6px 6px 9px; display: flex; align-items: center; justify-content: center; text-align: center; color: #2f2822; line-height: 1.15; cursor: text; word-break: break-word;` (font class `font-${captionFont}`, inline `font-size: ${captionSizePt}pt`).
  - Empty placeholder: `.polaroid-placeholder` (`font-size: 13px; opacity: 0.34; font-style: italic;` — `"double-click to write…"`).
  - **Key invariant:** Caption renders strictly inside `.polaroid-chin` below `.polaroid-photo`, never overlaying the photo.
- **`taped` (`.canvas-node.frame-taped`):**
  - Renders two `.frame-tape-strip` divs outside `.canvas-node-inner` (`z-index: 10; pointer-events: none`):
    ```css
    .frame-tape-strip {
      position: absolute; width: 66px; height: 20px;
      background: repeating-linear-gradient(45deg, rgba(244,211,161,0.72), rgba(244,211,161,0.72) 6px, rgba(232,184,120,0.56) 6px, rgba(232,184,120,0.56) 12px);
      box-shadow: 0 1px 4px rgba(0,0,0,0.2); pointer-events: none; z-index: 10;
    }
    .frame-tape-left { top: -8px; left: -14px; transform: rotate(-28deg); }
    .frame-tape-right { top: -8px; right: -14px; transform: rotate(24deg); }
    ```
- **`torn` (`.canvas-node.frame-torn .canvas-node-inner`):**
  ```css
  border-radius: 2px;
  clip-path: polygon(
    1% 2%, 8% 0%, 16% 2%, 25% 0%, 34% 2%, 44% 0%, 54% 2%, 63% 0%, 73% 2%, 83% 0%, 92% 2%, 99% 1%,
    100% 10%, 98% 20%, 100% 32%, 98% 45%, 100% 58%, 99% 72%, 100% 85%, 99% 98%,
    91% 100%, 82% 98%, 71% 100%, 60% 98%, 49% 100%, 38% 98%, 27% 100%, 17% 98%, 7% 100%, 1% 98%,
    0% 87%, 2% 74%, 0% 60%, 2% 46%, 0% 33%, 2% 18%
  );
  filter: drop-shadow(0 8px 16px rgba(0,0,0,0.35));
  ```
- **Non-destructive Crop:**
  - Schema: `crop?: { x: number; y: number; scale: number } | null` (prototype toggled `scale(1.38)` around center; CSS transform `translate(${crop.x}%, ${crop.y}%) scale(${crop.scale})` inside overflow-hidden image wrapper generalizes cleanly with default `{ x: 0, y: 0, scale: 1.38 }`).

### 1.7 Section Border Styles (7) & Heading Looks (5)

Base section: `position: absolute; border-radius: 12px; background: rgba(128,128,128,0.04);`

**7 Border Styles:**
1. `sketch` (Hand-Drawn): `border: none;` + SVG overlay (`.canvas-section-svg-border`, `inset: -3px; width: calc(100% + 6px); height: calc(100% + 6px); viewBox="0 0 200 140" preserveAspectRatio="none"`):
   ```xml
   <path d="M4,8 Q100,2 195,7 Q199,70 194,134 Q100,138 6,133 Q1,70 4,8 Z" fill="none" stroke="${col}" stroke-width="2.2" vector-effect="non-scaling-stroke" stroke-linecap="round" opacity="0.82"/>
   <path d="M7,5 Q102,9 197,5 Q194,72 197,136 Q98,132 3,136 Q6,68 7,5 Z" fill="none" stroke="${col}" stroke-width="1.1" vector-effect="non-scaling-stroke" opacity="0.42"/>
   ```
2. `corners` (Photo Corners): `border: none;` + SVG overlay (`viewBox="0 0 200 140" preserveAspectRatio="none"`):
   ```xml
   <path d="M4,24 L4,4 L24,4 M176,4 L196,4 L196,24 M196,116 L196,136 L176,136 M24,136 L4,136 L4,116" fill="none" stroke="${col}" stroke-width="3" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round" opacity="0.88"/>
   ```
3. `dashed`: `border: 2px dashed ${bCol};`
4. `dotted`: `border: 2px dotted ${bCol};`
5. `solid`: `border: 2px solid ${bCol};`
6. `double` (Double Frame): `border: 4px double ${bCol};`
7. `none` (Borderless): `border: none;`

**5 Heading Looks (`.canvas-section-label`):**
1. `tape` (Masking Tape): `top: -16px; left: 16px; padding: 3px 14px; border-radius: 2px; background: rgba(242, 204, 143, 0.84); color: #2a2118 !important; transform: rotate(-1.4deg); box-shadow: 0 2px 6px rgba(0,0,0,0.22);`
2. `pill` (Soft Pill): `top: -32px; left: 6px; padding: 3px 11px; border-radius: 999px; background: rgba(99,102,241,0.18);`
3. `tab` (Folder Tab): `top: -28px; left: 12px; padding: 4px 14px 3px; border-radius: 8px 8px 0 0; border: 1.5px solid currentColor; border-bottom: none; background: rgba(128,128,128,0.12);`
4. `underline` (Underlined): `top: -32px; left: 4px; padding: 2px 4px; background: transparent; border-bottom: 2px solid currentColor; border-radius: 0;`
5. `plain` (Plain Text): `top: -30px; left: 4px; padding: 2px 4px; background: transparent;`

### 1.8 Exact SVG Formulas — Hand-Drawn Arrows, Doodles & Lines, Freehand Strokes

#### Contrast-Adaptive Preview Wells (used by both Arrow & Doodles/Lines popovers)
```ts
const wellClass = isColorDark(activeInkColor) ? "on-light" : "on-dark";
```
- `.preview-well`: `width: 100%; height: 36px; border-radius: 6px; display: flex; align-items: center; justify-content: center; padding: 3px 6px;`
- `.preview-well.on-light`: `background: #f3ede2;`
- `.preview-well.on-dark`: `background: rgba(0, 0, 0, 0.32);`

#### Hand-Drawn Arrows (6 Styles) — Live Canvas Geometry (`renderHandDrawnArrowSVG`)
SVG layer spans `-4000..4000` (offset `ox = 4000`), `z-index: 25`, `pointer-events: none` except `.interactive-svg { pointer-events: stroke; cursor: pointer; }`.
- Inputs: `x1, y1, x2, y2`, `style` (`curved` | `swoosh` | `straight` | `double` | `dashed` | `loop`), `flip` (`1 | -1`), `color`, `brush` (`pen` | `marker`).
- Offset coords: `X1 = x1 + 4000`, `Y1 = y1 + 4000`, `X2 = x2 + 4000`, `Y2 = y2 + 4000`
- Vectors: `dx = X2 - X1`, `dy = Y2 - Y1`, `dist = Math.hypot(dx, dy) || 1`, normal `nx = -dy / dist`, `ny = dx / dist`
- Bend:
  - `straight`: `4 * flip`
  - `swoosh`: `Math.min(115, dist * 0.42) * flip`
  - `curved` / `double` / `dashed`: `Math.min(54, dist * 0.2) * flip`
- Quadratic control point: `cx = (X1 + X2) / 2 + nx * bend`, `cy = (Y1 + Y2) / 2 + ny * bend`
  - `mainPath = M${X1},${Y1} Q${cx},${cy} ${X2},${Y2}`
  - `ghostPath = M${X1+1},${Y1-1} Q${cx-1.5},${cy+1.5} ${X2-0.5},${Y2+0.5}` (suppressed for `dashed` and `loop`; rendered at `stroke-width: sw * 0.46`, `opacity: 0.52`)
  - `endTangentX = X2 - cx`, `endTangentY = Y2 - cy`
- Special case `loop`:
  - `mx = (X1 + X2) / 2`, `my = (Y1 + Y2) / 2`, `ux = dx / dist`, `uy = dy / dist`
  - `r = Math.min(28, Math.max(14, dist * 0.16))`
  - `p1 = (mx + ux*r + nx*r*1.4*flip, my + uy*r + ny*r*1.4*flip)`
  - `p2 = (mx - ux*r + nx*r*1.4*flip, my - uy*r + ny*r*1.4*flip)`
  - `mainPath = M${X1},${Y1} C${p1x},${p1y} ${p2x},${p2y} ${X2},${Y2}`
  - `ghostPath = ""`, `endTangentX = X2 - p2x`, `endTangentY = Y2 - p2y`
- Arrowhead at `(X2, Y2)`:
  - `headLen = Math.min(18, Math.max(11, dist * 0.22))`
  - `angEnd = Math.atan2(endTangentY, endTangentX)`
  - `h1 = (X2 - headLen * cos(angEnd - 0.52), Y2 - headLen * sin(angEnd - 0.52))`
  - `h2 = (X2 - headLen * cos(angEnd + 0.46), Y2 - headLen * sin(angEnd + 0.46))`
  - Organic curved head: `M${h1x},${h1y} Q${(X2+h1x)/2+1},${(Y2+h1y)/2-1} ${X2},${Y2} Q${(X2+h2x)/2-1},${(Y2+h2y)/2+1} ${h2x},${h2y}`
- Start arrowhead (only when `style === "double"`):
  - `angStart = Math.atan2(Y1 - cy, X1 - cx)`
  - `s1 = (X1 - headLen * cos(angStart - 0.52), Y1 - headLen * sin(angStart - 0.52))`
  - `s2 = (X1 - headLen * cos(angStart + 0.46), Y1 - headLen * sin(angStart + 0.46))`
  - `M${s1x},${s1y} L${X1},${Y1} L${s2x},${s2y}`
- Stroke width & hit area:
  - `sw = brush === "marker" ? 4.2 : 2.6`
  - `dashed` adds `stroke-dasharray="9 7"`
  - Selection halo: `<path d="${mainPath}" stroke="#6366f1" stroke-width="${sw + 7}" opacity="0.28" />`
  - Invisible hit target: `<path d="${mainPath}" stroke="transparent" stroke-width="22" class="interactive-svg" />`
  - Selected endpoint handles (`.arrow-endpoint-handle`): `12×12px` white circles with `2.5px solid #6366f1`, `transform: translate(-50%, -50%)`, `z-index: 40`, placed at `(x1, y1)` and `(x2, y2)`.

#### Arrow Preview Card SVGs (`viewBox="0 0 120 46"`, `stroke-width="2.8"`)
| `id` | Label | Paths |
|---|---|---|
| `curved` | Curved Sketch | `M12 34 Q58 10 106 24` + head `M93 13 L107 24 L92 32` |
| `swoosh` | High Arc | `M10 40 Q56 -4 108 26` + ghost `M12 42 Q58 0 106 28` (`sw=1.2, op=0.55`) + head `M96 13 L109 27 L92 33` |
| `straight` | Straight Sketch | `M12 24 Q60 21 106 24` + head `M93 14 L107 24 L93 34` |
| `double` | Two-Way Arrow | `M16 24 Q60 15 104 24` + heads `M27 14 L14 24 L27 33 M93 14 L106 24 L93 33` |
| `dashed` | Dashed Trail | `M12 33 Q58 10 106 24` (`stroke-dasharray="7 6"`) + head `M93 13 L107 24 L92 32` |
| `loop` | Curly Loop | `M10 26 C46 6 66 28 50 36 C36 42 32 22 52 16 C72 10 92 22 106 32` + head `M92 34 L107 33 L103 19` |

#### Doodles (8) & Lines/Dividers (6) Catalog (`renderDecorSVG`)
**Tab 1 — Doodles (8):**
| `kind` | Label | Default `[w, h]` | `viewBox` | Exact SVG Elements (`fill="none"`, `stroke="${c}"`) |
|---|---|---|---|---|
| `sparkle` | 4-Point Sparkle | `[68, 68]` | `0 0 80 80` | `M40 8 Q42 35 72 40 Q42 44 40 72 Q37 44 8 40 Q37 35 40 8 Z` (`sw=2.8`); `M40 14 Q41 36 65 40 Q41 43 40 66 Q38 43 15 40 Q38 36 40 14 Z` (`sw=1.3, op=0.55, transform="rotate(4 40 40)"`); `M62 12 L64 20 M58 16 L68 16` (`sw=2.2`) |
| `starCluster` | Star Trio | `[92, 64]` | `0 0 96 68` | `M26 10 L30 24 L44 26 L32 34 L36 48 L25 39 L14 47 L18 33 L7 25 L21 23 Z` (`sw=2.4`); `M68 14 L70 22 L78 23 L71 28 L73 36 L67 31 L60 35 L63 27 L57 22 L65 21 Z` (`sw=2.2`); `M56 44 L58 50 L64 51 L59 54 L60 60 L55 56 L50 59 L52 54 L47 50 L53 49 Z` (`sw=2`) |
| `heart` | Doodle Heart | `[64, 64]` | `0 0 80 80` | `M40 66 C18 50 10 34 16 22 C21 12 34 13 40 24 C46 13 59 12 64 22 C70 34 62 50 40 66 Z` (`sw=3`); `M40 63 C22 49 14 35 19 25 C23 16 34 17 40 26 C46 17 57 16 61 25 C66 35 58 49 40 63 Z` (`sw=1.4, op=0.55`) |
| `circle` | Hand Circle | `[160, 110]` | `0 0 160 110` (`preserveAspectRatio="none"`) | `M24 22 C60 6 132 10 148 48 C160 78 122 104 68 100 C20 96 4 70 14 38 C22 16 66 10 118 18` (`sw=3`) |
| `flower` | Daisy Doodle | `[74, 74]` | `0 0 80 80` | `<circle cx="40" cy="40" r="8" sw="2.6"/>`; `M40 31 C34 14 46 14 40 31 M49 40 C66 34 66 46 49 40 M40 49 C46 66 34 66 40 49 M31 40 C14 46 14 34 31 40` (`sw=2.4`); `M46 34 C58 20 66 28 46 34 M46 46 C60 58 52 66 46 46 M34 46 C22 60 14 52 34 46 M34 34 C20 22 28 14 34 34` (`sw=2.2`) |
| `leafSprig` | Leaf Sprig | `[86, 108]` | `0 0 88 112` | `M24 102 Q36 58 64 14` (`sw=2.6`); `M31 82 Q12 72 16 58 Q30 62 31 82 Z` (`sw=2.2`); `M40 62 Q62 62 66 46 Q48 44 40 62 Z` (`sw=2.2`); `M49 44 Q32 32 38 18 Q52 24 49 44 Z` (`sw=2.2`); `M58 28 Q74 26 76 14 Q62 14 58 28 Z` (`sw=2.2`) |
| `burst` | Emphasis Rays | `[74, 62]` | `0 0 80 68` | `M40 8 L40 24 M14 18 L27 29 M66 18 L53 29 M8 44 L24 42 M72 44 L56 42 M22 60 L32 49 M58 60 L48 49` (`sw=3`) |
| `spiral` | Loose Spiral | `[72, 72]` | `0 0 80 80` | `M40 40 C42 34 49 35 49 42 C49 51 36 53 31 45 C25 35 33 22 45 22 C60 22 66 39 58 53 C49 68 25 68 16 52 C8 37 16 14 38 10` (`sw=2.8`) |

**Tab 2 — Lines & Dividers (6):**
| `kind` | Label | Default `[w, h]` | `viewBox` | Exact SVG Elements (`fill="none"`, `stroke="${c}"`) |
|---|---|---|---|---|
| `swirl` | Wavy Underline | `[144, 42]` | `0 0 150 44` | `M8 28 Q36 10 68 24 T138 18` (`sw=3.2`); `M12 34 Q42 18 74 29 T142 23` (`sw=1.5, op=0.6`) |
| `zigzag` | Zigzag Line | `[148, 34]` | `0 0 150 34` | `M6 24 L20 10 L35 25 L50 9 L66 24 L82 10 L98 25 L114 9 L130 24 L144 12` (`sw=2.8`) |
| `scallop` | Scallop Trim | `[152, 32]` | `0 0 154 34` | `M6 24 Q18 4 30 24 Q42 4 54 24 Q66 4 78 24 Q90 4 102 24 Q114 4 126 24 Q138 4 148 24` (`sw=2.6`) |
| `bracket` | Curly Brace | `[46, 128]` | `0 0 48 130` | `M34 8 C18 10 22 44 18 54 C15 62 8 65 8 65 C8 65 15 68 18 76 C22 86 18 120 34 122` (`sw=3`) |
| `dottedLine` | Dotted Divider | `[154, 24]` | `0 0 156 26` | `M8 13 Q78 9 148 14` (`sw=3.6, stroke-dasharray="2 12"`) |
| `sketchRule` | Sketchy Rule | `[160, 26]` | `0 0 160 28` | `M6 12 Q80 8 154 13` (`sw=2.6`); `M10 18 Q82 15 150 19` (`sw=1.4, op=0.6`) |

#### Freehand Strokes (`pen`, `marker`, `highlighter`)
- Path string: `points.map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt[0] + 4000},${pt[1] + 4000}`).join(" ")`
- Attributes: `fill="none" stroke-linecap="round" stroke-linejoin="round"`
- Brush presets:
  - `pen`: `stroke-width: 2.8`, `opacity: 0.9`
  - `marker`: `stroke-width: 6`, `opacity: 0.9`
  - `highlighter`: `stroke-width: 16`, `opacity: 0.34`

---

## 2. Runtime Environment Check (Verified)

| Check | Result | Implication for Implementation |
|---|---|---|
| **OS / Arch** | Linux WSL2 (`6.18.58.1-microsoft-standard-WSL2`), `x86_64`, Ubuntu GLIBC `2.43` | Standard `linux-x64` prebuilds apply. |
| **Node.js / npm** | Node `v26.13.1` (ABI `147`), npm `12.2.3` | Modern ESM + built-in TypeScript/SQLite support. |
| **Native C/C++ Toolchain** | `gcc`, `g++`, `make`, `pkg-config` are **NOT installed** (`python3` only) | **Avoid `better-sqlite3` and `canvas` (node-gyp builds will fail if no ABI 147 prebuild exists).** |
| **`node:sqlite`** | **Available natively & verified!** Exports `DatabaseSync`, `Database`, `StatementSync`, `backup`, etc. Tested `:memory:` + file DB with `PRAGMA journal_mode = WAL` (`wal`) and `PRAGMA foreign_keys = ON` (`1`) with zero warnings. | **Use `node:sqlite` (`DatabaseSync`) directly** in `server/db/` — zero native addon install risk and zero external dependency! |
| **`sharp`** | `sharp@0.35.5` publishes prebuilt Node-API packages `@img/sharp-linux-x64@0.35.5` + `@img/sharp-libvips-linux-x64@1.3.4`. | **Safe to use `sharp`** for `.webp` thumbnail generation (`resize` + `.webp()`) because N-API binaries are ABI-independent across Node versions and require no C++ compiler. |
| **Browsers / Playwright** | No Linux `chromium` / `google-chrome` / `firefox` binary in PATH, and `~/.cache/ms-playwright` does not exist yet. (`playwright@1.65.1` is on npm; Windows `msedge.exe` exists under `/mnt/c/...`.) | Unit/integration UI tests should primarily use **Vitest + React Testing Library + jsdom/happy-dom** wired to the live in-process Hono app. If Playwright browser smoke tests are added (Ticket 03/08), install Playwright + run `npx playwright install chromium` (and check system libs in WSL2). |

---

## 3. Recommended Modular Repo Layout (Parallel-Safe for Tickets 04–09)

To let Tickets **04, 05, 06, 07, 08, and 09** run in parallel after Tickets 01–03 with minimal merge conflicts, Ticket 01 should define the shared schemas, database tables, generic element/placement APIs, and frontend registries up front so later tickets mostly add self-contained modules and plug into thin switch/registry files.

```text
scrapbook/
├── package.json                     # Single root dev script ("dev": concurrently/run Hono + Vite)
├── tsconfig.json
├── vite.config.ts                   # Proxies /api/v1 -> http://127.0.0.1:3001
├── vitest.config.ts
├── index.html                       # Loads the 8 Google Fonts
│
├── shared/                          # Pure TypeScript domain contracts (no Node/DOM deps)
│   ├── schemas/
│   │   ├── common.ts                # FontId, PaperPattern, PhotoFrame, BrushStyle, color/pt constants
│   │   ├── board.ts                 # PageBackground, Board schemas
│   │   ├── library.ts               # LibraryItem, Tag, pagination/query schemas
│   │   ├── placement.ts             # Placement + Crop schemas
│   │   ├── element.ts               # Discriminated union: note | section | arrow | decor | stroke
│   │   └── settings.ts              # Settings & InboxSyncResult schemas
│   └── domain/
│       ├── inkAdaptation.ts         # isColorDark (<145), isBoardDark, adaptBoardInk (pure!)
│       └── decorCatalog.ts          # 8 Doodles + 6 Lines metadata & 6 Arrow styles metadata
│
├── server/                          # Hono local server (createApp seam for tests)
│   ├── index.ts                     # Starts @hono/node-server on localhost:3001
│   ├── app.ts                       # createApp({ dbPath, mediaDir, fetcher, authMiddleware })
│   ├── middleware/
│   │   └── auth.ts                  # Pluggable auth slot on /api/v1/* (pass-through on localhost)
│   ├── db/
│   │   ├── connection.ts            # node:sqlite DatabaseSync + WAL + foreign_keys=ON + migrations
│   │   ├── schema.sql               # All tables created in Ticket 01 (boards, library_items, tags,
│   │   │                            #   library_item_tags, placements, board_elements, settings)
│   │   ├── boardsRepo.ts
│   │   ├── libraryRepo.ts
│   │   ├── placementsRepo.ts
│   │   ├── elementsRepo.ts
│   │   └── settingsRepo.ts
│   ├── media/
│   │   ├── mediaStore.ts            # MediaStore interface (putOriginal, putThumb, get, delete)
│   │   ├── localMediaStore.ts       # Writes to data/media/originals & thumbs using relative keys
│   │   └── thumbnails.ts            # sharp -> thumbs/<uuid>.webp (+ graceful non-image skip)
│   ├── ingest/
│   │   ├── linkScraper.ts           # Ticket 09: injected fetcher -> image download or OG bookmark
│   │   └── inboxSync.ts             # Ticket 10: scans Inbox Folder, routes to MediaStore/scraper, moves to imported/
│   └── routes/
│       ├── boards.ts                # Ticket 01 + 05 (PATCH PageBackground + BG upload)
│       ├── media.ts                 # Ticket 01 (GET /api/v1/media/:bucket/:filename)
│       ├── library.ts               # Ticket 02 (GET/PATCH/DELETE + POST /upload)
│       ├── placements.ts            # Ticket 03 + 04 (CRUD + frame/crop/caption fields)
│       ├── elements.ts              # Ticket 06/07/08 (generic CRUD + POST /:id/promote)
│       ├── capture.ts               # Ticket 09 (POST /capture w/ CORS + GET /bookmarklet)
│       └── inbox.ts                 # Ticket 10 (GET/PATCH /settings + POST /inbox/sync)
│
├── src/                             # React + TypeScript Frontend SPA
│   ├── main.tsx
│   ├── App.tsx                      # Root shell assembling top bar, canvas, toolbar, drawer, modals
│   ├── styles/
│   │   ├── tokens.css               # Variant A CSS variables, fonts, glass pills, preview wells
│   │   ├── frames.css               # Ticket 04: Polaroid chin, taped strips, torn clip-path
│   │   ├── sections.css             # Ticket 07: 7 borders + 5 heading looks
│   │   └── canvas.css               # Viewport, world, handles, marquee, drop overlays
│   ├── api/
│   │   └── client.ts                # Typed fetch wrapper for /api/v1/* (accepts custom fetch/baseUrl for tests)
│   ├── state/
│   │   ├── useScrapbookStore.ts     # Board/Library/Selection/Tool/Camera state & API sync
│   │   └── pointerDrag.ts           # Pointer-Event drag-and-drop bridge (Library & Decor -> Canvas)
│   ├── components/
│   │   ├── chrome/
│   │   │   ├── TopBar.tsx           # Board switcher/create/rename/delete + right action pills
│   │   │   ├── LeftToolbar.tsx      # Select, Pan, Section, Note, Arrow, Pen, Doodles & Lines
│   │   │   ├── ZoomPill.tsx         # Bottom-right zoom controls
│   │   │   └── ContextBar.tsx       # Thin dispatcher delegating to per-kind context controls
│   │   ├── library/
│   │   │   ├── LibraryDrawer.tsx    # Ticket 02: slide-out + full-screen toggle, search, tags
│   │   │   ├── LibraryCard.tsx      # Ticket 02/03: masonry card, board count badge, drag/add
│   │   │   └── InboxSyncControls.tsx# Ticket 10: Sync button + Settings modal
│   │   ├── background/
│   │   │   └── BackgroundPopover.tsx# Ticket 05: swatches, custom color, patterns, BG image/fit/dim
│   │   ├── capture/
│   │   │   ├── CaptureModal.tsx     # Ticket 09: Quick Capture modal + global Ctrl+V handler
│   │   │   └── BookmarkletModal.tsx # Ticket 09: Draggable Bookmarklet dialog
│   │   └── canvas/
│   │       ├── BoardCanvas.tsx      # Ticket 03: camera transform, wheel zoom, pan, marquee, drop
│   │       ├── PaperBackdrop.tsx    # Ticket 01/05: color, image, dim scrim, dot/lined/graph pattern
│   │       ├── PlacementNode.tsx    # Ticket 03/04: image/video/bookmark/note + Polaroid/taped/torn + crop
│   │       ├── PlacementContext.tsx # Ticket 04: frame, caption font/pt, crop, set-as-BG controls
│   │       ├── NoteElement.tsx      # Ticket 06: journal note + transparent mode + inline edit
│   │       ├── NoteContext.tsx      # Ticket 06: 8 fonts, pt stepper, text/paper swatches, promote
│   │       ├── SectionElement.tsx   # Ticket 07: 7 borders (sketch/corners SVG) + 5 heading looks
│   │       ├── SectionContext.tsx   # Ticket 07: border/label/font/pt/color/rename controls
│   │       ├── ArrowSvg.tsx         # Ticket 08: 6 hand-drawn arrow generators + preview SVGs + endpoint handles
│   │       ├── ArrowPicker.tsx      # Ticket 08: visual arrow popover + arrow context controls
│   │       ├── DecorElement.tsx     # Ticket 08: 8 Doodles + 6 Lines SVGs + Doodles & Lines popover
│   │       ├── StrokeLayer.tsx      # Ticket 08: pen/marker/highlighter SVG strokes + ink pill
│   │       └── PtStepper.tsx        # Shared 8pt–96pt stepper reused by Tickets 04, 06, 07
│   └── utils/
│       └── coords.ts                # clientToWorld / worldToClient math
│
└── tests/
    ├── helpers/
    │   ├── testApp.ts               # Creates temp dir + SQLite + createApp + fake fetcher
    │   └── renderApp.tsx            # Renders <App /> wired directly to in-process Hono app.request
    ├── server/
    │   ├── boards.test.ts           # Ticket 01 & 05
    │   ├── library.test.ts          # Ticket 02
    │   ├── placements.test.ts       # Ticket 03 & 04
    │   ├── elements.test.ts         # Ticket 06, 07, 08
    │   ├── capture.test.ts          # Ticket 09
    │   └── inboxSync.test.ts        # Ticket 10
    └── ui/
        ├── boardShell.test.tsx      # Ticket 01
        ├── libraryDrawer.test.tsx   # Ticket 02
        ├── canvasPlacements.test.tsx# Ticket 03
        ├── polaroidAndCrop.test.tsx # Ticket 04
        ├── backgroundInk.test.tsx   # Ticket 05
        ├── journalNotes.test.tsx    # Ticket 06
        ├── sections.test.tsx        # Ticket 07
        ├── handDrawnTools.test.tsx  # Ticket 08
        ├── captureAndPaste.test.tsx # Ticket 09
        └── inboxSyncUi.test.tsx     # Ticket 10
```

### Parallel Ticket Seam Strategy (Zero/Minimal Conflict Plan)
1. **Ticket 01 establishes all schemas & DB tables once:** Creating `boards`, `library_items`, `tags`, `library_item_tags`, `placements`, `board_elements`, and `settings` in `server/db/schema.sql` plus the Zod schemas in `shared/schemas/` up front prevents schema/migration conflicts across Tickets 02–10.
2. **Ticket 03 establishes the thin canvas/context dispatchers:** `BoardCanvas.tsx` renders slots for `placements`, `sections`, `notes`, `decors`, and `svgLayer` (arrows + strokes), and `ContextBar.tsx` delegates to `PlacementContext`, `NoteContext`, `SectionContext`, `ArrowContext`, and `DecorContext`.
3. **Tickets 04–09 stay isolated in dedicated files:**
   - **04:** `frames.css`, `PlacementNode.tsx`, `PlacementContext.tsx`, `PtStepper.tsx`
   - **05:** `BackgroundPopover.tsx`, `PaperBackdrop.tsx`, `shared/domain/inkAdaptation.ts`, `routes/boards.ts` (BG upload/adapt)
   - **06:** `NoteElement.tsx`, `NoteContext.tsx`, `routes/elements.ts` (`promote`)
   - **07:** `sections.css`, `SectionElement.tsx`, `SectionContext.tsx`
   - **08:** `ArrowSvg.tsx`, `ArrowPicker.tsx`, `DecorElement.tsx`, `StrokeLayer.tsx`, `shared/domain/decorCatalog.ts`
   - **09:** `server/ingest/linkScraper.ts`, `server/routes/capture.ts`, `CaptureModal.tsx`, `BookmarkletModal.tsx`
   - **10 (after 02+09):** `server/ingest/inboxSync.ts`, `server/routes/inbox.ts`, `InboxSyncControls.tsx`
