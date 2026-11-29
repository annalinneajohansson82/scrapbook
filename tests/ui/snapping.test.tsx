import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { createLibraryRepo } from "../../server/db/libraryRepo";
import { createInProcessApiClient, renderApp } from "../helpers/renderApp";
import { createTestApp, type TestAppHandle } from "../helpers/testApp";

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

describe("Board Item Snapping & Unsnapping UI Seam", () => {
  const handles: TestAppHandle[] = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.cleanup();
    }
  });

  function createSeededApp() {
    const testApp = createTestApp();
    handles.push(testApp);
    const api = createInProcessApiClient(testApp);
    return { testApp, api };
  }

  it("magnetically snaps an Arrow to a Section and a Note, keeps endpoints anchored on move & resize, persists across reload, and unsnaps when dragging handle away", async () => {
    const user = userEvent.setup();
    const { testApp, api } = createSeededApp();

    const board = await api.createBoard({ name: "Arrow Snap Spread" });

    // Seed a Note at (60, 140) 160x100 (right anchor = (220, 190))
    const note = await api.createElement(board.id, {
      kind: "note",
      payload: {
        x: 60,
        y: 140,
        w: 160,
        h: 100,
        rotation: 0,
        text: "Idea",
        font: "hand",
        fontSizePt: 18,
        textColor: "#231f1d",
        bgColor: "#fef3c7",
      },
    });

    // Seed a Section at (420, 100) 240x200 (left anchor = (420, 200))
    const section = await api.createElement(board.id, {
      kind: "section",
      payload: {
        x: 420,
        y: 100,
        w: 240,
        h: 200,
        label: "Mood",
        borderStyle: "sketch",
        borderColor: "#231f1d",
        labelStyle: "tape",
        labelFont: "hand",
        labelSizePt: 16,
        labelColor: "#231f1d",
      },
    });

    const { reload } = renderApp(testApp);
    const viewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(viewport);

    await screen.findByTestId(`section-${section.id}`);
    await screen.findByTestId(`note-${note.id}`);

    // Activate Arrow tool and draw from near Note's right anchor (216, 192) to near Section's left anchor (426, 198)
    await user.click(screen.getByRole("button", { name: /^arrow$/i }));

    fireEvent.pointerDown(viewport, { button: 0, clientX: 216, clientY: 192, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 426, clientY: 198, pointerId: 1 });

    // Live snap preview shows target highlight, anchor dot, and label
    expect(screen.getByTestId("snap-target-highlight")).toHaveAttribute("data-target-id", section.id);
    expect(screen.getByTestId("snap-anchor-dot")).toBeInTheDocument();
    expect(screen.getByTestId("snap-preview-label")).toHaveTextContent(/snap to mood/i);

    fireEvent.pointerUp(window, { clientX: 426, clientY: 198, pointerId: 1 });

    const world = screen.getByTestId("canvas-world");
    let arrowEl!: SVGGElement;
    await waitFor(() => {
      const found = world.querySelector("[data-element-kind='arrow']") as SVGGElement | null;
      expect(found).not.toBeNull();
      // Start snapped to Note's right anchor (220, 190); End snapped to Section's left anchor (420, 200)
      expect(found).toHaveAttribute("data-x1", "220");
      expect(found).toHaveAttribute("data-y1", "190");
      expect(found).toHaveAttribute("data-x2", "420");
      expect(found).toHaveAttribute("data-y2", "200");
      expect(found).toHaveAttribute("data-start-snapped", `note:${note.id}`);
      expect(found).toHaveAttribute("data-end-snapped", `section:${section.id}`);
      arrowEl = found!;
    });

    const arrowId = arrowEl.getAttribute("data-arrow-id")!;

    // Drag the Section by (+60, +40) -> Section moves to (480, 140), arrow's end follows to (480, 240) while start stays at (220, 190)!
    const sectionEl = screen.getByTestId(`section-${section.id}`);
    fireEvent.pointerDown(sectionEl, { button: 0, clientX: 500, clientY: 200, pointerId: 2 });
    fireEvent.pointerMove(window, { clientX: 560, clientY: 240, pointerId: 2 });
    fireEvent.pointerUp(window, { clientX: 560, clientY: 240, pointerId: 2 });

    await waitFor(() => {
      expect(sectionEl).toHaveAttribute("data-x", "480");
      expect(sectionEl).toHaveAttribute("data-y", "140");
      expect(arrowEl).toHaveAttribute("data-x1", "220");
      expect(arrowEl).toHaveAttribute("data-y1", "190");
      expect(arrowEl).toHaveAttribute("data-x2", "480");
      expect(arrowEl).toHaveAttribute("data-y2", "240");
    });

    // Resize the Section taller by (+0, +80) -> height 280, left-center anchor y moves from 240 to 280!
    const resizeHandle = within(sectionEl).getByRole("button", { name: /resize section/i });
    fireEvent.pointerDown(resizeHandle, { button: 0, clientX: 720, clientY: 340, pointerId: 3 });
    fireEvent.pointerMove(window, { clientX: 720, clientY: 420, pointerId: 3 });
    fireEvent.pointerUp(window, { clientX: 720, clientY: 420, pointerId: 3 });

    await waitFor(() => {
      expect(sectionEl).toHaveAttribute("data-h", "280");
      expect(arrowEl).toHaveAttribute("data-x2", "480");
      expect(arrowEl).toHaveAttribute("data-y2", "280");
    });

    // Reload and confirm snap & updated arrow endpoints persisted!
    reload();
    const freshViewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(freshViewport);

    const persistedArrow = await screen.findByTestId(`arrow-${arrowId}`);
    expect(persistedArrow).toHaveAttribute("data-x1", "220");
    expect(persistedArrow).toHaveAttribute("data-y1", "190");
    expect(persistedArrow).toHaveAttribute("data-x2", "480");
    expect(persistedArrow).toHaveAttribute("data-y2", "280");
    expect(persistedArrow).toHaveAttribute("data-end-snapped", `section:${section.id}`);

    // Select arrow and drag its end handle away into open canvas (350, 420) -> unsnaps!
    const hitPath = persistedArrow.querySelector("[data-arrow-hit]") as SVGPathElement;
    fireEvent.pointerDown(hitPath, { button: 0, clientX: 350, clientY: 235, pointerId: 4 });
    fireEvent.pointerUp(window, { clientX: 350, clientY: 235, pointerId: 4 });

    const endHandle = await screen.findByRole("button", { name: /arrow end handle/i });
    fireEvent.pointerDown(endHandle, { button: 0, clientX: 480, clientY: 280, pointerId: 5 });
    fireEvent.pointerMove(window, { clientX: 350, clientY: 420, pointerId: 5 });
    fireEvent.pointerUp(window, { clientX: 350, clientY: 420, pointerId: 5 });

    await waitFor(() => {
      expect(persistedArrow).toHaveAttribute("data-x2", "350");
      expect(persistedArrow).toHaveAttribute("data-y2", "420");
      expect(persistedArrow).not.toHaveAttribute("data-end-snapped");
    });

    // Moving the Section now leaves the unsnapped arrow end untouched
    const persistedSection = screen.getByTestId(`section-${section.id}`);
    fireEvent.pointerDown(persistedSection, { button: 0, clientX: 540, clientY: 200, pointerId: 6 });
    fireEvent.pointerMove(window, { clientX: 600, clientY: 200, pointerId: 6 });
    fireEvent.pointerUp(window, { clientX: 600, clientY: 200, pointerId: 6 });

    await waitFor(() => {
      expect(persistedSection).toHaveAttribute("data-x", "540");
    });
    expect(persistedArrow).toHaveAttribute("data-x2", "350");
    expect(persistedArrow).toHaveAttribute("data-y2", "420");
  });

  it("magnetically snaps a Line (Decor) to an Image (Placement), moves together as a snapped unit, follows resize, persists across reload, and supports pin unsnap + Alt-drag tear-off", async () => {
    const user = userEvent.setup();
    const { testApp, api } = createSeededApp();

    const board = await api.createBoard({ name: "Line Snap Spread" });

    const libraryRepo = createLibraryRepo(testApp.db);
    const imgItem = libraryRepo.createItem({
      type: "note",
      title: "Botanical Print",
      content: "Pressed fern",
    });

    // Placement at (200, 100) 200x160 -> bottom-center is (300, 260)
    const placement = await api.createPlacement(board.id, {
      libraryItemId: imgItem.id,
      x: 200,
      y: 100,
      w: 200,
      h: 160,
    });

    // Wavy line decor at (230, 320) 140x40 -> center X = 300, top = 320
    const line = await api.createElement(board.id, {
      kind: "decor",
      payload: {
        kind: "swirl",
        x: 230,
        y: 320,
        w: 140,
        h: 40,
        rotation: 0,
        color: "#231f1d",
      },
    });

    const { reload } = renderApp(testApp);
    const viewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(viewport);

    const placementEl = await screen.findByTestId(`placement-${placement.id}`);
    const lineEl = screen.getByTestId(`decor-${line.id}`);

    // Drag the Wavy Line up by (0, -56) so its top is at y=264 (within 9px of placement's bottom y=260!)
    fireEvent.pointerDown(lineEl, { button: 0, clientX: 300, clientY: 340, pointerId: 10 });
    fireEvent.pointerMove(window, { clientX: 300, clientY: 284, pointerId: 10 });

    expect(screen.getByTestId("snap-preview-label")).toHaveTextContent(/snap to botanical print/i);

    fireEvent.pointerUp(window, { clientX: 300, clientY: 284, pointerId: 10 });

    // Line snaps flush underneath the Placement at y=260 and marks both snapped!
    await waitFor(() => {
      expect(lineEl).toHaveAttribute("data-x", "230");
      expect(lineEl).toHaveAttribute("data-y", "260");
      expect(lineEl).toHaveAttribute("data-snapped", "true");
      expect(placementEl).toHaveAttribute("data-snapped", "true");
    });

    // Dragging the Placement by (+50, +30) moves BOTH Placement and Line together!
    fireEvent.pointerDown(placementEl, { button: 0, clientX: 300, clientY: 180, pointerId: 11 });
    fireEvent.pointerMove(window, { clientX: 350, clientY: 210, pointerId: 11 });
    fireEvent.pointerUp(window, { clientX: 350, clientY: 210, pointerId: 11 });

    await waitFor(() => {
      expect(placementEl).toHaveAttribute("data-x", "250");
      expect(placementEl).toHaveAttribute("data-y", "130");
      expect(lineEl).toHaveAttribute("data-x", "280");
      expect(lineEl).toHaveAttribute("data-y", "290");
    });

    // Resizing the Placement taller by (+0, +40) shifts the snapped Line down by +40!
    const resizeHandle = within(placementEl).getByRole("button", { name: /resize botanical print/i });
    fireEvent.pointerDown(resizeHandle, { button: 0, clientX: 450, clientY: 290, pointerId: 12 });
    fireEvent.pointerMove(window, { clientX: 450, clientY: 330, pointerId: 12 });
    fireEvent.pointerUp(window, { clientX: 450, clientY: 330, pointerId: 12 });

    await waitFor(() => {
      expect(placementEl).toHaveAttribute("data-h", "200");
      expect(lineEl).toHaveAttribute("data-y", "330");
    });

    // Reload and verify the snap relationship persists across reload
    reload();
    const freshViewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(freshViewport);

    const persistedPlacement = await screen.findByTestId(`placement-${placement.id}`);
    const persistedLine = screen.getByTestId(`decor-${line.id}`);
    expect(persistedPlacement).toHaveAttribute("data-snapped", "true");
    expect(persistedLine).toHaveAttribute("data-snapped", "true");

    // Select the Line -> on-canvas snap pin badge appears and clicking it unsnaps them
    fireEvent.pointerDown(persistedLine, { button: 0, clientX: 350, clientY: 350, pointerId: 13 });
    fireEvent.pointerUp(window, { clientX: 350, clientY: 350, pointerId: 13 });

    const snapPin = await screen.findByRole("button", { name: /unsnap from botanical print/i });
    await user.click(snapPin);

    await waitFor(() => {
      expect(persistedLine).toHaveAttribute("data-snapped", "false");
      expect(persistedPlacement).toHaveAttribute("data-snapped", "false");
    });

    // Moving the Placement now does NOT move the unsnapped Line
    fireEvent.pointerDown(persistedPlacement, { button: 0, clientX: 350, clientY: 220, pointerId: 14 });
    fireEvent.pointerMove(window, { clientX: 400, clientY: 220, pointerId: 14 });
    fireEvent.pointerUp(window, { clientX: 400, clientY: 220, pointerId: 14 });

    await waitFor(() => {
      expect(persistedPlacement).toHaveAttribute("data-x", "300");
    });
    expect(persistedLine).toHaveAttribute("data-x", "280");

    // Re-snap via Alt-drag test: first snap Line back to Placement via ContextBar Snap to...
    fireEvent.pointerDown(persistedLine, { button: 0, clientX: 350, clientY: 350, pointerId: 15 });
    fireEvent.pointerUp(window, { clientX: 350, clientY: 350, pointerId: 15 });
    await user.click(
      within(screen.getByRole("toolbar", { name: /selection actions/i })).getByRole("button", {
        name: /snap to/i,
      }),
    );
    fireEvent.pointerDown(persistedPlacement, { button: 0, clientX: 360, clientY: 220, pointerId: 16 });
    fireEvent.pointerUp(window, { clientX: 360, clientY: 220, pointerId: 16 });

    await waitFor(() => {
      expect(persistedLine).toHaveAttribute("data-snapped", "true");
    });

    // Alt + Drag the Line away -> tears off (unsnaps) cleanly without dragging Placement!
    fireEvent.pointerDown(persistedLine, {
      button: 0,
      altKey: true,
      clientX: 350,
      clientY: 350,
      pointerId: 17,
    });
    fireEvent.pointerMove(window, { altKey: true, clientX: 350, clientY: 450, pointerId: 17 });
    fireEvent.pointerUp(window, { altKey: true, clientX: 350, clientY: 450, pointerId: 17 });

    await waitFor(() => {
      expect(persistedLine).toHaveAttribute("data-y", "430");
      expect(persistedLine).toHaveAttribute("data-snapped", "false");
      expect(persistedPlacement).toHaveAttribute("data-y", "130");
    });
  });

  it("supports explicit Snap to... and multi-select Snap/Unsnap for any item kinds including freehand Strokes", async () => {
    const user = userEvent.setup();
    const { testApp, api } = createSeededApp();

    const board = await api.createBoard({ name: "Any-to-Any Snap Spread" });

    // Seed a Stroke and a Note far apart on the board
    const stroke = await api.createElement(board.id, {
      kind: "stroke",
      payload: {
        points: [
          [100, 100],
          [180, 120],
        ],
        color: "#231f1d",
        brush: "pen",
      },
    });

    const note = await api.createElement(board.id, {
      kind: "note",
      payload: {
        x: 340,
        y: 120,
        w: 180,
        h: 100,
        rotation: 0,
        text: "Sketch caption",
        font: "hand",
        fontSizePt: 18,
        textColor: "#231f1d",
        bgColor: "#fef3c7",
      },
    });

    renderApp(testApp);
    const viewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(viewport);

    const strokeEl = await screen.findByTestId(`stroke-${stroke.id}`);
    const noteEl = screen.getByTestId(`note-${note.id}`);

    // Select the Stroke via its hit path -> Stroke ContextBar with "Snap to..." appears
    const strokeHit = screen
      .getByTestId("strokes-svg-layer")
      .querySelector(`[data-stroke-hit="${stroke.id}"]`) as SVGPathElement;
    expect(strokeHit).not.toBeNull();

    fireEvent.pointerDown(strokeHit, { button: 0, clientX: 140, clientY: 110, pointerId: 20 });
    fireEvent.pointerUp(window, { clientX: 140, clientY: 110, pointerId: 20 });
    expect(strokeEl).toHaveAttribute("data-selected", "true");

    const contextBar = screen.getByRole("toolbar", { name: /selection actions/i });
    await user.click(within(contextBar).getByRole("button", { name: /snap to/i }));
    expect(screen.getByTestId("snap-pick-banner")).toBeInTheDocument();

    // Click the Note to snap the Stroke to the Note
    fireEvent.pointerDown(noteEl, { button: 0, clientX: 400, clientY: 160, pointerId: 21 });
    fireEvent.pointerUp(window, { clientX: 400, clientY: 160, pointerId: 21 });

    await waitFor(() => {
      expect(strokeEl).toHaveAttribute("data-snapped", "true");
      expect(noteEl).toHaveAttribute("data-snapped", "true");
    });

    // Drag the Note by (+40, +50) -> Stroke moves with it!
    const pathBefore = strokeEl.getAttribute("d");
    fireEvent.pointerDown(noteEl, { button: 0, clientX: 400, clientY: 160, pointerId: 22 });
    fireEvent.pointerMove(window, { clientX: 440, clientY: 210, pointerId: 22 });
    fireEvent.pointerUp(window, { clientX: 440, clientY: 210, pointerId: 22 });

    await waitFor(() => {
      expect(noteEl).toHaveAttribute("data-x", "380");
      expect(noteEl).toHaveAttribute("data-y", "170");
      expect(strokeEl.getAttribute("d")).not.toBe(pathBefore);
    });

    // Click Unsnap in ContextBar -> separates cleanly
    const barAfter = screen.getByRole("toolbar", { name: /selection actions/i });
    await user.click(within(barAfter).getByRole("button", { name: /^unsnap$/i }));

    await waitFor(() => {
      expect(noteEl).toHaveAttribute("data-snapped", "false");
      expect(strokeEl).toHaveAttribute("data-snapped", "false");
    });

    // Multi-select Note + Stroke via Shift-click -> ContextBar shows "Snap" button
    fireEvent.pointerDown(strokeHit, {
      button: 0,
      shiftKey: true,
      clientX: 180,
      clientY: 160,
      pointerId: 23,
    });
    fireEvent.pointerUp(window, { clientX: 180, clientY: 160, pointerId: 23 });

    const multiBar = screen.getByRole("toolbar", { name: /selection actions/i });
    await user.click(within(multiBar).getByRole("button", { name: /snap$/i }));

    await waitFor(() => {
      expect(noteEl).toHaveAttribute("data-snapped", "true");
      expect(strokeEl).toHaveAttribute("data-snapped", "true");
    });
  });
});
