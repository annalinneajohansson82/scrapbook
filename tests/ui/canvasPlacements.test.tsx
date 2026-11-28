import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { createLibraryRepo } from "../../server/db/libraryRepo";
import { renderApp } from "../helpers/renderApp";
import type { TestAppHandle } from "../helpers/testApp";

// Minimal valid 1x1 PNG bytes
const TINY_PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0xf8, 0xcf, 0xc0, 0xf0,
  0x1f, 0x00, 0x05, 0x00, 0x01, 0xff, 0x89, 0x99, 0x3d, 0x1d, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45,
  0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

const TINY_MP4_BYTES = Uint8Array.from([
  0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32,
]);

describe("Board Canvas & Placements UI Seam", () => {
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

  it("provides toolbar-first Pan/Select navigation, zoom controls, + Board quick-add for all item types, live usage badges, and Library cascade deletion", async () => {
    const user = userEvent.setup();
    const { testApp } = mountApp();

    // Seed a bookmark Library Item so all 4 item types can be placed
    const libraryRepo = createLibraryRepo(testApp.db);
    libraryRepo.createItem({
      type: "bookmark",
      title: "Japanese Paper Museum",
      sourceUrl: "https://papermuseum.example/washi",
      tags: ["paper"],
    });

    // Wait for canvas and floating chrome
    const selectBtn = await screen.findByRole("button", { name: /select/i });
    const panBtn = screen.getByRole("button", { name: /pan/i });
    expect(selectBtn).toHaveAttribute("aria-pressed", "true");
    expect(panBtn).toHaveAttribute("aria-pressed", "false");

    // Bottom-right zoom controls (-, %, +)
    const zoomInBtn = screen.getByRole("button", { name: /zoom in/i });
    const zoomOutBtn = screen.getByRole("button", { name: /zoom out/i });
    const zoomResetBtn = screen.getByRole("button", { name: /reset zoom/i });
    expect(zoomResetBtn).toHaveTextContent("100%");

    await user.click(zoomInBtn);
    expect(zoomResetBtn).toHaveTextContent("115%");

    await user.click(zoomOutBtn);
    expect(zoomResetBtn).toHaveTextContent("100%");

    // Wheel zoom on canvas viewport
    const viewport = screen.getByTestId("board-paper");
    fireEvent.wheel(viewport, { deltaY: -120, clientX: 400, clientY: 300 });
    expect(zoomResetBtn).toHaveTextContent("108%");

    // Reset zoom button snaps back to 100%
    await user.click(zoomResetBtn);
    expect(zoomResetBtn).toHaveTextContent("100%");

    // Switch to Pan tool and drag empty canvas to pan camera
    await user.click(panBtn);
    expect(panBtn).toHaveAttribute("aria-pressed", "true");
    const world = screen.getByTestId("canvas-world");
    expect(world).toHaveAttribute("data-camera-x", "0");
    expect(world).toHaveAttribute("data-camera-y", "0");

    fireEvent.pointerDown(viewport, { button: 0, clientX: 200, clientY: 200, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 260, clientY: 245, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 260, clientY: 245, pointerId: 1 });

    expect(world).toHaveAttribute("data-camera-x", "60");
    expect(world).toHaveAttribute("data-camera-y", "45");

    // Reset camera back to origin
    await user.click(zoomResetBtn);
    expect(world).toHaveAttribute("data-camera-x", "0");
    expect(world).toHaveAttribute("data-camera-y", "0");
    await user.click(selectBtn);

    // Open Library drawer and upload image, video, and note
    await user.click(screen.getByRole("button", { name: /library/i }));
    const drawer = screen.getByRole("complementary", { name: /library/i });
    const fileInput = within(drawer).getByLabelText(/upload files/i) as HTMLInputElement;

    await user.upload(fileInput, [
      new File([TINY_PNG_BYTES], "ceramics-bowl.png", { type: "image/png" }),
      new File([TINY_MP4_BYTES], "kiln-fire.mp4", { type: "video/mp4" }),
      new File(["Warm stoneware clay notes"], "clay-notes.md", { type: "text/markdown" }),
    ]);

    await waitFor(() => {
      expect(within(drawer).getByRole("article", { name: "ceramics-bowl" })).toBeInTheDocument();
      expect(within(drawer).getByRole("article", { name: "kiln-fire" })).toBeInTheDocument();
      expect(within(drawer).getByRole("article", { name: "clay-notes" })).toBeInTheDocument();
      expect(
        within(drawer).getByRole("article", { name: "Japanese Paper Museum" }),
      ).toBeInTheDocument();
    });

    // Initially 0 boards badge on image card
    const bowlCard = within(drawer).getByRole("article", { name: "ceramics-bowl" });
    expect(within(bowlCard).getByText("0 boards")).toBeInTheDocument();

    // Quick-add all 4 item types to the Board
    for (const title of [
      "ceramics-bowl",
      "kiln-fire",
      "clay-notes",
      "Japanese Paper Museum",
    ]) {
      const card = within(drawer).getByRole("article", { name: title });
      await user.click(within(card).getByRole("button", { name: /\+ board/i }));
    }

    // Verify all 4 Placements render on the canvas
    await waitFor(() => {
      expect(within(world).getByRole("img", { name: "ceramics-bowl" })).toBeInTheDocument();
      expect(world.querySelector("video")).not.toBeNull();
      expect(within(world).getByText(/Warm stoneware clay notes/i)).toBeInTheDocument();
      const link = within(world).getByRole("link", { name: /papermuseum\.example/i });
      expect(link).toHaveAttribute("href", "https://papermuseum.example/washi");
    });

    // Usage badge immediately updates to "1 board"
    await waitFor(() => {
      const refreshedCard = within(drawer).getByRole("article", { name: "ceramics-bowl" });
      expect(within(refreshedCard).getByText("1 board")).toBeInTheDocument();
    });

    // Deleting a Library Item from the drawer immediately removes its Placement from the Board
    const cardToDelete = within(drawer).getByRole("article", { name: "ceramics-bowl" });
    await user.click(within(cardToDelete).getByRole("button", { name: /^delete$/i }));

    await waitFor(() => {
      expect(within(world).queryByRole("img", { name: "ceramics-bowl" })).not.toBeInTheDocument();
    });
  });

  it("supports Pointer-Event drag-and-drop from the Library drawer onto exact zoomed/panned world coordinates with floating drag ghost", async () => {
    const user = userEvent.setup();
    const { reload } = mountApp();

    const viewport = await screen.findByTestId("board-paper");
    const world = screen.getByTestId("canvas-world");

    // Open Library drawer first
    await user.click(screen.getByRole("button", { name: /library/i }));
    const drawer = screen.getByRole("complementary", { name: /library/i });

    // Give viewport and drawer realistic desktop geometry in jsdom
    viewport.getBoundingClientRect = () =>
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
    drawer.getBoundingClientRect = () =>
      ({
        left: 840,
        top: 0,
        right: 1200,
        bottom: 800,
        width: 360,
        height: 800,
        x: 840,
        y: 0,
        toJSON() {},
      }) as DOMRect;

    // Upload an image into the Library
    const fileInput = within(drawer).getByLabelText(/upload files/i) as HTMLInputElement;
    await user.upload(
      fileInput,
      new File([TINY_PNG_BYTES], "sunset-polaroid.png", { type: "image/png" }),
    );
    const card = await within(drawer).findByRole("article", { name: "sunset-polaroid" });
    const cardMedia = card.querySelector(".lib-card-media") as HTMLElement;
    expect(cardMedia).not.toBeNull();

    // Pan camera to (+100, +40), then wheel-zoom at (100, 40) -> zoom = 1.08, x = 100, y = 40
    await user.click(screen.getByRole("button", { name: /pan/i }));
    fireEvent.pointerDown(viewport, { button: 0, clientX: 200, clientY: 200, pointerId: 2 });
    fireEvent.pointerMove(window, { clientX: 300, clientY: 240, pointerId: 2 });
    fireEvent.pointerUp(window, { clientX: 300, clientY: 240, pointerId: 2 });
    fireEvent.wheel(viewport, { deltaY: -120, clientX: 100, clientY: 40 });
    await user.click(screen.getByRole("button", { name: /select/i }));

    expect(world).toHaveAttribute("data-camera-x", "100");
    expect(world).toHaveAttribute("data-camera-y", "40");
    expect(world).toHaveAttribute("data-camera-zoom", "1.08");

    // Drag inside the drawer and release inside the drawer -> cancelled (0 placements)
    fireEvent.pointerDown(cardMedia, { button: 0, clientX: 950, clientY: 200, pointerId: 3 });
    fireEvent.pointerMove(window, { clientX: 960, clientY: 230, pointerId: 3 });
    expect(screen.getByTestId("drag-ghost")).toBeInTheDocument();
    fireEvent.pointerUp(window, { clientX: 960, clientY: 230, pointerId: 3 });
    expect(screen.queryByTestId("drag-ghost")).not.toBeInTheDocument();
    expect(world.querySelectorAll("[data-placement-id]")).toHaveLength(0);

    // Drag from drawer onto canvas at client (424, 364) -> world (300, 300)
    fireEvent.pointerDown(cardMedia, { button: 0, clientX: 950, clientY: 200, pointerId: 4 });
    fireEvent.pointerMove(window, { clientX: 424, clientY: 364, pointerId: 4 });
    expect(screen.getByTestId("drag-ghost")).toBeInTheDocument();
    fireEvent.pointerUp(window, { clientX: 424, clientY: 364, pointerId: 4 });
    expect(screen.queryByTestId("drag-ghost")).not.toBeInTheDocument();

    // Placement center lands at exact world (300, 300) -> for 240x240 image, top-left is (180, 180)
    await waitFor(() => {
      const node = world.querySelector("[data-placement-id]") as HTMLElement | null;
      expect(node).not.toBeNull();
      const x = Number(node!.getAttribute("data-x"));
      const y = Number(node!.getAttribute("data-y"));
      const w = Number(node!.getAttribute("data-w"));
      const h = Number(node!.getAttribute("data-h"));
      expect(x + w / 2).toBe(300);
      expect(y + h / 2).toBe(300);
    });

    // Usage badge increments immediately
    await waitFor(() => {
      const refreshed = within(drawer).getByRole("article", { name: "sunset-polaroid" });
      expect(within(refreshed).getByText("1 board")).toBeInTheDocument();
    });

    // Persists across reload
    reload();
    const freshWorld = await screen.findByTestId("canvas-world");
    await waitFor(() => {
      const node = freshWorld.querySelector("[data-placement-id]") as HTMLElement | null;
      expect(node).not.toBeNull();
      const x = Number(node!.getAttribute("data-x"));
      const y = Number(node!.getAttribute("data-y"));
      const w = Number(node!.getAttribute("data-w"));
      const h = Number(node!.getAttribute("data-h"));
      expect(x + w / 2).toBe(300);
      expect(y + h / 2).toBe(300);
    });
  });

  it("supports single & Shift/marquee multi-select, group move, corner resize, top-handle rotate, layer ordering (↑/↓), and non-destructive removal via ContextBar and Delete key", async () => {
    const user = userEvent.setup();
    const { testApp, api, reload } = mountApp();

    const viewport = await screen.findByTestId("board-paper");
    viewport.getBoundingClientRect = () =>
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

    // Seed two library items and place them onto the active board at known coordinates
    const libraryRepo = createLibraryRepo(testApp.db);
    const itemA = libraryRepo.createItem({
      type: "note",
      title: "Card Alpha",
      content: "Alpha body",
    });
    const itemB = libraryRepo.createItem({
      type: "note",
      title: "Card Beta",
      content: "Beta body",
    });

    const boards = await api.listBoards();
    const boardId = boards[0].id;
    const pA = await api.createPlacement(boardId, {
      libraryItemId: itemA.id,
      x: 100,
      y: 100,
      w: 200,
      h: 160,
    });
    const pB = await api.createPlacement(boardId, {
      libraryItemId: itemB.id,
      x: 400,
      y: 120,
      w: 200,
      h: 160,
    });

    reload();

    const freshViewport = await screen.findByTestId("board-paper");
    freshViewport.getBoundingClientRect = () =>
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

    const nodeA = await screen.findByTestId(`placement-${pA.id}`);
    const nodeB = screen.getByTestId(`placement-${pB.id}`);

    // Select nodeA -> floating ContextBar appears
    fireEvent.pointerDown(nodeA, { button: 0, clientX: 150, clientY: 150, pointerId: 10 });
    fireEvent.pointerUp(window, { clientX: 150, clientY: 150, pointerId: 10 });
    expect(nodeA).toHaveAttribute("data-selected", "true");

    const contextBar = screen.getByRole("toolbar", { name: /selection actions/i });
    expect(within(contextBar).getByText("Card Alpha")).toBeInTheDocument();

    // Bring Alpha forward above Beta using ↑ button
    const zABefore = Number(nodeA.getAttribute("data-z"));
    const zBBefore = Number(nodeB.getAttribute("data-z"));
    expect(zABefore).toBeLessThan(zBBefore);

    await user.click(within(contextBar).getByRole("button", { name: /bring forward/i }));
    await waitFor(() => {
      expect(Number(nodeA.getAttribute("data-z"))).toBeGreaterThan(zBBefore);
    });

    // Send Alpha back below Beta using ↓ button
    await user.click(within(contextBar).getByRole("button", { name: /send back/i }));
    await waitFor(() => {
      expect(Number(nodeA.getAttribute("data-z"))).toBeLessThan(zBBefore);
    });

    // Corner resize nodeA by (+60, +40)
    const resizeHandle = within(nodeA).getByRole("button", { name: /resize card alpha/i });
    fireEvent.pointerDown(resizeHandle, { button: 0, clientX: 300, clientY: 260, pointerId: 11 });
    fireEvent.pointerMove(window, { clientX: 360, clientY: 300, pointerId: 11 });
    fireEvent.pointerUp(window, { clientX: 360, clientY: 300, pointerId: 11 });

    await waitFor(() => {
      expect(nodeA).toHaveAttribute("data-w", "260");
      expect(nodeA).toHaveAttribute("data-h", "200");
    });

    // Top-handle rotate nodeA from top (0 deg) clockwise by 90 deg around center (230, 200)
    const rotateHandle = within(nodeA).getByRole("button", { name: /rotate card alpha/i });
    fireEvent.pointerDown(rotateHandle, { button: 0, clientX: 230, clientY: 80, pointerId: 12 });
    fireEvent.pointerMove(window, { clientX: 350, clientY: 200, pointerId: 12 });
    fireEvent.pointerUp(window, { clientX: 350, clientY: 200, pointerId: 12 });

    await waitFor(() => {
      expect(nodeA).toHaveAttribute("data-rotation", "90");
    });

    // Shift+click nodeB to multi-select both -> group drag moves both by (+50, +30)
    fireEvent.pointerDown(nodeB, {
      button: 0,
      shiftKey: true,
      clientX: 450,
      clientY: 160,
      pointerId: 13,
    });
    fireEvent.pointerUp(window, { clientX: 450, clientY: 160, pointerId: 13 });

    expect(nodeA).toHaveAttribute("data-selected", "true");
    expect(nodeB).toHaveAttribute("data-selected", "true");
    expect(within(contextBar).getByText(/2 selected/i)).toBeInTheDocument();

    // Drag nodeA while both are selected -> both move together
    fireEvent.pointerDown(nodeA, { button: 0, clientX: 200, clientY: 200, pointerId: 14 });
    fireEvent.pointerMove(window, { clientX: 250, clientY: 230, pointerId: 14 });
    fireEvent.pointerUp(window, { clientX: 250, clientY: 230, pointerId: 14 });

    await waitFor(() => {
      expect(nodeA).toHaveAttribute("data-x", "150");
      expect(nodeA).toHaveAttribute("data-y", "130");
      expect(nodeB).toHaveAttribute("data-x", "450");
      expect(nodeB).toHaveAttribute("data-y", "150");
    });

    // Empty-canvas click clears selection, then marquee drag selects both again
    fireEvent.pointerDown(freshViewport, { button: 0, clientX: 10, clientY: 10, pointerId: 15 });
    fireEvent.pointerUp(window, { clientX: 10, clientY: 10, pointerId: 15 });
    expect(nodeA).toHaveAttribute("data-selected", "false");
    expect(nodeB).toHaveAttribute("data-selected", "false");

    fireEvent.pointerDown(freshViewport, { button: 0, clientX: 50, clientY: 50, pointerId: 16 });
    fireEvent.pointerMove(window, { clientX: 700, clientY: 400, pointerId: 16 });
    expect(screen.getByTestId("canvas-marquee")).toBeInTheDocument();
    fireEvent.pointerUp(window, { clientX: 700, clientY: 400, pointerId: 16 });

    expect(nodeA).toHaveAttribute("data-selected", "true");
    expect(nodeB).toHaveAttribute("data-selected", "true");

    // Select only nodeA and remove via ContextBar Remove button
    fireEvent.pointerDown(nodeA, { button: 0, clientX: 200, clientY: 200, pointerId: 17 });
    fireEvent.pointerUp(window, { clientX: 200, clientY: 200, pointerId: 17 });
    // Deselect first then select A cleanly (since A was part of multi-select)
    fireEvent.pointerDown(freshViewport, { button: 0, clientX: 10, clientY: 10, pointerId: 18 });
    fireEvent.pointerUp(window, { clientX: 10, clientY: 10, pointerId: 18 });
    fireEvent.pointerDown(nodeA, { button: 0, clientX: 200, clientY: 200, pointerId: 19 });
    fireEvent.pointerUp(window, { clientX: 200, clientY: 200, pointerId: 19 });

    await user.click(
      within(screen.getByRole("toolbar", { name: /selection actions/i })).getByRole("button", {
        name: /^remove$/i,
      }),
    );

    await waitFor(() => {
      expect(screen.queryByTestId(`placement-${pA.id}`)).not.toBeInTheDocument();
    });

    // Select nodeB and remove via Delete key
    fireEvent.pointerDown(nodeB, { button: 0, clientX: 480, clientY: 180, pointerId: 20 });
    fireEvent.pointerUp(window, { clientX: 480, clientY: 180, pointerId: 20 });
    fireEvent.keyDown(window, { key: "Delete" });

    await waitFor(() => {
      expect(screen.queryByTestId(`placement-${pB.id}`)).not.toBeInTheDocument();
    });

    // Neither Library Item was deleted — both still live in Library with "0 boards"
    await waitFor(async () => {
      const libAfter = await api.listLibrary();
      expect(libAfter.items.map((i) => i.title).sort()).toEqual(["Card Alpha", "Card Beta"]);
      expect(libAfter.items.every((i) => i.boardUsageCount === 0)).toBe(true);
    });
  });
});
