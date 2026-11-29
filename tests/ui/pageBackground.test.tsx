import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { PAGE_BG_DARK_SWATCHES, PAGE_BG_LIGHT_SWATCHES } from "../../shared/tokens";
import { renderApp } from "../helpers/renderApp";
import type { TestAppHandle } from "../helpers/testApp";

// Minimal valid 1x1 PNG
const TINY_PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0xf8, 0xcf, 0xc0, 0xf0,
  0x1f, 0x00, 0x05, 0x00, 0x01, 0xff, 0x89, 0x99, 0x3d, 0x1d, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45,
  0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

describe("Page Backgrounds & Default Ink Adaptation UI Seam", () => {
  const handles: TestAppHandle[] = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.cleanup();
    }
  });

  function mountApp() {
    const rendered = renderApp();
    handles.push(rendered.testApp);
    return {
      ...rendered,
      reloadClean() {
        cleanup();
        return rendered.reload();
      },
    };
  }

  it("changes page color via curated light/dark swatches and custom color, adapts paper pattern contrast, toggles dot/lined/graph/none, and persists across reload", async () => {
    const user = userEvent.setup();
    const rendered = mountApp();

    const paper = await screen.findByTestId("board-paper");
    expect(paper).toHaveAttribute("data-bg-mode", "color");
    expect(paper).toHaveAttribute("data-bg-color", "#f6f1e7");
    expect(paper).toHaveAttribute("data-bg-dark", "false");
    expect(paper).toHaveAttribute("data-bg-pattern", "dot");

    // Light paper uses dark subtle pattern ink
    const initialPattern = screen.getByTestId("board-paper-pattern");
    expect(initialPattern).toHaveAttribute("data-pattern-polarity", "light");
    expect(initialPattern.style.backgroundImage).toContain("rgba(45, 38, 30, 0.12)");

    // Open Background popover from top-right bar
    const bgToggle = screen.getByRole("button", { name: /background/i });
    await user.click(bgToggle);

    const popover = screen.getByRole("dialog", { name: /page background/i });

    // All 5 light and 5 dark curated swatches are rendered
    for (const hex of [...PAGE_BG_LIGHT_SWATCHES, ...PAGE_BG_DARK_SWATCHES]) {
      expect(
        within(popover).getByRole("button", { name: new RegExp(hex, "i") }),
      ).toBeInTheDocument();
    }

    // Pick a curated dark swatch (#1a1715) -> pattern contrast adapts automatically to dark page
    await user.click(within(popover).getByRole("button", { name: /#1a1715/i }));
    await waitFor(() => {
      expect(paper).toHaveAttribute("data-bg-color", "#1a1715");
      expect(paper).toHaveAttribute("data-bg-dark", "true");
    });

    const darkPattern = screen.getByTestId("board-paper-pattern");
    expect(darkPattern).toHaveAttribute("data-pattern-polarity", "dark");
    expect(darkPattern.style.backgroundImage).toContain("rgba(255, 255, 255, 0.1)");

    // Pick a custom light color via native color input
    const customInput = within(popover).getByLabelText(/custom page color/i) as HTMLInputElement;
    fireEvent.change(customInput, { target: { value: "#e8f0fe" } });
    await waitFor(() => {
      expect(paper).toHaveAttribute("data-bg-color", "#e8f0fe");
      expect(paper).toHaveAttribute("data-bg-dark", "false");
    });
    expect(screen.getByTestId("board-paper-pattern")).toHaveAttribute(
      "data-pattern-polarity",
      "light",
    );

    // Toggle paper patterns: lined -> graph -> none -> lined
    await user.click(within(popover).getByRole("button", { name: /^lined$/i }));
    await waitFor(() => {
      expect(paper).toHaveAttribute("data-bg-pattern", "lined");
      expect(screen.getByTestId("board-paper-pattern").style.backgroundImage).toContain(
        "repeating-linear-gradient",
      );
    });

    await user.click(within(popover).getByRole("button", { name: /^graph$/i }));
    await waitFor(() => {
      expect(paper).toHaveAttribute("data-bg-pattern", "graph");
      expect(screen.getByTestId("board-paper-pattern").style.backgroundImage).toContain(
        "linear-gradient",
      );
    });

    await user.click(within(popover).getByRole("button", { name: /^none$/i }));
    await waitFor(() => {
      expect(paper).toHaveAttribute("data-bg-pattern", "none");
      expect(screen.queryByTestId("board-paper-pattern")).not.toBeInTheDocument();
    });

    await user.click(within(popover).getByRole("button", { name: /^lined$/i }));
    await waitFor(() => {
      expect(paper).toHaveAttribute("data-bg-pattern", "lined");
    });

    // Opening Library drawer closes Background popover
    await user.click(screen.getByRole("button", { name: /^library \(/i }));
    expect(screen.queryByRole("dialog", { name: /page background/i })).not.toBeInTheDocument();

    // Reload and verify custom color + lined pattern persisted
    rendered.reloadClean();
    const reloadedPaper = await screen.findByTestId("board-paper");
    await waitFor(() => {
      expect(reloadedPaper).toHaveAttribute("data-bg-color", "#e8f0fe");
      expect(reloadedPaper).toHaveAttribute("data-bg-pattern", "lined");
      expect(reloadedPaper).toHaveAttribute("data-bg-dark", "false");
    });
  }, 15000);

  it("supports Set as BG on a selected image Placement, Library image picking, local file upload, cover/tile fit, dim slider (0%-85%), and removing the background image", async () => {
    const user = userEvent.setup();
    const rendered = mountApp();

    // Seed an image Library Item and place it on the active Board
    const uploadRes = await rendered.api.uploadLibraryFiles([
      new File([TINY_PNG_BYTES], "botanical-press.png", { type: "image/png" }),
    ]);
    const boards = await rendered.api.listBoards();
    const board = boards[0];
    const placement = await rendered.api.createPlacement(board.id, {
      libraryItemId: uploadRes.item.id,
      x: 120,
      y: 120,
      w: 240,
      h: 240,
    });

    rendered.reloadClean();

    // Select the image Placement and click Set as BG
    const node = await screen.findByTestId(`placement-${placement.id}`);
    fireEvent.pointerDown(node, { button: 0, clientX: 200, clientY: 200, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 200, clientY: 200, pointerId: 1 });

    const contextBar = screen.getByRole("toolbar", { name: /selection actions/i });
    await user.click(within(contextBar).getByRole("button", { name: /set as bg/i }));

    const paper = screen.getByTestId("board-paper");
    await waitFor(() => {
      expect(paper).toHaveAttribute("data-bg-mode", "image");
      expect(paper).toHaveAttribute("data-bg-dark", "true");
      expect(screen.getByTestId("board-bg-image")).toHaveAttribute(
        "data-bg-image-key",
        uploadRes.item.originalKey,
      );
    });

    // Open Background popover to adjust fit (tile/cover), dim slider, and remove image
    await user.click(screen.getByRole("button", { name: /background/i }));
    const popover = screen.getByRole("dialog", { name: /page background/i });

    // Switch fit to Tile
    await user.click(within(popover).getByRole("button", { name: /^tile$/i }));
    await waitFor(() => {
      const bgImg = screen.getByTestId("board-bg-image");
      expect(bgImg).toHaveAttribute("data-bg-fit", "tile");
      expect(bgImg.style.backgroundRepeat).toBe("repeat");
    });

    // Adjust dim overlay slider to 70% (0.7)
    const dimSlider = within(popover).getByLabelText(/dim overlay/i) as HTMLInputElement;
    fireEvent.change(dimSlider, { target: { value: "0.7" } });
    await waitFor(() => {
      expect(screen.getByTestId("board-bg-scrim")).toHaveAttribute("data-bg-dim", "0.7");
      expect(within(popover).getByText("70%")).toBeInTheDocument();
    });

    // Remove background image
    await user.click(within(popover).getByRole("button", { name: /remove background image/i }));
    await waitFor(() => {
      expect(paper).toHaveAttribute("data-bg-mode", "color");
      expect(paper).toHaveAttribute("data-bg-dark", "false");
      expect(screen.queryByTestId("board-bg-image")).not.toBeInTheDocument();
    });

    // Pick image back from Library picker inside the Background popover
    const libPickBtn = await within(popover).findByRole("button", {
      name: /use botanical-press as background/i,
    });
    await user.click(libPickBtn);
    await waitFor(() => {
      expect(screen.getByTestId("board-bg-image")).toHaveAttribute(
        "data-bg-image-key",
        uploadRes.item.originalKey,
      );
    });

    // Upload a fresh local background image file via popover file input
    const fileInput = within(popover).getByLabelText(/upload background image/i);
    const localBgFile = new File([TINY_PNG_BYTES], "custom-linen.png", { type: "image/png" });
    await user.upload(fileInput, localBgFile);

    let uploadedKey: string | null = null;
    await waitFor(() => {
      const key = screen.getByTestId("board-bg-image").getAttribute("data-bg-image-key");
      expect(key).toMatch(/^originals\/[a-zA-Z0-9._-]+\.png$/);
      expect(key).not.toBe(uploadRes.item.originalKey);
      uploadedKey = key;
    });

    // Reload and verify uploaded image, tile fit, and 0.7 dim overlay persisted
    rendered.reloadClean();
    const reloadedPaper = await screen.findByTestId("board-paper");
    await waitFor(() => {
      expect(reloadedPaper).toHaveAttribute("data-bg-mode", "image");
      expect(screen.getByTestId("board-bg-image")).toHaveAttribute(
        "data-bg-image-key",
        uploadedKey,
      );
      expect(screen.getByTestId("board-bg-image")).toHaveAttribute("data-bg-fit", "tile");
      expect(screen.getByTestId("board-bg-scrim")).toHaveAttribute("data-bg-dim", "0.7");
    });
  }, 15000);

  it("flips default-ink elements and active drawing ink automatically across light↔dark transitions and board switches while preserving custom accent colors", async () => {
    const user = userEvent.setup();
    const rendered = mountApp();

    // Wait for initial board to load
    await screen.findByTestId("board-paper");
    const boards = await rendered.api.listBoards();
    const lightBoard = boards[0];

    // Seed transparent default-ink note, transparent custom-accent note, and opaque card note
    const transparentDefault = await rendered.api.createElement(lightBoard.id, {
      kind: "note",
      payload: {
        x: 80,
        y: 80,
        w: 220,
        h: 100,
        rotation: 0,
        text: "Headline on paper",
        font: "serif",
        fontSizePt: 22,
        textColor: "#231f1d",
        bgColor: "transparent",
      },
    });
    const transparentAccent = await rendered.api.createElement(lightBoard.id, {
      kind: "note",
      payload: {
        x: 320,
        y: 80,
        w: 220,
        h: 100,
        rotation: 0,
        text: "Terracotta margin note",
        font: "hand",
        fontSizePt: 20,
        textColor: "#c85a3a",
        bgColor: "transparent",
      },
    });
    const opaqueCard = await rendered.api.createElement(lightBoard.id, {
      kind: "note",
      payload: {
        x: 560,
        y: 80,
        w: 220,
        h: 100,
        rotation: 0,
        text: "Sticky yellow card",
        font: "hand",
        fontSizePt: 18,
        textColor: "#231f1d",
        bgColor: "#fef3c7",
      },
    });

    // Also create a second dark board to test board-switch active ink sync
    const darkBoard = await rendered.api.createBoard({
      name: "Midnight Spread",
      pageBackground: { mode: "color", color: "#131826" },
    });

    rendered.reloadClean();

    const shell = await screen.findByRole("main");
    const defaultNoteEl = await screen.findByTestId(`note-${transparentDefault.id}`);
    const accentNoteEl = screen.getByTestId(`note-${transparentAccent.id}`);
    const opaqueNoteEl = screen.getByTestId(`note-${opaqueCard.id}`);

    // Initial light board polarity: dark default ink (#231f1d)
    expect(shell).toHaveAttribute("data-active-ink", "#231f1d");
    expect(defaultNoteEl).toHaveAttribute("data-text-color", "#231f1d");
    expect(accentNoteEl).toHaveAttribute("data-text-color", "#c85a3a");
    expect(opaqueNoteEl).toHaveAttribute("data-text-color", "#231f1d");

    // Switch page background to dark swatch #1a1715
    await user.click(screen.getByRole("button", { name: /background/i }));
    const popover = screen.getByRole("dialog", { name: /page background/i });
    await user.click(within(popover).getByRole("button", { name: /#1a1715/i }));

    await waitFor(() => {
      expect(shell).toHaveAttribute("data-active-ink", "#f4efe6");
      expect(defaultNoteEl).toHaveAttribute("data-text-color", "#f4efe6");
      expect(accentNoteEl).toHaveAttribute("data-text-color", "#c85a3a");
      expect(opaqueNoteEl).toHaveAttribute("data-text-color", "#231f1d");
    });

    // Reload and verify flipped colors + light active ink persisted
    rendered.reloadClean();
    const reloadedShell = await screen.findByRole("main");
    const reloadedDefault = await screen.findByTestId(`note-${transparentDefault.id}`);
    expect(reloadedShell).toHaveAttribute("data-active-ink", "#f4efe6");
    expect(reloadedDefault).toHaveAttribute("data-text-color", "#f4efe6");
    expect(screen.getByTestId(`note-${transparentAccent.id}`)).toHaveAttribute(
      "data-text-color",
      "#c85a3a",
    );
    expect(screen.getByTestId(`note-${opaqueCard.id}`)).toHaveAttribute(
      "data-text-color",
      "#231f1d",
    );

    // Switch back to warm light paper (#f6f1e7) -> default ink flips back to #231f1d
    await user.click(screen.getByRole("button", { name: /background/i }));
    const reopenedPopover = screen.getByRole("dialog", { name: /page background/i });
    await user.click(within(reopenedPopover).getByRole("button", { name: /#f6f1e7/i }));

    await waitFor(() => {
      expect(reloadedShell).toHaveAttribute("data-active-ink", "#231f1d");
      expect(reloadedDefault).toHaveAttribute("data-text-color", "#231f1d");
      expect(screen.getByTestId(`note-${transparentAccent.id}`)).toHaveAttribute(
        "data-text-color",
        "#c85a3a",
      );
    });

    // Switching to the dark second Board syncs active drawing ink to #f4efe6, and back to #231f1d
    const boardSelect = screen.getByLabelText(/active board/i);
    await user.selectOptions(boardSelect, darkBoard.id);
    await waitFor(() => {
      expect(reloadedShell).toHaveAttribute("data-active-ink", "#f4efe6");
    });

    await user.selectOptions(boardSelect, lightBoard.id);
    await waitFor(() => {
      expect(reloadedShell).toHaveAttribute("data-active-ink", "#231f1d");
    });
  }, 15000);
});
