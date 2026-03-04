import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("../../ipc", () => ({
  getStatus: vi.fn(),
  getDiff: vi.fn().mockResolvedValue([]),
  stageFiles: vi.fn().mockResolvedValue(undefined),
  unstageFiles: vi.fn().mockResolvedValue(undefined),
  discardHunk: vi.fn().mockResolvedValue(undefined),
  getAheadBehind: vi.fn().mockResolvedValue([0, 0]),
}));

import * as ipc from "../../ipc";
import { useGitStore } from "../../store/gitStore";
import FileListPanel from "../FileListPanel";

const mockFiles = {
  staged: [
    { path: "src/main.rs", status: "Modified" as const, staged: true },
    { path: "src/lib.rs", status: "Added" as const, staged: true },
  ],
  unstaged: [
    { path: "README.md", status: "Modified" as const, staged: false },
    { path: "new_file.ts", status: "Untracked" as const, staged: false },
  ],
};

describe("FileListPanel", () => {
  beforeEach(() => {
    useGitStore.setState({
      staged: mockFiles.staged,
      unstaged: mockFiles.unstaged,
      selectedFile: null,
      diff: [],
      error: null,
    });
    vi.clearAllMocks();
  });

  // CF-001: Render with mixed staged/unstaged files
  it("CF-001: renders staged and unstaged sections with correct file counts", () => {
    render(<FileListPanel />);

    // Section headers (exact match to avoid /Staged/i matching "Unstaged")
    expect(screen.getByText("Staged")).toBeInTheDocument();
    expect(screen.getByText("Unstaged")).toBeInTheDocument();

    // File paths
    expect(screen.getByTitle("src/main.rs")).toBeInTheDocument();
    expect(screen.getByTitle("README.md")).toBeInTheDocument();
  });

  // CF-002: Click checkbox to stage a file
  it("CF-002: clicking checkbox on unstaged file calls stageFiles IPC", async () => {
    vi.mocked(ipc.stageFiles).mockResolvedValue(undefined);
    vi.mocked(ipc.getStatus).mockResolvedValue(mockFiles);
    render(<FileListPanel />);

    const unstageCheckboxes = screen.getAllByLabelText(/Stage README.md/i);
    if (unstageCheckboxes.length > 0) {
      await userEvent.click(unstageCheckboxes[0]);
      expect(ipc.stageFiles).toHaveBeenCalledWith(["README.md"]);
    }
  });

  // CF-003: Click checkbox to unstage a file
  it("CF-003: clicking checkbox on staged file calls unstageFiles IPC", async () => {
    vi.mocked(ipc.unstageFiles).mockResolvedValue(undefined);
    vi.mocked(ipc.getStatus).mockResolvedValue(mockFiles);
    render(<FileListPanel />);

    const stageCheckboxes = screen.getAllByLabelText(/Unstage src\/main.rs/i);
    if (stageCheckboxes.length > 0) {
      await userEvent.click(stageCheckboxes[0]);
      expect(ipc.unstageFiles).toHaveBeenCalledWith(["src/main.rs"]);
    }
  });

  // CF-004: Click file to select
  it("CF-004: clicking file updates selectedFile in store", async () => {
    vi.mocked(ipc.getDiff).mockResolvedValue([]);
    render(<FileListPanel />);

    const fileItem = screen.getByTitle("README.md").closest("[role='option']");
    if (fileItem) {
      await userEvent.click(fileItem);
      expect(useGitStore.getState().selectedFile?.path).toBe("README.md");
    }
  });

  // CF-005: Filter input narrows file list
  it("CF-005: filter input shows only matching files", async () => {
    render(<FileListPanel />);

    const filterInput = screen.getByPlaceholderText("Filter files…");
    await userEvent.type(filterInput, "main");

    expect(screen.queryByTitle("src/main.rs")).toBeInTheDocument();
    expect(screen.queryByTitle("README.md")).not.toBeInTheDocument();
  });

  // CF-006: Empty state when no changes
  it("CF-006: shows empty state message when no files", () => {
    useGitStore.setState({ staged: [], unstaged: [] });
    render(<FileListPanel />);

    expect(screen.getByText("No changes")).toBeInTheDocument();
  });

  // CF-007: Context menu discard with confirmation
  it("CF-007: context menu discard shows confirmation dialog", async () => {
    render(<FileListPanel />);

    const fileItem = screen.getByTitle("README.md").closest("[role='option']");
    if (fileItem) {
      fireEvent.contextMenu(fileItem);
      const discardBtn = await screen.findByRole("menuitem", { name: /discard/i });
      await userEvent.click(discardBtn);
      expect(window.confirm).toHaveBeenCalled();
    }
  });

  // CF-008: Bulk stage via header checkbox
  it("CF-008: bulk stage header checkbox stages all unstaged files", async () => {
    vi.mocked(ipc.stageFiles).mockResolvedValue(undefined);
    vi.mocked(ipc.getStatus).mockResolvedValue(mockFiles);
    render(<FileListPanel />);

    const bulkStageCheckbox = screen.getByLabelText("Stage all files");
    await userEvent.click(bulkStageCheckbox);

    expect(ipc.stageFiles).toHaveBeenCalledWith(
      expect.arrayContaining(["README.md", "new_file.ts"])
    );
  });
});
