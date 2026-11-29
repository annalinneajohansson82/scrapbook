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

describe("Journal Notes & Expressive pt Typography UI Seam", () => {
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

  it("creates an editable Board Note via the Note tool, edits text inline on double-click, persists across reload, and leaves Library unpolluted", async () => {
    const user = userEvent.setup();
    const { api, reload } = mountApp();

    const viewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(viewport);

    // Click the Note tool in the left floating toolbar
    const noteToolBtn = screen.getByRole("button", { name: /^note$/i });
    expect(noteToolBtn).toBeEnabled();
    await user.click(noteToolBtn);
    expect(noteToolBtn).toHaveAttribute("aria-pressed", "true");

    // Click empty canvas at (360, 260) to place a new Note
    fireEvent.pointerDown(viewport, { button: 0, clientX: 360, clientY: 260, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 360, clientY: 260, pointerId: 1 });

    // An editable textarea appears immediately for the new Note
    const editor = await screen.findByRole("textbox", { name: /edit note text/i });
    await user.type(editor, "Autumn linen study");
    fireEvent.blur(editor);

    // Note displays its text on canvas
    const world = screen.getByTestId("canvas-world");
    await waitFor(() => {
      const noteEl = world.querySelector("[data-element-kind='note']") as HTMLElement | null;
      expect(noteEl).not.toBeNull();
      expect(noteEl).toHaveTextContent("Autumn linen study");
    });

    // Double-click the Note to edit inline again
    const noteEl = world.querySelector("[data-element-kind='note']") as HTMLElement;
    fireEvent.doubleClick(noteEl);
    const editorAgain = await screen.findByRole("textbox", { name: /edit note text/i });
    await user.clear(editorAgain);
    await user.type(editorAgain, "Kyoto tea house margin note");
    fireEvent.keyDown(editorAgain, { key: "Escape" });

    await waitFor(() => {
      expect(screen.queryByRole("textbox", { name: /edit note text/i })).not.toBeInTheDocument();
      expect(noteEl).toHaveTextContent("Kyoto tea house margin note");
    });

    // Library remains completely empty (Board Notes stay board-local)
    const lib = await api.listLibrary();
    expect(lib.items).toHaveLength(0);

    // Reload and verify Note persists
    reload();
    const freshWorld = await screen.findByTestId("canvas-world");
    await waitFor(() => {
      expect(within(freshWorld).getByText("Kyoto tea house margin note")).toBeInTheDocument();
    });
  });

  it("customizes Note font (all 8 fonts), pt font size (8pt–96pt), text color, transparent paper mode (with light/dark ink polarity), and promotes via Save to Library", async () => {
    const user = userEvent.setup();
    const { api, reload } = mountApp();

    const viewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(viewport);

    // Seed a Note on the active board via API
    const boards = await api.listBoards();
    const boardId = boards[0].id;
    const created = await api.createElement(boardId, {
      kind: "note",
      payload: {
        x: 120,
        y: 120,
        w: 260,
        h: 140,
        rotation: 0,
        text: "Washi Paper Quote",
        font: "hand",
        fontSizePt: 18,
        textColor: "#231f1d",
        bgColor: "#fef3c7",
      },
    });

    const reloaded = reload();
    const freshViewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(freshViewport);

    const noteEl = await screen.findByTestId(`note-${created.id}`);
    fireEvent.pointerDown(noteEl, { button: 0, clientX: 200, clientY: 160, pointerId: 2 });
    fireEvent.pointerUp(window, { clientX: 200, clientY: 160, pointerId: 2 });

    const contextBar = screen.getByRole("toolbar", { name: /selection actions/i });

    // Verify all 8 journal fonts are present in the selector
    const fontSelect = within(contextBar).getByLabelText(/note font/i) as HTMLSelectElement;
    const fontValues = Array.from(fontSelect.options).map((o) => o.value);
    expect(fontValues).toEqual([
      "hand",
      "script",
      "marker",
      "serif",
      "italic",
      "display",
      "mono",
      "sans",
    ]);

    // Change font to Playfair serif
    await user.selectOptions(fontSelect, "serif");
    await waitFor(() => {
      expect(noteEl).toHaveAttribute("data-font", "serif");
      expect(noteEl.querySelector(".note-card")).toHaveClass("font-serif");
    });

    // pt stepper: + increments, − decrements, direct input clamps to [8, 96]
    const incBtn = within(contextBar).getByRole("button", { name: /increase font size/i });
    const decBtn = within(contextBar).getByRole("button", { name: /decrease font size/i });
    const ptInput = within(contextBar).getByLabelText(/font size in pt/i) as HTMLInputElement;
    expect(ptInput.value).toBe("18");

    await user.click(incBtn);
    await waitFor(() => {
      expect(noteEl).toHaveAttribute("data-font-size-pt", "19");
      expect(noteEl.querySelector(".note-card")).toHaveStyle({ fontSize: "19pt" });
    });

    await user.click(decBtn);
    await waitFor(() => {
      expect(noteEl).toHaveAttribute("data-font-size-pt", "18");
    });

    // Direct entry above 96 clamps to 96pt; set to 32pt
    fireEvent.change(ptInput, { target: { value: "120" } });
    fireEvent.blur(ptInput);
    await waitFor(() => {
      expect(noteEl).toHaveAttribute("data-font-size-pt", "96");
    });

    fireEvent.change(ptInput, { target: { value: "32" } });
    fireEvent.blur(ptInput);
    await waitFor(() => {
      expect(noteEl).toHaveAttribute("data-font-size-pt", "32");
      expect(noteEl.querySelector(".note-card")).toHaveStyle({ fontSize: "32pt" });
    });

    // Switch background to transparent (frameless on the light paper, keeping default dark ink)
    const transparentSwatch = within(contextBar).getByRole("button", {
      name: /transparent background/i,
    });
    await user.click(transparentSwatch);

    await waitFor(() => {
      expect(noteEl).toHaveAttribute("data-transparent", "true");
      expect(noteEl).toHaveClass("note-transparent");
      expect(noteEl).toHaveAttribute("data-bg-color", "transparent");
      expect(noteEl).toHaveAttribute("data-text-color", "#231f1d");
    });

    // Change text color to terracotta (#c85a3a)
    const terracottaBtn = within(contextBar).getByRole("button", {
      name: /text color #c85a3a/i,
    });
    await user.click(terracottaBtn);

    await waitFor(() => {
      expect(noteEl).toHaveAttribute("data-text-color", "#c85a3a");
      expect(noteEl.querySelector(".note-card")).toHaveStyle({ color: "#c85a3a" });
    });

    // Save to Library promotes the Note while keeping the Board Note intact
    const saveToLibBtn = within(contextBar).getByRole("button", { name: /save to library/i });
    await user.click(saveToLibBtn);

    await waitFor(async () => {
      const lib = await api.listLibrary();
      expect(lib.items).toHaveLength(1);
      expect(lib.items[0]).toMatchObject({
        type: "note",
        title: "Washi Paper Quote",
        content: "Washi Paper Quote",
      });
    });

    // Board Note is still present on the canvas
    expect(screen.getByTestId(`note-${created.id}`)).toBeInTheDocument();

    // Open Library drawer and verify the promoted note appears there
    await user.click(screen.getByRole("button", { name: /^library \(/i }));
    const drawer = screen.getByRole("complementary", { name: /library/i });
    await waitFor(() => {
      expect(within(drawer).getByRole("article", { name: "Washi Paper Quote" })).toBeInTheDocument();
    });

    // Verify transparent note on a dark board automatically flips default ink to light (#f4efe6)
    await api.updateBoard(boardId, {
      pageBackground: { mode: "color", color: "#1a1715", pattern: "dot", fit: "cover", dim: 0.45 },
    });
    const darkNote = await api.createElement(boardId, {
      kind: "note",
      payload: {
        x: 420,
        y: 120,
        w: 220,
        h: 120,
        rotation: 0,
        text: "Midnight Journal",
        font: "italic",
        fontSizePt: 24,
        textColor: "#231f1d",
        bgColor: "#fef3c7",
      },
    });

    reloaded.unmount();
    reload();
    const darkNoteEl = await screen.findByTestId(`note-${darkNote.id}`);
    fireEvent.pointerDown(darkNoteEl, { button: 0, clientX: 460, clientY: 160, pointerId: 3 });
    fireEvent.pointerUp(window, { clientX: 460, clientY: 160, pointerId: 3 });

    const darkContextBar = screen.getByRole("toolbar", { name: /selection actions/i });
    await user.click(within(darkContextBar).getByRole("button", { name: /transparent background/i }));

    await waitFor(() => {
      expect(darkNoteEl).toHaveAttribute("data-transparent", "true");
      expect(darkNoteEl).toHaveAttribute("data-text-color", "#f4efe6");
    });

    // Also verify first note's persisted font, pt size, color, and transparent mode after reload
    const persistedFirst = screen.getByTestId(`note-${created.id}`);
    expect(persistedFirst).toHaveAttribute("data-font", "serif");
    expect(persistedFirst).toHaveAttribute("data-font-size-pt", "32");
    expect(persistedFirst).toHaveAttribute("data-text-color", "#c85a3a");
    expect(persistedFirst).toHaveAttribute("data-transparent", "true");
  });

  it("supports drag-move, corner resize, top-handle rotate, layer ordering (↑/↓), and removal via ContextBar and Delete key", async () => {
    const user = userEvent.setup();
    const { api, reload } = mountApp();

    const viewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(viewport);

    const boards = await api.listBoards();
    const boardId = boards[0].id;
    const noteA = await api.createElement(boardId, {
      kind: "note",
      payload: {
        x: 100,
        y: 100,
        w: 200,
        h: 120,
        rotation: 0,
        text: "Note One",
        font: "hand",
        fontSizePt: 18,
        textColor: "#231f1d",
        bgColor: "#fef3c7",
      },
    });
    const noteB = await api.createElement(boardId, {
      kind: "note",
      payload: {
        x: 360,
        y: 100,
        w: 200,
        h: 120,
        rotation: 0,
        text: "Note Two",
        font: "mono",
        fontSizePt: 16,
        textColor: "#231f1d",
        bgColor: "#e6efe8",
      },
    });

    reload();
    const freshViewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(freshViewport);

    const elA = await screen.findByTestId(`note-${noteA.id}`);
    const elB = screen.getByTestId(`note-${noteB.id}`);

    // Drag-move noteA by (+70, +40)
    fireEvent.pointerDown(elA, { button: 0, clientX: 150, clientY: 150, pointerId: 10 });
    fireEvent.pointerMove(window, { clientX: 220, clientY: 190, pointerId: 10 });
    fireEvent.pointerUp(window, { clientX: 220, clientY: 190, pointerId: 10 });

    await waitFor(() => {
      expect(elA).toHaveAttribute("data-x", "170");
      expect(elA).toHaveAttribute("data-y", "140");
    });

    // Corner resize noteA by (+50, +30)
    const resizeHandle = within(elA).getByRole("button", { name: /resize note/i });
    fireEvent.pointerDown(resizeHandle, { button: 0, clientX: 370, clientY: 260, pointerId: 11 });
    fireEvent.pointerMove(window, { clientX: 420, clientY: 290, pointerId: 11 });
    fireEvent.pointerUp(window, { clientX: 420, clientY: 290, pointerId: 11 });

    await waitFor(() => {
      expect(elA).toHaveAttribute("data-w", "250");
      expect(elA).toHaveAttribute("data-h", "150");
    });

    // Top-handle rotate noteA by 90 deg around center (170 + 125 = 295, 140 + 75 = 215)
    const rotateHandle = within(elA).getByRole("button", { name: /rotate note/i });
    fireEvent.pointerDown(rotateHandle, { button: 0, clientX: 295, clientY: 100, pointerId: 12 });
    fireEvent.pointerMove(window, { clientX: 410, clientY: 215, pointerId: 12 });
    fireEvent.pointerUp(window, { clientX: 410, clientY: 215, pointerId: 12 });

    await waitFor(() => {
      expect(elA).toHaveAttribute("data-rotation", "90");
    });

    // Layer order: Bring noteA forward above noteB, then send back below noteB
    const zBBefore = Number(elB.getAttribute("data-z"));
    const contextBar = screen.getByRole("toolbar", { name: /selection actions/i });
    await user.click(within(contextBar).getByRole("button", { name: /bring forward/i }));
    await waitFor(() => {
      expect(Number(elA.getAttribute("data-z"))).toBeGreaterThan(zBBefore);
    });

    await user.click(within(contextBar).getByRole("button", { name: /send back/i }));
    await waitFor(() => {
      expect(Number(elA.getAttribute("data-z"))).toBeLessThan(zBBefore);
    });

    // Remove noteA via ContextBar Remove button
    await user.click(within(contextBar).getByRole("button", { name: /^remove$/i }));
    await waitFor(() => {
      expect(screen.queryByTestId(`note-${noteA.id}`)).not.toBeInTheDocument();
    });

    // Select noteB and remove via Delete key
    fireEvent.pointerDown(elB, { button: 0, clientX: 400, clientY: 140, pointerId: 13 });
    fireEvent.pointerUp(window, { clientX: 400, clientY: 140, pointerId: 13 });
    fireEvent.keyDown(window, { key: "Delete" });

    await waitFor(() => {
      expect(screen.queryByTestId(`note-${noteB.id}`)).not.toBeInTheDocument();
    });
  });
});
