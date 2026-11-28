import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { screen, waitFor, within } from "@testing-library/react";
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
    "https://studio.example.test/letterpress": () =>
      new Response(
        `<!doctype html><html><head>
          <meta property="og:title" content="Letterpress Type Specimen" />
          <meta property="og:image" content="/preview.png" />
        </head></html>`,
        { status: 200, headers: { "Content-Type": "text/html" } },
      ),
    "https://studio.example.test/preview.png": () =>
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

describe("Local Inbox Folder Sync UI Seam", () => {
  const handles: TestAppHandle[] = [];
  const tempDirs: string[] = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.cleanup();
    }
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  function makeInboxDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "scrapbook-ui-inbox-"));
    tempDirs.push(dir);
    return dir;
  }

  function mountApp() {
    const testApp = createTestApp({ fetcher: createFakeFetcher() });
    handles.push(testApp);
    return renderApp(testApp);
  }

  it("configures Inbox Folder in Settings (with validation), syncs files from Library header, refreshes masonry wall, and shows summary toast", async () => {
    const user = userEvent.setup();
    const inboxDir = makeInboxDir();
    const { reload } = mountApp();

    const settingsBtn = await screen.findByRole("button", { name: /^settings$/i });
    await user.click(settingsBtn);

    const dialog = screen.getByRole("dialog", { name: /settings/i });
    const pathInput = await within(dialog).findByLabelText(/inbox folder path/i);

    // 1) Invalid directory path shows a clear error alert
    await user.type(pathInput, path.join(inboxDir, "does-not-exist"));
    await user.click(within(dialog).getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(within(dialog).getByRole("alert")).toHaveTextContent(/does not exist/i);
    });

    // 2) Valid directory path saves and closes modal
    await user.clear(pathInput);
    await user.type(pathInput, inboxDir);
    await user.click(within(dialog).getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /settings/i })).not.toBeInTheDocument();
    });

    // 3) Drop supported and unsupported files into the Inbox Folder
    fs.writeFileSync(path.join(inboxDir, "botanical-press.png"), TINY_PNG_BYTES);
    fs.writeFileSync(
      path.join(inboxDir, "color-ideas.md"),
      "# Palette\nWarm linen, burnt sienna, and slate indigo.",
    );
    fs.writeFileSync(
      path.join(inboxDir, "letterpress-link.txt"),
      "https://studio.example.test/letterpress\n",
    );
    fs.writeFileSync(path.join(inboxDir, "manual.pdf"), "%PDF-1.4");

    // 4) Open Library drawer and click Sync
    await user.click(screen.getByRole("button", { name: /^library/i }));
    const drawer = screen.getByRole("complementary", { name: /library/i });
    const syncBtn = within(drawer).getByRole("button", { name: /^sync$/i });
    await user.click(syncBtn);

    // Toast reports imported + skipped counts
    await waitFor(() => {
      const toast = screen.getByRole("status");
      expect(toast).toHaveTextContent(/imported 3 items/i);
      expect(toast).toHaveTextContent(/skipped 1/i);
    });

    // Imported items appear immediately in the Library masonry wall
    await waitFor(() => {
      expect(within(drawer).getByRole("article", { name: "botanical-press" })).toBeInTheDocument();
      expect(within(drawer).getByRole("article", { name: "color-ideas" })).toBeInTheDocument();
      expect(
        within(drawer).getByRole("article", { name: "Letterpress Type Specimen" }),
      ).toBeInTheDocument();
    });

    // Imported files were moved to imported/, while unsupported PDF remained untouched
    expect(fs.existsSync(path.join(inboxDir, "imported", "botanical-press.png"))).toBe(true);
    expect(fs.existsSync(path.join(inboxDir, "imported", "color-ideas.md"))).toBe(true);
    expect(fs.existsSync(path.join(inboxDir, "imported", "letterpress-link.txt"))).toBe(true);
    expect(fs.existsSync(path.join(inboxDir, "manual.pdf"))).toBe(true);

    // 5) Re-running Sync creates no duplicates and reports skipped count
    await user.click(syncBtn);
    await waitFor(() => {
      const toast = screen.getByRole("status");
      expect(toast).toHaveTextContent(/skipped 1/i);
      expect(toast).not.toHaveTextContent(/imported/i);
    });

    // 6) Settings path persists across reload
    reload();
    await user.click(await screen.findByRole("button", { name: /^settings$/i }));
    const reloadedDialog = screen.getByRole("dialog", { name: /settings/i });
    const reloadedInput = await within(reloadedDialog).findByLabelText(/inbox folder path/i);
    await waitFor(() => {
      expect(reloadedInput).toHaveValue(inboxDir);
    });
  });

  it("shows a clear error alert if Sync is clicked before an Inbox Folder is configured", async () => {
    const user = userEvent.setup();
    mountApp();

    await user.click(await screen.findByRole("button", { name: /^library/i }));
    const drawer = screen.getByRole("complementary", { name: /library/i });
    await user.click(within(drawer).getByRole("button", { name: /^sync$/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/no inbox folder configured/i);
    });
  });
});
