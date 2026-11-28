import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from "react";
import type { PageBackground } from "../../../shared/schemas";
import { isBoardDark } from "../../../shared/domain/inkAdaptation";

export interface PaperBackdropProps {
  pageBackground: PageBackground;
  viewportRef?: Ref<HTMLDivElement>;
  viewportClassName?: string;
  viewportProps?: Omit<HTMLAttributes<HTMLDivElement>, "className" | "style">;
  worldStyle?: CSSProperties;
  worldDataAttributes?: Record<string, string>;
  overlayChildren?: ReactNode;
  children?: ReactNode;
}

function getPatternStyle(pattern: PageBackground["pattern"], dark: boolean): CSSProperties | null {
  if (pattern === "none") return null;

  const lineCol = dark ? "rgba(255, 255, 255, 0.1)" : "rgba(45, 38, 30, 0.12)";

  if (pattern === "dot") {
    return {
      backgroundImage: `radial-gradient(${lineCol} 1.2px, transparent 1.2px)`,
      backgroundSize: "26px 26px",
    };
  }

  if (pattern === "lined") {
    return {
      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, ${lineCol} 31px, ${lineCol} 32px)`,
    };
  }

  return {
    backgroundImage: `linear-gradient(to right, ${lineCol} 1px, transparent 1px), linear-gradient(to bottom, ${lineCol} 1px, transparent 1px)`,
    backgroundSize: "28px 28px",
  };
}

export function PaperBackdrop({
  pageBackground,
  viewportRef,
  viewportClassName,
  viewportProps,
  worldStyle,
  worldDataAttributes,
  overlayChildren,
  children,
}: PaperBackdropProps) {
  const dark = isBoardDark(pageBackground);
  const hasImage = pageBackground.mode === "image" && Boolean(pageBackground.imageAssetKey);
  const patternStyle = getPatternStyle(pageBackground.pattern, dark);

  return (
    <div
      ref={viewportRef}
      {...viewportProps}
      className={`canvas-viewport${viewportClassName ? ` ${viewportClassName}` : ""}`}
      data-testid="board-paper"
      data-bg-mode={pageBackground.mode}
      data-bg-color={pageBackground.color}
      data-bg-pattern={pageBackground.pattern}
      data-bg-dark={dark ? "true" : "false"}
      style={{
        backgroundColor: pageBackground.color,
        color: dark ? "#f4efe6" : "#231f1d",
      }}
    >
      {hasImage && pageBackground.imageAssetKey && (
        <>
          <div
            className="canvas-bg-image"
            data-testid="board-bg-image"
            data-bg-image-key={pageBackground.imageAssetKey}
            data-bg-fit={pageBackground.fit}
            style={{
              backgroundImage: `url(/api/v1/media/${pageBackground.imageAssetKey})`,
              backgroundSize: pageBackground.fit === "tile" ? "260px auto" : "cover",
              backgroundRepeat: pageBackground.fit === "tile" ? "repeat" : "no-repeat",
            }}
          />
          <div
            className="canvas-bg-scrim"
            data-testid="board-bg-scrim"
            data-bg-dim={String(pageBackground.dim ?? 0.45)}
            style={{
              backgroundColor: `rgba(10, 11, 14, ${pageBackground.dim ?? 0.45})`,
            }}
          />
        </>
      )}

      {patternStyle && (
        <div
          className="canvas-bg-grid"
          data-testid="board-paper-pattern"
          data-pattern-polarity={dark ? "dark" : "light"}
          style={patternStyle}
        />
      )}

      <div
        className="canvas-world"
        data-testid="canvas-world"
        style={worldStyle}
        {...worldDataAttributes}
      >
        {children}
      </div>

      {overlayChildren}
    </div>
  );
}
