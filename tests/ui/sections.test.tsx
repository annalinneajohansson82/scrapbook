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

describe("Customizable Sections UI Seam", () => {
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

  it("draws a Section via the toolbar Section tool, drags to move, corner-resizes, renames inline on double-click, and persists across reload", async () => {
    const user = userEvent.setup();
    const { api, reload } = mountApp();

    const viewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(viewport);

    // Enable & activate Section tool from left floating toolbar
    const sectionToolBtn = screen.getByRole("button", { name: /^section$/i });
    expect(sectionToolBtn).toBeEnabled();
    await user.click(sectionToolBtn);
    expect(sectionToolBtn).toHaveAttribute("aria-pressed", "true");

    // Drag-to-draw a Section from (100, 120) to (460, 380) => 360x260
    fireEvent.pointerDown(viewport, { button: 0, clientX: 100, clientY: 120, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 460, clientY: 380, pointerId: 1 });
    expect(screen.getByTestId("section-draft")).toBeInTheDocument();
    fireEvent.pointerUp(window, { clientX: 460, clientY: 380, pointerId: 1 });

    // Section appears on canvas with default light-board dark ink (#231f1d), sketch border, tape label
    const world = screen.getByTestId("canvas-world");
    let sectionEl!: HTMLElement;
    await waitFor(() => {
      const found = world.querySelector("[data-element-kind='section']") as HTMLElement | null;
      expect(found).not.toBeNull();
      expect(found).toHaveAttribute("data-selected", "true");
      sectionEl = found!;
    });

    expect(sectionEl).toHaveAttribute("data-x", "100");
    expect(sectionEl).toHaveAttribute("data-y", "120");
    expect(sectionEl).toHaveAttribute("data-w", "360");
    expect(sectionEl).toHaveAttribute("data-h", "260");
    expect(sectionEl).toHaveAttribute("data-border-style", "sketch");
    expect(sectionEl).toHaveAttribute("data-label-style", "tape");
    expect(sectionEl).toHaveAttribute("data-border-color", "#231f1d");
    expect(sectionEl).toHaveAttribute("data-label-color", "#231f1d");
    expect(sectionEl).toHaveAttribute("data-selected", "true");

    // Tool switches back to Select after drawing
    expect(screen.getByRole("button", { name: /^select$/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Drag-to-move section by (+40, +30)
    fireEvent.pointerDown(sectionEl, { button: 0, clientX: 150, clientY: 160, pointerId: 2 });
    fireEvent.pointerMove(window, { clientX: 190, clientY: 190, pointerId: 2 });
    fireEvent.pointerUp(window, { clientX: 190, clientY: 190, pointerId: 2 });

    await waitFor(() => {
      expect(sectionEl).toHaveAttribute("data-x", "140");
      expect(sectionEl).toHaveAttribute("data-y", "150");
    });

    // Corner-resize section by (+60, +40)
    const resizeHandle = within(sectionEl).getByRole("button", { name: /resize section/i });
    fireEvent.pointerDown(resizeHandle, { button: 0, clientX: 500, clientY: 410, pointerId: 3 });
    fireEvent.pointerMove(window, { clientX: 560, clientY: 450, pointerId: 3 });
    fireEvent.pointerUp(window, { clientX: 560, clientY: 450, pointerId: 3 });

    await waitFor(() => {
      expect(sectionEl).toHaveAttribute("data-w", "420");
      expect(sectionEl).toHaveAttribute("data-h", "300");
    });

    // Double-click heading to rename inline
    const heading = within(sectionEl).getByText("Section");
    fireEvent.doubleClick(heading);
    const renameInput = await screen.findByRole("textbox", { name: /section heading/i });
    await user.clear(renameInput);
    await user.type(renameInput, "Autumn Textures{Enter}");

    await waitFor(() => {
      expect(screen.queryByRole("textbox", { name: /section heading/i })).not.toBeInTheDocument();
      expect(within(sectionEl).getByText("Autumn Textures")).toBeInTheDocument();
    });

    // Library remains unpolluted
    expect((await api.listLibrary()).items).toHaveLength(0);

    // Reload and verify geometry + heading persist
    reload();
    const freshWorld = await screen.findByTestId("canvas-world");
    await waitFor(() => {
      const persisted = freshWorld.querySelector(
        "[data-element-kind='section']",
      ) as HTMLElement | null;
      expect(persisted).not.toBeNull();
      expect(persisted).toHaveAttribute("data-x", "140");
      expect(persisted).toHaveAttribute("data-y", "150");
      expect(persisted).toHaveAttribute("data-w", "420");
      expect(persisted).toHaveAttribute("data-h", "300");
      expect(within(persisted!).getByText("Autumn Textures")).toBeInTheDocument();
    });
  });

  it("exposes all 7 border styles (incl. sketch & corners SVG), all 5 heading looks, all 8 fonts, pt stepper (8pt–96pt), color swatches, Rename, and Remove in the floating ContextBar", async () => {
    const user = userEvent.setup();
    const { api, reload } = mountApp();

    const viewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(viewport);

    // Seed a Section via API
    const boards = await api.listBoards();
    const boardId = boards[0].id;
    const created = await api.createElement(boardId, {
      kind: "section",
      payload: {
        x: 120,
        y: 120,
        w: 420,
        h: 280,
        label: "Editorial Mood",
        borderStyle: "sketch",
        borderColor: "#231f1d",
        labelStyle: "tape",
        labelFont: "hand",
        labelSizePt: 16,
        labelColor: "#231f1d",
      },
    });

    const reloaded = reload();
    const freshViewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(freshViewport);

    const sectionEl = await screen.findByTestId(`section-${created.id}`);

    // Initial sketch border renders hand-drawn SVG frame (2 paths)
    expect(sectionEl.querySelector("svg[data-border-svg='sketch']")).toBeInTheDocument();
    expect(sectionEl.querySelectorAll("svg[data-border-svg='sketch'] path")).toHaveLength(2);

    // Select the Section to reveal floating contextual bar
    fireEvent.pointerDown(sectionEl, { button: 0, clientX: 200, clientY: 200, pointerId: 10 });
    fireEvent.pointerUp(window, { clientX: 200, clientY: 200, pointerId: 10 });

    const contextBar = screen.getByRole("toolbar", { name: /selection actions/i });

    // 1. All 7 border styles available and reflected on the Section
    const borderSelect = within(contextBar).getByLabelText(
      /section border style/i,
    ) as HTMLSelectElement;
    expect(Array.from(borderSelect.options).map((o) => o.value)).toEqual([
      "sketch",
      "dashed",
      "dotted",
      "solid",
      "double",
      "corners",
      "none",
    ]);

    for (const style of ["dashed", "dotted", "solid", "double", "none"] as const) {
      await user.selectOptions(borderSelect, style);
      await waitFor(() => {
        expect(sectionEl).toHaveAttribute("data-border-style", style);
        expect(sectionEl.querySelector("svg[data-border-svg]")).not.toBeInTheDocument();
      });
    }

    // Photo corners renders SVG brackets
    await user.selectOptions(borderSelect, "corners");
    await waitFor(() => {
      expect(sectionEl).toHaveAttribute("data-border-style", "corners");
      const cornersSvg = sectionEl.querySelector("svg[data-border-svg='corners']");
      expect(cornersSvg).toBeInTheDocument();
      expect(cornersSvg?.querySelector("path")).toHaveAttribute("stroke", "#231f1d");
    });

    // 2. All 5 heading looks available and reflected
    const labelStyleSelect = within(contextBar).getByLabelText(
      /section heading look/i,
    ) as HTMLSelectElement;
    expect(Array.from(labelStyleSelect.options).map((o) => o.value)).toEqual([
      "tape",
      "pill",
      "tab",
      "underline",
      "plain",
    ]);

    for (const look of ["pill", "tab", "underline", "plain", "tab"] as const) {
      await user.selectOptions(labelStyleSelect, look);
      await waitFor(() => {
        expect(sectionEl).toHaveAttribute("data-label-style", look);
        const labelEl = sectionEl.querySelector("[data-section-label='true']");
        expect(labelEl).toHaveClass(`label-${look}`);
      });
    }

    // 3. All 8 journal fonts in FontSelect
    const fontSelect = within(contextBar).getByLabelText(
      /section heading font/i,
    ) as HTMLSelectElement;
    expect(Array.from(fontSelect.options).map((o) => o.value)).toEqual([
      "hand",
      "script",
      "marker",
      "serif",
      "italic",
      "display",
      "mono",
      "sans",
    ]);

    await user.selectOptions(fontSelect, "display");
    await waitFor(() => {
      expect(sectionEl).toHaveAttribute("data-label-font", "display");
      expect(sectionEl.querySelector("[data-section-label='true']")).toHaveClass("font-display");
    });

    // 4. pt heading size stepper (8pt–96pt)
    const incBtn = within(contextBar).getByRole("button", { name: /increase font size/i });
    const decBtn = within(contextBar).getByRole("button", { name: /decrease font size/i });
    const ptInput = within(contextBar).getByLabelText(
      /heading font size in pt/i,
    ) as HTMLInputElement;
    expect(ptInput.value).toBe("16");

    await user.click(incBtn);
    await waitFor(() => {
      expect(sectionEl).toHaveAttribute("data-label-size-pt", "17");
      expect(sectionEl.querySelector("[data-section-label='true']")).toHaveStyle({
        fontSize: "17pt",
      });
    });

    await user.click(decBtn);
    await waitFor(() => {
      expect(sectionEl).toHaveAttribute("data-label-size-pt", "16");
    });

    // Clamping above 96 -> 96pt, below 8 -> 8pt, then set to 24pt
    fireEvent.change(ptInput, { target: { value: "140" } });
    fireEvent.blur(ptInput);
    await waitFor(() => {
      expect(sectionEl).toHaveAttribute("data-label-size-pt", "96");
    });

    fireEvent.change(ptInput, { target: { value: "4" } });
    fireEvent.blur(ptInput);
    await waitFor(() => {
      expect(sectionEl).toHaveAttribute("data-label-size-pt", "8");
    });

    fireEvent.change(ptInput, { target: { value: "24" } });
    fireEvent.blur(ptInput);
    await waitFor(() => {
      expect(sectionEl).toHaveAttribute("data-label-size-pt", "24");
      expect(sectionEl.querySelector("[data-section-label='true']")).toHaveStyle({
        fontSize: "24pt",
      });
    });

    // 5. Color swatch updates both borderColor & labelColor (including SVG stroke)
    const terracottaBtn = within(contextBar).getByRole("button", {
      name: /section color #c85a3a/i,
    });
    await user.click(terracottaBtn);
    await waitFor(() => {
      expect(sectionEl).toHaveAttribute("data-border-color", "#c85a3a");
      expect(sectionEl).toHaveAttribute("data-label-color", "#c85a3a");
      expect(sectionEl.querySelector("svg[data-border-svg='corners'] path")).toHaveAttribute(
        "stroke",
        "#c85a3a",
      );
      expect(sectionEl.querySelector("[data-section-label='true']")).toHaveStyle({
        color: "#c85a3a",
      });
    });

    // 6. Rename button in ContextBar starts inline heading edit
    await user.click(within(contextBar).getByRole("button", { name: /^rename$/i }));
    const renameInput = await screen.findByRole("textbox", { name: /section heading/i });
    await user.clear(renameInput);
    await user.type(renameInput, "Linen & Terracotta{Enter}");
    await waitFor(() => {
      expect(within(sectionEl).getByText("Linen & Terracotta")).toBeInTheDocument();
    });

    // Reload and verify all customizations persisted
    reloaded.unmount();
    reload();
    const persisted = await screen.findByTestId(`section-${created.id}`);
    expect(persisted).toHaveAttribute("data-border-style", "corners");
    expect(persisted).toHaveAttribute("data-label-style", "tab");
    expect(persisted).toHaveAttribute("data-label-font", "display");
    expect(persisted).toHaveAttribute("data-label-size-pt", "24");
    expect(persisted).toHaveAttribute("data-border-color", "#c85a3a");
    expect(persisted).toHaveAttribute("data-label-color", "#c85a3a");
    expect(within(persisted).getByText("Linen & Terracotta")).toBeInTheDocument();

    // 7. Re-select and Remove via ContextBar
    fireEvent.pointerDown(persisted, { button: 0, clientX: 200, clientY: 200, pointerId: 11 });
    fireEvent.pointerUp(window, { clientX: 200, clientY: 200, pointerId: 11 });
    const freshBar = screen.getByRole("toolbar", { name: /selection actions/i });
    await user.click(within(freshBar).getByRole("button", { name: /^remove$/i }));

    await waitFor(() => {
      expect(screen.queryByTestId(`section-${created.id}`)).not.toBeInTheDocument();
    });
  });

  it("defaults new Sections to dark ink on light boards and light ink on dark boards, supports click-to-create and Delete key removal", async () => {
    const user = userEvent.setup();
    const { api, reload } = mountApp();

    const viewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(viewport);

    // Click-to-create (without dragging) on default light board -> DARK_INK (#231f1d)
    await user.click(screen.getByRole("button", { name: /^section$/i }));
    fireEvent.pointerDown(viewport, { button: 0, clientX: 400, clientY: 300, pointerId: 20 });
    fireEvent.pointerUp(window, { clientX: 400, clientY: 300, pointerId: 20 });

    const world = screen.getByTestId("canvas-world");
    let lightSection!: HTMLElement;
    await waitFor(() => {
      const found = world.querySelector("[data-element-kind='section']") as HTMLElement | null;
      expect(found).not.toBeNull();
      expect(found).toHaveAttribute("data-selected", "true");
      lightSection = found!;
    });
    expect(lightSection).toHaveAttribute("data-w", "360");
    expect(lightSection).toHaveAttribute("data-h", "260");
    expect(lightSection).toHaveAttribute("data-border-color", "#231f1d");
    expect(lightSection).toHaveAttribute("data-label-color", "#231f1d");
    expect(lightSection.querySelector("svg[data-border-svg='sketch'] path")).toHaveAttribute(
      "stroke",
      "#231f1d",
    );

    // Delete key removes the selected Section
    fireEvent.keyDown(window, { key: "Delete" });
    await waitFor(() => {
      expect(world.querySelector("[data-element-kind='section']")).toBeNull();
    });

    // Switch active board Page Background to dark (#1a1715) and reload
    const boards = await api.listBoards();
    await api.updateBoard(boards[0].id, {
      pageBackground: { mode: "color", color: "#1a1715", pattern: "dot", fit: "cover", dim: 0.45 },
    });

    reload();
    const darkViewport = await screen.findByTestId("board-paper");
    mockDesktopViewport(darkViewport);

    // Draw a new Section on the dark board -> defaults to LIGHT_INK (#f4efe6)
    await user.click(screen.getByRole("button", { name: /^section$/i }));
    fireEvent.pointerDown(darkViewport, { button: 0, clientX: 140, clientY: 140, pointerId: 21 });
    fireEvent.pointerMove(window, { clientX: 440, clientY: 340, pointerId: 21 });
    fireEvent.pointerUp(window, { clientX: 440, clientY: 340, pointerId: 21 });

    const darkWorld = screen.getByTestId("canvas-world");
    let darkSection!: HTMLElement;
    await waitFor(() => {
      const found = darkWorld.querySelector("[data-element-kind='section']") as HTMLElement | null;
      expect(found).not.toBeNull();
      expect(found).toHaveAttribute("data-selected", "true");
      darkSection = found!;
    });

    expect(darkSection).toHaveAttribute("data-border-color", "#f4efe6");
    expect(darkSection).toHaveAttribute("data-label-color", "#f4efe6");
    expect(darkSection.querySelector("svg[data-border-svg='sketch'] path")).toHaveAttribute(
      "stroke",
      "#f4efe6",
    );

    // Switch heading look to "plain" and verify light ink is applied cleanly for legibility on dark board
    const contextBar = screen.getByRole("toolbar", { name: /selection actions/i });
    await user.selectOptions(
      within(contextBar).getByLabelText(/section heading look/i),
      "plain",
    );
    await waitFor(() => {
      expect(darkSection.querySelector("[data-section-label='true']")).toHaveStyle({
        color: "#f4efe6",
      });
    });

    // Escape cancels inline rename without deleting or corrupting the heading
    await user.click(within(contextBar).getByRole("button", { name: /^rename$/i }));
    const renameInput = await screen.findByRole("textbox", { name: /section heading/i });
    await user.type(renameInput, "Temporary");
    fireEvent.keyDown(renameInput, { key: "Backspace" });
    fireEvent.keyDown(renameInput, { key: "Escape" });

    await waitFor(() => {
      expect(screen.queryByRole("textbox", { name: /section heading/i })).not.toBeInTheDocument();
      expect(within(darkSection).getByText("Section")).toBeInTheDocument();
    });
  });
});
