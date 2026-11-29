import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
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

describe("Placement Framing, Polaroid Captions & Crop UI Seam", () => {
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

  async function seedImagePlacement(
    rendered: ReturnType<typeof mountApp>,
    filename = "morning-coffee.png",
  ) {
    const uploadRes = await rendered.api.uploadLibraryFiles([
      new File([TINY_PNG_BYTES], filename, { type: "image/png" }),
    ]);
    const boards = await rendered.api.listBoards();
    const board = boards[0];
    const placement = await rendered.api.createPlacement(board.id, {
      libraryItemId: uploadRes.item.id,
      x: 120,
      y: 120,
      w: 260,
      h: 300,
    });
    rendered.reloadClean();
    const node = await screen.findByTestId(`placement-${placement.id}`);
    return { board, item: uploadRes.item, placement, node };
  }

  function selectPlacementNode(node: HTMLElement) {
    fireEvent.pointerDown(node, { button: 0, clientX: 200, clientY: 200, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 200, clientY: 200, pointerId: 1 });
  }

  it("switches an image Placement across none, polaroid, taped, and torn frames with Polaroid chin strictly beneath the photo and persists across reload", async () => {
    const user = userEvent.setup();
    const rendered = mountApp();
    const { placement, node } = await seedImagePlacement(rendered, "espresso-cup.png");

    selectPlacementNode(node);

    const contextBar = screen.getByRole("toolbar", { name: /selection actions/i });
    const frameSelect = within(contextBar).getByLabelText(/frame/i) as HTMLSelectElement;
    expect(frameSelect.value).toBe("none");
    expect(node).toHaveAttribute("data-frame", "none");

    // Switch to polaroid
    await user.selectOptions(frameSelect, "polaroid");

    await waitFor(() => {
      expect(node).toHaveAttribute("data-frame", "polaroid");
      expect(node.className).toContain("frame-polaroid");
    });

    const photoWrap = within(node).getByTestId("polaroid-photo");
    const chin = within(node).getByTestId("polaroid-chin");

    // Invariant: chin is strictly beneath the photo as a following sibling, never inside photoWrap
    expect(photoWrap.contains(chin)).toBe(false);
    expect(photoWrap.nextElementSibling).toBe(chin);
    expect(within(chin).getByText(/double-click to write/i)).toBeInTheDocument();

    // Switch to taped -> renders 2 decorative tape strips and removes polaroid chin
    await user.selectOptions(frameSelect, "taped");
    await waitFor(() => {
      expect(node).toHaveAttribute("data-frame", "taped");
      expect(within(node).getAllByTestId("frame-tape-strip")).toHaveLength(2);
      expect(within(node).queryByTestId("polaroid-chin")).not.toBeInTheDocument();
    });

    // Switch to torn -> removes tape strips and applies torn frame
    await user.selectOptions(frameSelect, "torn");
    await waitFor(() => {
      expect(node).toHaveAttribute("data-frame", "torn");
      expect(node.className).toContain("frame-torn");
      expect(within(node).queryAllByTestId("frame-tape-strip")).toHaveLength(0);
    });

    // Switch back to polaroid and reload to verify persistence
    await user.selectOptions(frameSelect, "polaroid");
    await waitFor(() => {
      expect(node).toHaveAttribute("data-frame", "polaroid");
    });

    rendered.reloadClean();
    const reloadedNode = await screen.findByTestId(`placement-${placement.id}`);
    expect(reloadedNode).toHaveAttribute("data-frame", "polaroid");
    expect(within(reloadedNode).getByTestId("polaroid-chin")).toBeInTheDocument();
  }, 15000);

  it("edits Polaroid captions via double-clicking the bottom chin or ContextBar Caption button, exposes all 8 journal fonts and 8pt-96pt stepper, and persists across reload", async () => {
    const user = userEvent.setup();
    const rendered = mountApp();
    const { placement, node } = await seedImagePlacement(rendered, "kyoto-dusk.png");

    selectPlacementNode(node);

    const contextBar = screen.getByRole("toolbar", { name: /selection actions/i });
    await user.selectOptions(within(contextBar).getByLabelText(/frame/i), "polaroid");

    const chin = await within(node).findByTestId("polaroid-chin");

    // 1. Double-click bottom white chin to edit caption in place
    await user.dblClick(chin);
    const chinInput = within(chin).getByLabelText(/placement caption/i) as HTMLInputElement;
    expect(chinInput).toHaveFocus();
    await user.type(chinInput, "Autumn in Kyoto{Enter}");

    await waitFor(() => {
      expect(within(chin).queryByLabelText(/placement caption/i)).not.toBeInTheDocument();
      expect(within(chin).getByText("Autumn in Kyoto")).toBeInTheDocument();
    });

    // 2. Click Caption button -> edit then Escape cancels without saving
    await user.click(within(contextBar).getByRole("button", { name: /^caption$/i }));
    const cancelInput = within(chin).getByLabelText(/placement caption/i) as HTMLInputElement;
    await user.clear(cancelInput);
    await user.type(cancelInput, "Discard me{Escape}");

    await waitFor(() => {
      expect(within(chin).getByText("Autumn in Kyoto")).toBeInTheDocument();
    });

    // 3. Click Caption button -> edit and blur commits
    await user.click(within(contextBar).getByRole("button", { name: /^caption$/i }));
    const commitInput = within(chin).getByLabelText(/placement caption/i) as HTMLInputElement;
    await user.clear(commitInput);
    await user.type(commitInput, "Golden hour");
    fireEvent.blur(commitInput);

    await waitFor(() => {
      expect(within(chin).getByText("Golden hour")).toBeInTheDocument();
    });

    // 4. All 8 journal fonts are exposed in the ContextBar font picker
    const fontSelect = within(contextBar).getByLabelText(/caption font/i) as HTMLSelectElement;
    const optionValues = Array.from(fontSelect.options).map((o) => o.value);
    expect(optionValues).toEqual([
      "hand",
      "script",
      "marker",
      "serif",
      "italic",
      "display",
      "mono",
      "sans",
    ]);

    await user.selectOptions(fontSelect, "serif");
    await waitFor(() => {
      expect(chin.className).toContain("font-serif");
      expect(chin).toHaveAttribute("data-caption-font", "serif");
    });

    // 5. pt stepper (- | [n] pt | +) with 8pt-96pt bounds
    const decBtn = within(contextBar).getByRole("button", { name: /decrease caption size/i });
    const incBtn = within(contextBar).getByRole("button", { name: /increase caption size/i });
    const ptInput = within(contextBar).getByRole("spinbutton", {
      name: /caption size \(pt\)/i,
    }) as HTMLInputElement;

    expect(ptInput.value).toBe("15");
    await user.click(incBtn);
    await waitFor(() => {
      expect(ptInput.value).toBe("16");
      expect(chin.style.fontSize).toBe("16pt");
    });

    await user.click(decBtn);
    await waitFor(() => {
      expect(ptInput.value).toBe("15");
      expect(chin.style.fontSize).toBe("15pt");
    });

    // Verify lower clamp at 8pt and upper clamp at 96pt
    fireEvent.change(ptInput, { target: { value: "4" } });
    fireEvent.blur(ptInput);
    await waitFor(() => {
      expect(ptInput.value).toBe("8");
      expect(decBtn).toBeDisabled();
    });

    fireEvent.change(ptInput, { target: { value: "120" } });
    fireEvent.blur(ptInput);
    await waitFor(() => {
      expect(ptInput.value).toBe("96");
      expect(incBtn).toBeDisabled();
    });

    // Set final readable size 24pt
    fireEvent.change(ptInput, { target: { value: "24" } });
    fireEvent.blur(ptInput);
    await waitFor(() => {
      expect(chin.style.fontSize).toBe("24pt");
    });

    // 6. Reload and confirm persistence in the dedicated Polaroid bottom chin
    rendered.reloadClean();
    const reloadedNode = await screen.findByTestId(`placement-${placement.id}`);
    const reloadedPhoto = within(reloadedNode).getByTestId("polaroid-photo");
    const reloadedChin = within(reloadedNode).getByTestId("polaroid-chin");
    expect(reloadedPhoto.contains(reloadedChin)).toBe(false);
    expect(reloadedPhoto.nextElementSibling).toBe(reloadedChin);
    expect(within(reloadedChin).getByText("Golden hour")).toBeInTheDocument();
    expect(reloadedChin.className).toContain("font-serif");
    expect(reloadedChin.style.fontSize).toBe("24pt");
  }, 15000);

  it("applies, adjusts (zoom/pan x/pan y), persists, and resets non-destructive crop on image Placements", async () => {
    const user = userEvent.setup();
    const rendered = mountApp();
    const { placement, node } = await seedImagePlacement(rendered, "detail-shot.png");

    selectPlacementNode(node);

    const img = within(node).getByRole("img", { name: "detail-shot" });
    expect(node).toHaveAttribute("data-cropped", "false");
    expect(img.style.transform).toBe("");

    const contextBar = screen.getByRole("toolbar", { name: /selection actions/i });
    const cropBtn = within(contextBar).getByRole("button", { name: /^crop$/i });

    // Click Crop -> applies default non-destructive crop and opens CropAdjuster
    await user.click(cropBtn);

    await waitFor(() => {
      expect(node).toHaveAttribute("data-cropped", "true");
      expect(img.style.transform).toBe("translate(0%, 0%) scale(1.38)");
    });

    const cropDialog = screen.getByRole("dialog", { name: /adjust crop/i });
    const zoomSlider = within(cropDialog).getByLabelText(/zoom/i) as HTMLInputElement;
    const panXSlider = within(cropDialog).getByLabelText(/pan x/i) as HTMLInputElement;
    const panYSlider = within(cropDialog).getByLabelText(/pan y/i) as HTMLInputElement;

    fireEvent.change(zoomSlider, { target: { value: "1.8" } });
    fireEvent.change(panXSlider, { target: { value: "12" } });
    fireEvent.change(panYSlider, { target: { value: "-8" } });

    await waitFor(() => {
      expect(img.style.transform).toBe("translate(12%, -8%) scale(1.8)");
    });

    // Reload -> crop values persist
    rendered.reloadClean();
    const reloadedNode = await screen.findByTestId(`placement-${placement.id}`);
    expect(reloadedNode).toHaveAttribute("data-cropped", "true");
    const reloadedImg = within(reloadedNode).getByRole("img", { name: "detail-shot" });
    expect(reloadedImg.style.transform).toBe("translate(12%, -8%) scale(1.8)");

    // Select again and click Uncrop -> restores uncropped state and persists
    selectPlacementNode(reloadedNode);
    const reloadedBar = screen.getByRole("toolbar", { name: /selection actions/i });
    await user.click(within(reloadedBar).getByRole("button", { name: /^uncrop$/i }));

    await waitFor(() => {
      expect(reloadedNode).toHaveAttribute("data-cropped", "false");
      expect(reloadedImg.style.transform).toBe("");
    });

    rendered.reloadClean();
    const finalNode = await screen.findByTestId(`placement-${placement.id}`);
    expect(finalNode).toHaveAttribute("data-cropped", "false");
    expect(within(finalNode).getByRole("img", { name: "detail-shot" }).style.transform).toBe("");
  }, 15000);

  it("displays optional board-local captions cleanly on non-Polaroid Placements and isolates captions/frames per Board", async () => {
    const user = userEvent.setup();
    const rendered = mountApp();

    // Upload a single shared photo and place it on two distinct Boards
    const uploadRes = await rendered.api.uploadLibraryFiles([
      new File([TINY_PNG_BYTES], "shared-texture.png", { type: "image/png" }),
    ]);
    const boards = await rendered.api.listBoards();
    const boardOne = boards[0];
    const boardTwo = await rendered.api.createBoard({ name: "Board Two" });

    const pOne = await rendered.api.createPlacement(boardOne.id, {
      libraryItemId: uploadRes.item.id,
      x: 100,
      y: 100,
      w: 240,
      h: 220,
    });
    const pTwo = await rendered.api.createPlacement(boardTwo.id, {
      libraryItemId: uploadRes.item.id,
      x: 140,
      y: 140,
      w: 240,
      h: 220,
    });

    rendered.reloadClean();

    // Ensure Board One is active
    const boardSelect = (await screen.findByLabelText(/active board/i)) as HTMLSelectElement;
    if (boardSelect.value !== boardOne.id) {
      await user.selectOptions(boardSelect, boardOne.id);
    }

    const nodeOne = await screen.findByTestId(`placement-${pOne.id}`);
    expect(within(nodeOne).queryByTestId("placement-caption")).not.toBeInTheDocument();
    expect(within(nodeOne).queryByTestId("polaroid-chin")).not.toBeInTheDocument();

    // Select nodeOne, switch to taped frame, and add a board-local caption via ContextBar Caption
    selectPlacementNode(nodeOne);
    const contextBar = screen.getByRole("toolbar", { name: /selection actions/i });
    await user.selectOptions(within(contextBar).getByLabelText(/frame/i), "taped");
    await user.click(within(contextBar).getByRole("button", { name: /^caption$/i }));

    const captionInput = within(nodeOne).getByLabelText(/placement caption/i) as HTMLInputElement;
    expect(captionInput).toHaveFocus();
    await user.type(captionInput, "Washi paper texture study{Enter}");

    const captionStrip = await within(nodeOne).findByTestId("placement-caption");
    const photoWrap = within(nodeOne).getByTestId("placement-photo");
    expect(photoWrap.contains(captionStrip)).toBe(false);
    expect(within(captionStrip).getByText("Washi paper texture study")).toBeInTheDocument();
    expect(within(nodeOne).queryByTestId("polaroid-chin")).not.toBeInTheDocument();

    // Double-click non-Polaroid caption to update it in place
    await user.dblClick(captionStrip);
    const editInput = within(nodeOne).getByLabelText(/placement caption/i) as HTMLInputElement;
    await user.clear(editInput);
    await user.type(editInput, "Taped paper study{Enter}");
    await waitFor(() => {
      expect(within(nodeOne).getByText("Taped paper study")).toBeInTheDocument();
    });

    // Switch to Board Two -> same Library Item must have NO leaked caption or frame
    await user.selectOptions(screen.getByLabelText(/active board/i), boardTwo.id);
    const nodeTwo = await screen.findByTestId(`placement-${pTwo.id}`);
    expect(nodeTwo).toHaveAttribute("data-frame", "none");
    expect(within(nodeTwo).queryByTestId("placement-caption")).not.toBeInTheDocument();
    expect(screen.queryByText("Taped paper study")).not.toBeInTheDocument();

    // Customize Board Two independently as Polaroid
    selectPlacementNode(nodeTwo);
    const barTwo = screen.getByRole("toolbar", { name: /selection actions/i });
    await user.selectOptions(within(barTwo).getByLabelText(/frame/i), "polaroid");
    const chinTwo = await within(nodeTwo).findByTestId("polaroid-chin");
    await user.dblClick(chinTwo);
    await user.type(within(chinTwo).getByLabelText(/placement caption/i), "Board Two Polaroid{Enter}");
    await waitFor(() => {
      expect(within(chinTwo).getByText("Board Two Polaroid")).toBeInTheDocument();
    });

    // Switch back to Board One & reload -> Board One retains taped frame + its own caption
    await user.selectOptions(screen.getByLabelText(/active board/i), boardOne.id);
    await screen.findByTestId(`placement-${pOne.id}`);
    rendered.reloadClean();

    const reloadedOne = await screen.findByTestId(`placement-${pOne.id}`);
    expect(reloadedOne).toHaveAttribute("data-frame", "taped");
    expect(within(reloadedOne).getByTestId("placement-caption")).toHaveTextContent(
      "Taped paper study",
    );
    expect(screen.queryByText("Board Two Polaroid")).not.toBeInTheDocument();
  }, 15000);
});
