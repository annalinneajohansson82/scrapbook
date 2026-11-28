import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { renderApp } from "../helpers/renderApp";
import type { TestAppHandle } from "../helpers/testApp";

describe("Board Shell UI Seam", () => {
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

  function getBoardSelect(): HTMLSelectElement {
    return screen.getByLabelText(/active board/i) as HTMLSelectElement;
  }

  it("opens on a default light warm-paper Board with floating top bar controls", async () => {
    mountApp();

    await waitFor(() => {
      expect(getBoardSelect().options.length).toBe(1);
    });

    const paper = screen.getByTestId("board-paper");
    expect(paper).toHaveAttribute("data-bg-color", "#f6f1e7");
    expect(paper).toHaveAttribute("data-bg-pattern", "dot");
    expect(paper).toHaveStyle({ backgroundColor: "#f6f1e7" });

    // Deleting the only board is prevented so the user cannot enter an orphaned state
    const deleteBtn = screen.getByRole("button", { name: /delete/i });
    expect(deleteBtn).toBeDisabled();
  });

  it("allows creating, switching, renaming, and deleting Boards with persistence across reloads", async () => {
    const user = userEvent.setup();
    const { reload } = mountApp();

    await waitFor(() => expect(getBoardSelect().options.length).toBe(1));
    const initialBoardName = getBoardSelect().options[0].textContent ?? "";

    // Create a second Board
    await user.click(screen.getByRole("button", { name: /\+?\s*new/i }));
    const newInput = screen.getByLabelText(/new board name/i);
    await user.type(newInput, "Kyoto Trip{enter}");

    await waitFor(() => {
      const select = getBoardSelect();
      expect(select.options.length).toBe(2);
      expect(select.options[select.selectedIndex].textContent).toBe("Kyoto Trip");
    });

    // Rename the active Board
    await user.click(screen.getByRole("button", { name: /rename/i }));
    const renameInput = screen.getByLabelText(/rename board/i);
    await user.clear(renameInput);
    await user.type(renameInput, "Kyoto Autumn{enter}");

    await waitFor(() => {
      const select = getBoardSelect();
      expect(select.options[select.selectedIndex].textContent).toBe("Kyoto Autumn");
    });

    // Switch back to the initial Board
    await user.selectOptions(getBoardSelect(), getBoardSelect().options[0].value);
    await waitFor(() => {
      const select = getBoardSelect();
      expect(select.options[select.selectedIndex].textContent).toBe(initialBoardName);
    });

    // Switch back to Kyoto Autumn and simulate a full browser reload
    await user.selectOptions(getBoardSelect(), getBoardSelect().options[1].value);
    await waitFor(() => {
      const select = getBoardSelect();
      expect(select.options[select.selectedIndex].textContent).toBe("Kyoto Autumn");
    });

    reload();

    await waitFor(() => {
      const select = getBoardSelect();
      expect(select.options.length).toBe(2);
      expect(select.options[select.selectedIndex].textContent).toBe("Kyoto Autumn");
    });

    // Delete the active Board -> seamlessly switches to the remaining Board (no orphaned state)
    const deleteBtn = screen.getByRole("button", { name: /delete/i });
    expect(deleteBtn).toBeEnabled();
    await user.click(deleteBtn);

    await waitFor(() => {
      const select = getBoardSelect();
      expect(select.options.length).toBe(1);
      expect(select.options[0].textContent).toBe(initialBoardName);
    });

    // Last remaining board cannot be deleted into an orphaned state
    expect(screen.getByRole("button", { name: /delete/i })).toBeDisabled();
  });
});
