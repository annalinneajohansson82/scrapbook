import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { renderApp } from "../helpers/renderApp";
import type { TestAppHandle } from "../helpers/testApp";

function mockDesktopViewport(el: HTMLElement) {
  el.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      right: 1200,
      bottom: 800,
      width: 1200,
      height: 800,
      x: 0,
      y: 0,
      toJSON() {},
    }) as DOMRect;
}

describe("Hand-Drawn Arrows, Doodles & Lines, and Freehand Sketching UI Seam", () => {
  const handles: TestAppHandle[] = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.cleanup();
    }
  });

  function mountApp() {
    const rendered = renderApp();
    handles.push(rendered.testApp);
    return rendered;
  }

  it("draws Hand-Drawn Arrows from visual 6-style popover (with contrast-adaptive wells), re-selects via hit path, moves body, drags start/end handles, flips/restyles/recolors, persists across reload, and deletes", async () => {
    const user = userEvent.setup();
    const { reload } = mountApp();

    const viewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(viewport);

    // Open Arrow tool popover
    const arrowToolBtn = screen.getByRole("button", { name: /^arrow$/i });
    expect(arrowToolBtn).toBeEnabled();
    await user.click(arrowToolBtn);
    expect(arrowToolBtn).toHaveAttribute("aria-pressed", "true");

    const popover = screen.getByRole("dialog", { name: /hand-drawn arrows/i });

    // All 6 arrow styles appear as visual preview cards with live SVGs
    const styleCards = within(popover).getAllByRole("button", {
      name: /curved sketch|high arc|straight sketch|two-way arrow|dashed trail|curly loop/i,
    });
    expect(styleCards).toHaveLength(6);
    for (const card of styleCards) {
      expect(card.querySelector("svg")).not.toBeNull();
    }

    // Contrast-adaptive preview wells: default dark ink (#231f1d) -> on-light well
    const initialWells = popover.querySelectorAll(".preview-well");
    expect(initialWells).toHaveLength(6);
    for (const well of initialWells) {
      expect(well).toHaveClass("on-light");
    }

    // Picking light ink (#f4efe6) flips preview wells to on-dark
    await user.click(within(popover).getByRole("button", { name: /ink color #f4efe6/i }));
    for (const well of popover.querySelectorAll(".preview-well")) {
      expect(well).toHaveClass("on-dark");
    }

    // Pick terracotta (#c85a3a, dark -> on-light), swoosh style, and marker brush
    await user.click(within(popover).getByRole("button", { name: /ink color #c85a3a/i }));
    expect(popover.querySelector(".preview-well")).toHaveClass("on-light");

    await user.click(within(popover).getByRole("button", { name: /high arc/i }));
    await user.click(within(popover).getByRole("button", { name: /^marker$/i }));

    // Drag on canvas from (180, 140) to (420, 260) to draw the arrow
    fireEvent.pointerDown(viewport, { button: 0, clientX: 180, clientY: 140, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 420, clientY: 260, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 420, clientY: 260, pointerId: 1 });

    // Arrow is created, persisted, and rendered on canvas
    const world = screen.getByTestId("canvas-world");
    await waitFor(() => {
      const arrowEl = world.querySelector("[data-element-kind='arrow']");
      expect(arrowEl).not.toBeNull();
      expect(arrowEl).toHaveAttribute("data-style", "swoosh");
      expect(arrowEl).toHaveAttribute("data-brush", "marker");
      expect(arrowEl).toHaveAttribute("data-color", "#c85a3a");
      expect(arrowEl).toHaveAttribute("data-x1", "180");
      expect(arrowEl).toHaveAttribute("data-y1", "140");
      expect(arrowEl).toHaveAttribute("data-x2", "420");
      expect(arrowEl).toHaveAttribute("data-y2", "260");
    });

    const arrowEl = world.querySelector("[data-element-kind='arrow']") as SVGGElement;
    const arrowId = arrowEl.getAttribute("data-arrow-id")!;

    // Deselect by clicking empty canvas
    fireEvent.pointerDown(viewport, { button: 0, clientX: 20, clientY: 20, pointerId: 2 });
    fireEvent.pointerUp(window, { clientX: 20, clientY: 20, pointerId: 2 });
    expect(screen.queryByRole("button", { name: /arrow start handle/i })).not.toBeInTheDocument();

    // Re-select by clicking the generous 22px transparent hit path
    const hitPath = arrowEl.querySelector("[data-arrow-hit]") as SVGPathElement;
    expect(hitPath).not.toBeNull();
    expect(hitPath).toHaveAttribute("stroke-width", "22");

    fireEvent.pointerDown(hitPath, { button: 0, clientX: 300, clientY: 200, pointerId: 3 });
    fireEvent.pointerUp(window, { clientX: 300, clientY: 200, pointerId: 3 });

    // Endpoint handles and Arrow ContextBar appear
    const startHandle = await screen.findByRole("button", { name: /arrow start handle/i });
    const endHandle = screen.getByRole("button", { name: /arrow end handle/i });
    const contextBar = screen.getByRole("toolbar", { name: /selection actions/i });

    // Drag arrow body by (+30, +20)
    fireEvent.pointerDown(hitPath, { button: 0, clientX: 300, clientY: 200, pointerId: 4 });
    fireEvent.pointerMove(window, { clientX: 330, clientY: 220, pointerId: 4 });
    fireEvent.pointerUp(window, { clientX: 330, clientY: 220, pointerId: 4 });

    await waitFor(() => {
      expect(arrowEl).toHaveAttribute("data-x1", "210");
      expect(arrowEl).toHaveAttribute("data-y1", "160");
      expect(arrowEl).toHaveAttribute("data-x2", "450");
      expect(arrowEl).toHaveAttribute("data-y2", "280");
    });

    // Drag start handle by (-10, +15) -> (200, 175)
    fireEvent.pointerDown(startHandle, { button: 0, clientX: 210, clientY: 160, pointerId: 5 });
    fireEvent.pointerMove(window, { clientX: 200, clientY: 175, pointerId: 5 });
    fireEvent.pointerUp(window, { clientX: 200, clientY: 175, pointerId: 5 });

    await waitFor(() => {
      expect(arrowEl).toHaveAttribute("data-x1", "200");
      expect(arrowEl).toHaveAttribute("data-y1", "175");
    });

    // Drag end handle by (+25, -10) -> (475, 270)
    fireEvent.pointerDown(endHandle, { button: 0, clientX: 450, clientY: 280, pointerId: 6 });
    fireEvent.pointerMove(window, { clientX: 475, clientY: 270, pointerId: 6 });
    fireEvent.pointerUp(window, { clientX: 475, clientY: 270, pointerId: 6 });

    await waitFor(() => {
      expect(arrowEl).toHaveAttribute("data-x2", "475");
      expect(arrowEl).toHaveAttribute("data-y2", "270");
    });

    // ContextBar edits: change style to double, click Flip, switch to Fine Pen, recolor to #5b5fc7
    const styleSelect = within(contextBar).getByLabelText(/arrow style/i) as HTMLSelectElement;
    expect(Array.from(styleSelect.options).map((o) => o.value)).toEqual([
      "curved",
      "swoosh",
      "straight",
      "double",
      "dashed",
      "loop",
    ]);
    await user.selectOptions(styleSelect, "double");
    await user.click(within(contextBar).getByRole("button", { name: /flip/i }));
    await user.click(within(contextBar).getByRole("button", { name: /fine pen/i }));
    await user.click(within(contextBar).getByRole("button", { name: /arrow color #5b5fc7/i }));

    await waitFor(() => {
      expect(arrowEl).toHaveAttribute("data-style", "double");
      expect(arrowEl).toHaveAttribute("data-flip", "-1");
      expect(arrowEl).toHaveAttribute("data-brush", "pen");
      expect(arrowEl).toHaveAttribute("data-color", "#5b5fc7");
    });

    // Reload and verify arrow persisted with all edits
    reload();
    const freshViewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(freshViewport);
    const persistedArrow = await screen.findByTestId(`arrow-${arrowId}`);
    expect(persistedArrow).toHaveAttribute("data-x1", "200");
    expect(persistedArrow).toHaveAttribute("data-y1", "175");
    expect(persistedArrow).toHaveAttribute("data-x2", "475");
    expect(persistedArrow).toHaveAttribute("data-y2", "270");
    expect(persistedArrow).toHaveAttribute("data-style", "double");
    expect(persistedArrow).toHaveAttribute("data-flip", "-1");
    expect(persistedArrow).toHaveAttribute("data-brush", "pen");
    expect(persistedArrow).toHaveAttribute("data-color", "#5b5fc7");

    // Re-select and delete via ContextBar Remove
    const freshHit = persistedArrow.querySelector("[data-arrow-hit]") as SVGPathElement;
    fireEvent.pointerDown(freshHit, { button: 0, clientX: 300, clientY: 220, pointerId: 7 });
    fireEvent.pointerUp(window, { clientX: 300, clientY: 220, pointerId: 7 });

    const freshBar = await screen.findByRole("toolbar", { name: /selection actions/i });
    await user.click(within(freshBar).getByRole("button", { name: /^remove$/i }));

    await waitFor(() => {
      expect(screen.queryByTestId(`arrow-${arrowId}`)).not.toBeInTheDocument();
    });
  });

  it("opens Doodles & Lines 2-tab visual popover (strictly 8 Doodles + 6 Lines, zero ephemera/arrows), adapts preview wells, supports Pointer-Event drag-and-drop to exact world coordinates + click-to-place, and supports move/resize/rotate/layer/recolor/delete", async () => {
    const user = userEvent.setup();
    const { reload } = mountApp();

    const viewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(viewport);

    // Open Doodles & Lines popover
    const decorToolBtn = screen.getByRole("button", { name: /doodles & lines/i });
    expect(decorToolBtn).toBeEnabled();
    await user.click(decorToolBtn);
    expect(decorToolBtn).toHaveAttribute("aria-pressed", "true");

    const popover = screen.getByRole("dialog", { name: /doodles & lines/i });
    // Mock popover bounding rect so drag-drop knows when pointer exits popover
    popover.getBoundingClientRect = () =>
      ({
        left: 72,
        top: 100,
        right: 346,
        bottom: 620,
        width: 274,
        height: 520,
        x: 72,
        y: 100,
        toJSON() {},
      }) as DOMRect;

    // Tab 1: Doodles -> strictly 8 doodles, zero ephemera or arrows
    const doodleCards = Array.from(popover.querySelectorAll("[data-decor-kind]"));
    expect(doodleCards.map((el) => el.getAttribute("data-decor-kind"))).toEqual([
      "sparkle",
      "starCluster",
      "heart",
      "circle",
      "flower",
      "leafSprig",
      "burst",
      "spiral",
    ]);

    // Default dark ink -> on-light preview wells; switch to light ink -> on-dark
    expect(popover.querySelector(".preview-well")).toHaveClass("on-light");
    await user.click(within(popover).getByRole("button", { name: /ink color #f4efe6/i }));
    for (const well of popover.querySelectorAll(".preview-well")) {
      expect(well).toHaveClass("on-dark");
    }

    // Switch ink to sage green (#4b7f66, dark -> on-light)
    await user.click(within(popover).getByRole("button", { name: /ink color #4b7f66/i }));
    expect(popover.querySelector(".preview-well")).toHaveClass("on-light");

    // Pointer-Event drag-and-drop "sparkle" (default 68x68) from popover to exact canvas coords (500, 320)
    const sparkleCard = within(popover).getByRole("button", { name: /4-point sparkle/i });
    fireEvent.pointerDown(sparkleCard, { button: 0, clientX: 140, clientY: 220, pointerId: 20 });
    fireEvent.pointerMove(window, { clientX: 500, clientY: 320, pointerId: 20 });
    expect(screen.getByTestId("decor-drag-ghost")).toBeInTheDocument();
    fireEvent.pointerUp(window, { clientX: 500, clientY: 320, pointerId: 20 });

    const world = screen.getByTestId("canvas-world");
    await waitFor(() => {
      const sparkleEl = world.querySelector("[data-decor-kind='sparkle']");
      expect(sparkleEl).not.toBeNull();
      // Centered at (500, 320) with default size 68x68 -> x=466, y=286
      expect(sparkleEl).toHaveAttribute("data-x", "466");
      expect(sparkleEl).toHaveAttribute("data-y", "286");
      expect(sparkleEl).toHaveAttribute("data-w", "68");
      expect(sparkleEl).toHaveAttribute("data-h", "68");
      expect(sparkleEl).toHaveAttribute("data-color", "#4b7f66");
    });

    const sparkleEl = world.querySelector("[data-decor-kind='sparkle']") as HTMLElement;
    const sparkleId = sparkleEl.getAttribute("data-decor-id")!;

    // Reopen popover, switch to Lines & Dividers tab, verify strictly 6 lines, and click-to-place "swirl"
    await user.click(decorToolBtn);
    const popoverAgain = screen.getByRole("dialog", { name: /doodles & lines/i });
    await user.click(within(popoverAgain).getByRole("tab", { name: /lines & dividers/i }));

    const lineCards = Array.from(popoverAgain.querySelectorAll("[data-decor-kind]"));
    expect(lineCards.map((el) => el.getAttribute("data-decor-kind"))).toEqual([
      "swirl",
      "zigzag",
      "scallop",
      "bracket",
      "dottedLine",
      "sketchRule",
    ]);

    await user.click(within(popoverAgain).getByRole("button", { name: /wavy underline/i }));

    await waitFor(() => {
      const swirlEl = world.querySelector("[data-decor-kind='swirl']");
      expect(swirlEl).not.toBeNull();
      expect(swirlEl).toHaveAttribute("data-w", "144");
      expect(swirlEl).toHaveAttribute("data-h", "42");
    });

    const swirlEl = world.querySelector("[data-decor-kind='swirl']") as HTMLElement;

    // Drag-move sparkleEl by (+34, +14) -> (500, 300)
    fireEvent.pointerDown(sparkleEl, { button: 0, clientX: 500, clientY: 320, pointerId: 21 });
    fireEvent.pointerMove(window, { clientX: 534, clientY: 334, pointerId: 21 });
    fireEvent.pointerUp(window, { clientX: 534, clientY: 334, pointerId: 21 });

    await waitFor(() => {
      expect(sparkleEl).toHaveAttribute("data-x", "500");
      expect(sparkleEl).toHaveAttribute("data-y", "300");
    });

    // Resize sparkleEl by (+32, +22) -> (100, 90)
    const resizeHandle = within(sparkleEl).getByRole("button", { name: /resize decor/i });
    fireEvent.pointerDown(resizeHandle, { button: 0, clientX: 568, clientY: 368, pointerId: 22 });
    fireEvent.pointerMove(window, { clientX: 600, clientY: 390, pointerId: 22 });
    fireEvent.pointerUp(window, { clientX: 600, clientY: 390, pointerId: 22 });

    await waitFor(() => {
      expect(sparkleEl).toHaveAttribute("data-w", "100");
      expect(sparkleEl).toHaveAttribute("data-h", "90");
    });

    // Rotate sparkleEl by 90 deg around center (500 + 50 = 550, 300 + 45 = 345)
    const rotateHandle = within(sparkleEl).getByRole("button", { name: /rotate decor/i });
    fireEvent.pointerDown(rotateHandle, { button: 0, clientX: 550, clientY: 260, pointerId: 23 });
    fireEvent.pointerMove(window, { clientX: 635, clientY: 345, pointerId: 23 });
    fireEvent.pointerUp(window, { clientX: 635, clientY: 345, pointerId: 23 });

    await waitFor(() => {
      expect(sparkleEl).toHaveAttribute("data-rotation", "90");
    });

    // Layer order & recolor via DecorContextControls
    const contextBar = screen.getByRole("toolbar", { name: /selection actions/i });
    const swirlZ = Number(swirlEl.getAttribute("data-z"));
    await user.click(within(contextBar).getByRole("button", { name: /bring forward/i }));
    await waitFor(() => {
      expect(Number(sparkleEl.getAttribute("data-z"))).toBeGreaterThan(swirlZ);
    });

    await user.click(within(contextBar).getByRole("button", { name: /send back/i }));
    await waitFor(() => {
      expect(Number(sparkleEl.getAttribute("data-z"))).toBeLessThan(swirlZ);
    });

    await user.click(within(contextBar).getByRole("button", { name: /decor color #c44b82/i }));
    await waitFor(() => {
      expect(sparkleEl).toHaveAttribute("data-color", "#c44b82");
    });

    // Reload and confirm all decor transforms & recolor persisted
    reload();
    const persistedSparkle = await screen.findByTestId(`decor-${sparkleId}`);
    expect(persistedSparkle).toHaveAttribute("data-x", "500");
    expect(persistedSparkle).toHaveAttribute("data-y", "300");
    expect(persistedSparkle).toHaveAttribute("data-w", "100");
    expect(persistedSparkle).toHaveAttribute("data-h", "90");
    expect(persistedSparkle).toHaveAttribute("data-rotation", "90");
    expect(persistedSparkle).toHaveAttribute("data-color", "#c44b82");

    // Select and delete via ContextBar Remove
    fireEvent.pointerDown(persistedSparkle, { button: 0, clientX: 540, clientY: 340, pointerId: 24 });
    fireEvent.pointerUp(window, { clientX: 540, clientY: 340, pointerId: 24 });

    const freshBar = await screen.findByRole("toolbar", { name: /selection actions/i });
    await user.click(within(freshBar).getByRole("button", { name: /^remove$/i }));
    await waitFor(() => {
      expect(screen.queryByTestId(`decor-${sparkleId}`)).not.toBeInTheDocument();
    });
  });

  it("sketches freehand SVG strokes in pen, marker, and translucent highlighter brushes with selectable ink color and persists them across reload", async () => {
    const user = userEvent.setup();
    const { reload } = mountApp();

    const viewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(viewport);

    // Click Pen tool
    const penToolBtn = screen.getByRole("button", { name: /^pen$/i });
    expect(penToolBtn).toBeEnabled();
    await user.click(penToolBtn);
    expect(penToolBtn).toHaveAttribute("aria-pressed", "true");

    const penPopover = screen.getByRole("dialog", { name: /freehand sketch/i });

    // Stroke 1: Fine Pen in default dark ink (#231f1d)
    fireEvent.pointerDown(viewport, { button: 0, clientX: 120, clientY: 160, pointerId: 30 });
    fireEvent.pointerMove(window, { clientX: 160, clientY: 175, pointerId: 30 });
    fireEvent.pointerMove(window, { clientX: 210, clientY: 165, pointerId: 30 });
    expect(screen.getByTestId("stroke-draft")).toBeInTheDocument();
    fireEvent.pointerUp(window, { clientX: 210, clientY: 165, pointerId: 30 });

    const world = screen.getByTestId("canvas-world");
    await waitFor(() => {
      const strokes = world.querySelectorAll("[data-element-kind='stroke']");
      expect(strokes).toHaveLength(1);
      expect(strokes[0]).toHaveAttribute("data-brush", "pen");
      expect(strokes[0]).toHaveAttribute("data-color", "#231f1d");
      expect(strokes[0]).toHaveAttribute("stroke-width", "2.8");
      expect(strokes[0]).toHaveAttribute("opacity", "0.9");
    });

    // Pen tool remains active for sketching multiple strokes; switch to Marker + terracotta (#c85a3a)
    await user.click(within(penPopover).getByRole("button", { name: /^marker$/i }));
    await user.click(within(penPopover).getByRole("button", { name: /ink color #c85a3a/i }));

    fireEvent.pointerDown(viewport, { button: 0, clientX: 140, clientY: 240, pointerId: 31 });
    fireEvent.pointerMove(window, { clientX: 220, clientY: 255, pointerId: 31 });
    fireEvent.pointerUp(window, { clientX: 220, clientY: 255, pointerId: 31 });

    await waitFor(() => {
      const strokes = world.querySelectorAll("[data-element-kind='stroke']");
      expect(strokes).toHaveLength(2);
      expect(strokes[1]).toHaveAttribute("data-brush", "marker");
      expect(strokes[1]).toHaveAttribute("data-color", "#c85a3a");
      expect(strokes[1]).toHaveAttribute("stroke-width", "6");
      expect(strokes[1]).toHaveAttribute("opacity", "0.9");
    });

    // Switch to translucent Highlighter + warm ochre (#b4832c)
    await user.click(within(penPopover).getByRole("button", { name: /^highlighter$/i }));
    await user.click(within(penPopover).getByRole("button", { name: /ink color #b4832c/i }));

    fireEvent.pointerDown(viewport, { button: 0, clientX: 100, clientY: 320, pointerId: 32 });
    fireEvent.pointerMove(window, { clientX: 280, clientY: 320, pointerId: 32 });
    fireEvent.pointerUp(window, { clientX: 280, clientY: 320, pointerId: 32 });

    await waitFor(() => {
      const strokes = world.querySelectorAll("[data-element-kind='stroke']");
      expect(strokes).toHaveLength(3);
      expect(strokes[2]).toHaveAttribute("data-brush", "highlighter");
      expect(strokes[2]).toHaveAttribute("data-color", "#b4832c");
      expect(strokes[2]).toHaveAttribute("stroke-width", "16");
      expect(strokes[2]).toHaveAttribute("opacity", "0.34");
    });

    // Reload and verify all 3 persisted strokes survive with exact styling
    reload();
    const freshWorld = await screen.findByTestId("canvas-world");
    await waitFor(() => {
      const persisted = Array.from(freshWorld.querySelectorAll("[data-element-kind='stroke']"));
      expect(persisted).toHaveLength(3);
      expect(persisted.map((s) => s.getAttribute("data-brush"))).toEqual([
        "pen",
        "marker",
        "highlighter",
      ]);
      expect(persisted.map((s) => s.getAttribute("data-color"))).toEqual([
        "#231f1d",
        "#c85a3a",
        "#b4832c",
      ]);
      expect(persisted[2]).toHaveAttribute("opacity", "0.34");
    });
  });
});
