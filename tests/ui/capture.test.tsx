import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import type { Fetcher } from "../../server/app";
import { renderApp } from "../helpers/renderApp";
import { createTestApp, type TestAppHandle } from "../helpers/testApp";

// Minimal valid 1x1 PNG
const TINY_PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0xf8, 0xcf, 0xc0, 0xf0,
  0x1f, 0x00, 0x05, 0x00, 0x01, 0xff, 0x89, 0x99, 0x3d, 0x1d, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45,
  0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

function createFakeFetcher(): Fetcher {
  const routes: Record<string, () => Response> = {
    "https://craft.example.test/ceramic-glazes": () =>
      new Response(
        `<!doctype html><html><head>
          <meta property="og:title" content="Ash Glaze Recipes" />
          <meta property="og:image" content="/thumb.png" />
        </head></html>`,
        { status: 200, headers: { "Content-Type": "text/html" } },
      ),
    "https://craft.example.test/thumb.png": () =>
      new Response(TINY_PNG_BYTES, { status: 200, headers: { "Content-Type": "image/png" } }),
    "https://images.example.test/botanical-sketch.png": () =>
      new Response(TINY_PNG_BYTES, { status: 200, headers: { "Content-Type": "image/png" } }),
  };

  return async (input) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const handler = routes[url];
    if (!handler) {
      return new Response("Not Found", { status: 404 });
    }
    return handler();
  };
}

describe("Capture, Global Paste, Canvas File Drop & Bookmarklet UI Seam", () => {
  const handles: TestAppHandle[] = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.cleanup();
    }
  });

  function mountApp() {
    const testApp = createTestApp({ fetcher: createFakeFetcher() });
    handles.push(testApp);
    return renderApp(testApp);
  }

  it("opens Quick Capture modal to capture URLs onto Library + Board, and opens Bookmarklet modal with draggable javascript: link", async () => {
    const user = userEvent.setup();
    mountApp();

    // Wait for initial board to load
    const captureTrigger = await screen.findByRole("button", { name: /\+\s*capture/i });
    const bookmarkletTrigger = screen.getByRole("button", { name: /bookmarklet/i });

    // Open Quick Capture modal and submit a webpage URL with placement enabled
    await user.click(captureTrigger);
    const captureDialog = screen.getByRole("dialog", { name: /quick capture/i });

    const urlInput = within(captureDialog).getByLabelText(/url/i);
    await user.type(urlInput, "https://craft.example.test/ceramic-glazes");

    const tagsInput = within(captureDialog).getByLabelText(/tags/i);
    await user.type(tagsInput, "ceramics, glaze");

    await user.click(within(captureDialog).getByRole("button", { name: /^capture$/i }));

    // Modal closes and bookmark placement appears on the Board canvas
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /quick capture/i })).not.toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByRole("group", { name: /placement: ash glaze recipes/i })).toBeInTheDocument();
    });

    // Also saved into the central Library with board usage badge
    await user.click(screen.getByRole("button", { name: /library/i }));
    const drawer = screen.getByRole("complementary", { name: /library/i });
    await waitFor(() => {
      const card = within(drawer).getByRole("article", { name: "Ash Glaze Recipes" });
      expect(within(card).getByText("1 board")).toBeInTheDocument();
    });
    await user.click(within(drawer).getByRole("button", { name: /close library/i }));

    // Open Bookmarklet modal and inspect draggable javascript: link
    await user.click(bookmarkletTrigger);
    const bmDialog = screen.getByRole("dialog", { name: /bookmarklet/i });

    await waitFor(() => {
      const dragLink = within(bmDialog).getByRole("link", { name: /save to scrapbook/i });
      const href = dragLink.getAttribute("href") ?? "";
      expect(href).toMatch(/^javascript:/);
      expect(href).toContain("/api/v1/capture");
    });

    // Close with Escape
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /bookmarklet/i })).not.toBeInTheDocument();
    });
  });

  it("handles global Ctrl+V paste for clipboard images, URLs, and plain text (as Board Note), and ignores pastes inside inputs", async () => {
    const user = userEvent.setup();
    const { reload } = mountApp();

    // Wait for board to be ready
    await screen.findByTestId("board-paper");

    function dispatchPaste(
      target: Window | Document | Node | Element,
      clipboardData: {
        files?: File[];
        text?: string;
      },
    ) {
      const event = new Event("paste", { bubbles: true, cancelable: true }) as Event & {
        clipboardData: {
          files: File[];
          items: Array<{ kind: string; type: string; getAsFile: () => File | null }>;
          getData: (type: string) => string;
        };
      };
      const files = clipboardData.files ?? [];
      Object.defineProperty(event, "clipboardData", {
        value: {
          files,
          items: files.map((file) => ({
            kind: "file",
            type: file.type,
            getAsFile: () => file,
          })),
          getData: (type: string) => (type === "text/plain" ? (clipboardData.text ?? "") : ""),
        },
      });
      fireEvent(target, event);
    }

    // 1) Paste image from clipboard -> saved to Library + placed on Board
    const clipImage = new File([TINY_PNG_BYTES], "clipboard-sketch.png", { type: "image/png" });
    dispatchPaste(window, { files: [clipImage] });

    await waitFor(() => {
      expect(screen.getByRole("group", { name: /placement: clipboard-sketch/i })).toBeInTheDocument();
    });

    // 2) Paste image URL from clipboard -> captured via /api/v1/capture + placed on Board
    dispatchPaste(window, { text: "https://images.example.test/botanical-sketch.png" });

    await waitFor(() => {
      expect(screen.getByRole("group", { name: /placement: botanical-sketch/i })).toBeInTheDocument();
    });

    // 3) Paste plain text -> creates a Board Note on the active Board
    dispatchPaste(window, { text: "Try indigo gouache wash on warm cotton paper." });

    await waitFor(() => {
      expect(screen.getByText("Try indigo gouache wash on warm cotton paper.")).toBeInTheDocument();
    });

    // 4) Paste while focused inside an <input> or [contenteditable] is ignored by global paste
    await user.click(screen.getByRole("button", { name: /^library\s*\(/i }));
    const drawer = screen.getByRole("complementary", { name: /library/i });
    const searchInput = within(drawer).getByRole("searchbox", { name: /search library/i });
    searchInput.focus();
    dispatchPaste(searchInput, { text: "Should NOT become a board note" });

    const editableDiv = document.createElement("div");
    editableDiv.setAttribute("contenteditable", "true");
    document.body.appendChild(editableDiv);
    dispatchPaste(editableDiv, { text: "Should NOT paste from contenteditable" });
    editableDiv.remove();

    // Confirm library has both pasted image + captured URL image, and ignored pastes didn't create notes
    await waitFor(() => {
      expect(within(drawer).getByRole("article", { name: "clipboard-sketch" })).toBeInTheDocument();
      expect(within(drawer).getByRole("article", { name: "botanical-sketch" })).toBeInTheDocument();
    });
    expect(screen.queryByText("Should NOT become a board note")).not.toBeInTheDocument();
    expect(screen.queryByText("Should NOT paste from contenteditable")).not.toBeInTheDocument();

    // Verify all pasted placements & Board Note persist across reload
    reload();
    await waitFor(() => {
      expect(screen.getByRole("group", { name: /placement: clipboard-sketch/i })).toBeInTheDocument();
      expect(screen.getByRole("group", { name: /placement: botanical-sketch/i })).toBeInTheDocument();
      expect(screen.getByText("Try indigo gouache wash on warm cotton paper.")).toBeInTheDocument();
    });
  });

  it("drops a local file directly onto the Board canvas, saving it to the Library and placing it at the drop world coordinates", async () => {
    const user = userEvent.setup();
    const { reload } = mountApp();

    const viewport = await screen.findByTestId("board-paper");
    viewport.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 1200,
        height: 800,
        right: 1200,
        bottom: 800,
        x: 0,
        y: 0,
        toJSON() {},
      }) as DOMRect;

    // Pan canvas by (+100, +50) so screen-to-world conversion is verified
    await user.click(screen.getByRole("button", { name: /pan/i }));
    fireEvent.pointerDown(viewport, { button: 0, clientX: 200, clientY: 200, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 300, clientY: 250, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 300, clientY: 250, pointerId: 1 });
    await user.click(screen.getByRole("button", { name: /select/i }));

    // Drop file at client (520, 410) -> world (420, 360)
    // Use MouseEvent because jsdom's fireEvent.drop constructs a plain Event without clientX/clientY
    const droppedFile = new File([TINY_PNG_BYTES], "dropped-collage.png", { type: "image/png" });
    const dragOverEvt = new MouseEvent("dragover", {
      bubbles: true,
      cancelable: true,
      clientX: 520,
      clientY: 410,
    });
    Object.defineProperty(dragOverEvt, "dataTransfer", {
      value: {
        types: ["Files"],
        files: [droppedFile],
        dropEffect: "copy",
      },
    });
    fireEvent(viewport, dragOverEvt);

    const dropEvt = new MouseEvent("drop", {
      bubbles: true,
      cancelable: true,
      clientX: 520,
      clientY: 410,
    });
    Object.defineProperty(dropEvt, "dataTransfer", {
      value: {
        types: ["Files"],
        files: [droppedFile],
      },
    });
    fireEvent(viewport, dropEvt);

    // Placement appears on the Board at the drop world coordinates (centered around 420, 360 -> 300, 240)
    const placementEl = await screen.findByRole("group", {
      name: /placement: dropped-collage/i,
    });
    expect(Number(placementEl.getAttribute("data-x"))).toBe(300);
    expect(Number(placementEl.getAttribute("data-y"))).toBe(240);

    // Also saved into the central Library with "1 board" badge
    await user.click(screen.getByRole("button", { name: /library/i }));
    const drawer = screen.getByRole("complementary", { name: /library/i });
    await waitFor(() => {
      const card = within(drawer).getByRole("article", { name: "dropped-collage" });
      expect(within(card).getByText("1 board")).toBeInTheDocument();
    });

    // Survives reload at the same coordinates
    reload();
    const reloadedEl = await screen.findByRole("group", {
      name: /placement: dropped-collage/i,
    });
    expect(Number(reloadedEl.getAttribute("data-x"))).toBe(300);
    expect(Number(reloadedEl.getAttribute("data-y"))).toBe(240);
  });

  it("pastes at cursor coordinates with cascade offset, auto-sizes long notes, and handles HTML-only <img> clipboard payloads", async () => {
    mountApp();

    const viewport = await screen.findByTestId("board-paper");
    viewport.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 1200,
        height: 800,
        right: 1200,
        bottom: 800,
        x: 0,
        y: 0,
        toJSON() {},
      }) as DOMRect;

    function dispatchRichPaste(clipboardData: {
      files?: File[];
      text?: string;
      html?: string;
    }) {
      const event = new Event("paste", { bubbles: true, cancelable: true }) as Event & {
        clipboardData: {
          files: File[];
          items: Array<{ kind: string; type: string; getAsFile: () => File | null }>;
          getData: (type: string) => string;
        };
      };
      const files = clipboardData.files ?? [];
      Object.defineProperty(event, "clipboardData", {
        value: {
          files,
          items: files.map((file) => ({
            kind: "file",
            type: file.type,
            getAsFile: () => file,
          })),
          getData: (type: string) => {
            if (type === "text/plain") return clipboardData.text ?? "";
            if (type === "text/html") return clipboardData.html ?? "";
            return "";
          },
        },
      });
      fireEvent(window, event);
    }

    // Move pointer over canvas at (400, 300) and paste an image -> placed centered at (400, 300) -> (280, 180)
    fireEvent.pointerMove(viewport, { clientX: 400, clientY: 300 });
    const firstImg = new File([TINY_PNG_BYTES], "cursor-one.png", { type: "image/png" });
    dispatchRichPaste({ files: [firstImg] });

    const firstEl = await screen.findByRole("group", { name: /placement: cursor-one/i });
    expect(Number(firstEl.getAttribute("data-x"))).toBe(280);
    expect(Number(firstEl.getAttribute("data-y"))).toBe(180);

    // Second paste without moving cursor -> cascades by (+24, +24) -> (304, 204)
    const secondImg = new File([TINY_PNG_BYTES], "cursor-two.png", { type: "image/png" });
    dispatchRichPaste({ files: [secondImg] });

    const secondEl = await screen.findByRole("group", { name: /placement: cursor-two/i });
    expect(Number(secondEl.getAttribute("data-x"))).toBe(304);
    expect(Number(secondEl.getAttribute("data-y"))).toBe(204);

    // Long pasted text auto-sizes larger than the default 220x150 note
    const longText = [
      "First paragraph of a longer journal excerpt about linen paper textures, walnut ink, and layered collage.",
      "Second paragraph exploring warm ochre washes alongside pressed botanicals and torn kraft strips.",
      "Third paragraph noting binding stitches and archival adhesive tests for the autumn spread.",
    ].join("\n\n");
    dispatchRichPaste({ text: longText });

    const longNote = await screen.findByRole("group", {
      name: /note: first paragraph of a longer journal/i,
    });
    expect(Number(longNote.getAttribute("data-w"))).toBeGreaterThanOrEqual(360);
    expect(Number(longNote.getAttribute("data-h"))).toBeGreaterThanOrEqual(240);

    // HTML-only <img src="https://..."> paste -> captured as image placement
    dispatchRichPaste({
      html: '<meta charset="utf-8"><img src="https://images.example.test/botanical-sketch.png" alt="Botanical" />',
      text: "",
    });
    await screen.findByRole("group", { name: /placement: botanical-sketch/i });

    // HTML-only <img src="data:image/png;base64,..."> paste -> uploaded as file placement
    const base64Png = Buffer.from(TINY_PNG_BYTES).toString("base64");
    dispatchRichPaste({
      html: `<img src="data:image/png;base64,${base64Png}" />`,
      text: "",
    });
    await screen.findByRole("group", { name: /placement: pasted-image-1/i });

    // Rich HTML with both text and an inline <img> -> keeps text as a Note instead of discarding it
    dispatchRichPaste({
      html: '<p>Keep this prose <img src="https://images.example.test/botanical-sketch.png" /></p>',
      text: "Keep this prose",
    });
    expect(await screen.findByText("Keep this prose")).toBeInTheDocument();
  });
});
