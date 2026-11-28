import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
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

describe("Library Drawer UI Seam", () => {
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

  it("opens, expands to full-screen masonry, collapses, hides, and uploads images/videos/notes via picker and drag-and-drop", async () => {
    const user = userEvent.setup();
    const { reload } = mountApp();

    // Wait for top bar Library pill button
    const libraryToggle = await screen.findByRole("button", { name: /library/i });
    expect(libraryToggle).toHaveAttribute("aria-expanded", "false");

    // Open slide-out drawer
    await user.click(libraryToggle);
    const drawer = screen.getByRole("complementary", { name: /library/i });
    expect(drawer).toHaveAttribute("data-open", "true");
    expect(drawer).toHaveAttribute("data-layout", "drawer");

    // Toggle full-screen masonry mode and back
    await user.click(within(drawer).getByRole("button", { name: /full screen/i }));
    expect(drawer).toHaveAttribute("data-layout", "fullscreen");

    await user.click(within(drawer).getByRole("button", { name: /split drawer/i }));
    expect(drawer).toHaveAttribute("data-layout", "drawer");

    // Close drawer cleanly
    await user.click(within(drawer).getByRole("button", { name: /close library/i }));
    expect(drawer).toHaveAttribute("data-open", "false");

    // Re-open and upload an image, video, and markdown note via file picker
    await user.click(libraryToggle);
    const fileInput = within(drawer).getByLabelText(/upload files/i) as HTMLInputElement;

    const pngFile = new File([TINY_PNG_BYTES], "warm-studio.png", { type: "image/png" });
    const mp4File = new File([TINY_MP4_BYTES], "rain-clip.mp4", { type: "video/mp4" });
    const mdFile = new File(["# Washi Paper\nSoft cream deckled edge."], "washi-notes.md", {
      type: "text/markdown",
    });

    await user.upload(fileInput, [pngFile, mp4File, mdFile]);

    await waitFor(() => {
      expect(within(drawer).getByText("warm-studio")).toBeInTheDocument();
      expect(within(drawer).getByText("rain-clip")).toBeInTheDocument();
      expect(within(drawer).getByText("washi-notes")).toBeInTheDocument();
    });

    // Verify image thumbnail rendered with relative media URL
    const img = within(drawer).getByAltText("warm-studio") as HTMLImageElement;
    expect(img.getAttribute("src")).toMatch(/^\/api\/v1\/media\/thumbs\/.*\.webp$/);

    // Verify video card renders inline video player + badge
    const videoEl = drawer.querySelector("video");
    expect(videoEl).not.toBeNull();
    expect(videoEl?.getAttribute("src")).toMatch(/^\/api\/v1\/media\/originals\/.*\.mp4$/);
    expect(within(drawer).getByText(/video/i)).toBeInTheDocument();

    // Verify readable note preview is displayed
    expect(within(drawer).getByText(/Soft cream deckled edge/i)).toBeInTheDocument();

    // Drag and drop a .txt file directly onto the drawer
    const droppedFile = new File(["Dropped quote: make things tactile."], "tactile-quote.txt", {
      type: "text/plain",
    });
    fireEvent.dragOver(drawer, { dataTransfer: { files: [droppedFile] } });
    fireEvent.drop(drawer, { dataTransfer: { files: [droppedFile] } });

    await waitFor(() => {
      expect(within(drawer).getByText("tactile-quote")).toBeInTheDocument();
      expect(within(drawer).getByText(/make things tactile/i)).toBeInTheDocument();
    });

    // Reload app and confirm all 4 items persist in the Library
    reload();
    const freshToggle = await screen.findByRole("button", { name: /library/i });
    await waitFor(() => {
      expect(freshToggle.textContent).toContain("4");
    });
    await user.click(freshToggle);
    const freshDrawer = screen.getByRole("complementary", { name: /library/i });

    await waitFor(() => {
      expect(within(freshDrawer).getByText("warm-studio")).toBeInTheDocument();
      expect(within(freshDrawer).getByText("rain-clip")).toBeInTheDocument();
      expect(within(freshDrawer).getByText("washi-notes")).toBeInTheDocument();
      expect(within(freshDrawer).getByText("tactile-quote")).toBeInTheDocument();
    });
  });

  it("filters live by search query and tag chips, edits item title/tags/sourceUrl, and deletes items with persistence", async () => {
    const user = userEvent.setup();
    const { reload } = mountApp();

    const libraryToggle = await screen.findByRole("button", { name: /library/i });
    await user.click(libraryToggle);
    const drawer = screen.getByRole("complementary", { name: /library/i });

    const fileInput = within(drawer).getByLabelText(/upload files/i) as HTMLInputElement;
    const noteA = new File(["Ceramic glazes and kiln firing notes"], "kiln-log.txt", {
      type: "text/plain",
    });
    const noteB = new File(["Japanese bookbinding stitches"], "binding-guide.md", {
      type: "text/markdown",
    });
    await user.upload(fileInput, [noteA, noteB]);

    await waitFor(() => {
      expect(within(drawer).getByText("kiln-log")).toBeInTheDocument();
      expect(within(drawer).getByText("binding-guide")).toBeInTheDocument();
    });

    // Edit kiln-log: rename title, add tags, set sourceUrl
    const kilnCard = within(drawer).getByRole("article", { name: "kiln-log" });
    await user.click(within(kilnCard).getByRole("button", { name: /^edit$/i }));

    const titleInput = within(kilnCard).getByLabelText(/item title/i);
    await user.clear(titleInput);
    await user.type(titleInput, "Terracotta Glaze Recipe");

    const tagsInput = within(kilnCard).getByLabelText(/item tags/i);
    await user.type(tagsInput, "ceramics, studio");

    const urlInput = within(kilnCard).getByLabelText(/source url/i);
    await user.type(urlInput, "https://example.com/glazes");

    await user.click(within(kilnCard).getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(within(drawer).getByText("Terracotta Glaze Recipe")).toBeInTheDocument();
      expect(within(drawer).getByText("example.com")).toBeInTheDocument();
    });

    // Tag chip appears in header and filters live
    const tagBar = within(drawer).getByRole("group", { name: /filter by tag/i });
    await user.click(within(tagBar).getByRole("button", { name: "#ceramics" }));

    await waitFor(() => {
      expect(within(drawer).getByText("Terracotta Glaze Recipe")).toBeInTheDocument();
      expect(within(drawer).queryByText("binding-guide")).not.toBeInTheDocument();
    });

    // Reset to All tags
    await user.click(within(tagBar).getByRole("button", { name: /^all$/i }));
    await waitFor(() => {
      expect(within(drawer).getByText("binding-guide")).toBeInTheDocument();
    });

    // Live search by note content
    const searchInput = within(drawer).getByLabelText(/search library/i);
    await user.type(searchInput, "bookbinding");

    await waitFor(() => {
      expect(within(drawer).getByText("binding-guide")).toBeInTheDocument();
      expect(within(drawer).queryByText("Terracotta Glaze Recipe")).not.toBeInTheDocument();
    });

    // Clear search
    await user.clear(searchInput);
    await waitFor(() => {
      expect(within(drawer).getByText("Terracotta Glaze Recipe")).toBeInTheDocument();
    });

    // Delete Terracotta Glaze Recipe
    const updatedCard = within(drawer).getByRole("article", { name: "Terracotta Glaze Recipe" });
    await user.click(within(updatedCard).getByRole("button", { name: /^delete$/i }));

    await waitFor(() => {
      expect(within(drawer).queryByText("Terracotta Glaze Recipe")).not.toBeInTheDocument();
      expect(within(drawer).getByText("binding-guide")).toBeInTheDocument();
    });

    // Confirm deletion persists across reload
    reload();
    const freshToggle = await screen.findByRole("button", { name: /library/i });
    await waitFor(() => {
      expect(freshToggle.textContent).toContain("1");
    });
    await user.click(freshToggle);
    const freshDrawer = screen.getByRole("complementary", { name: /library/i });
    await waitFor(() => {
      expect(within(freshDrawer).getByText("binding-guide")).toBeInTheDocument();
      expect(within(freshDrawer).queryByText("Terracotta Glaze Recipe")).not.toBeInTheDocument();
    });
  });
});
