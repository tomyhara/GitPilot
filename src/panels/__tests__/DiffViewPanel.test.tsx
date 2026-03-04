import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("../../ipc", () => ({
  getDiff: vi.fn().mockResolvedValue([]),
  stageHunk: vi.fn().mockResolvedValue(undefined),
  stageLines: vi.fn().mockResolvedValue(undefined),
  discardHunk: vi.fn().mockResolvedValue(undefined),
  getStatus: vi.fn().mockResolvedValue({ staged: [], unstaged: [] }),
  getAheadBehind: vi.fn().mockResolvedValue([0, 0]),
}));

import * as ipc from "../../ipc";
import { useGitStore } from "../../store/gitStore";
import { useUiStore } from "../../store/uiStore";
import DiffViewPanel from "../DiffViewPanel";

const mockUnifiedDiff = [
  {
    oldPath: "src/main.rs",
    newPath: "src/main.rs",
    isBinary: false,
    isNew: false,
    isDeleted: false,
    linesAdded: 2,
    linesRemoved: 1,
    hunks: [
      {
        oldStart: 1,
        oldLines: 3,
        newStart: 1,
        newLines: 4,
        header: "@@ -1,3 +1,4 @@ fn main",
        lines: [
          { lineType: "ctx" as const, content: "fn main() {", oldLineNo: 1, newLineNo: 1 },
          { lineType: "del" as const, content: '    println!("old");', oldLineNo: 2 },
          { lineType: "add" as const, content: '    println!("hello");', newLineNo: 2 },
          { lineType: "add" as const, content: '    println!("world");', newLineNo: 3 },
          { lineType: "ctx" as const, content: "}", oldLineNo: 3, newLineNo: 4 },
        ],
      },
    ],
  },
];

const mockBinaryDiff = [
  {
    oldPath: "image.png",
    newPath: "image.png",
    isBinary: true,
    isNew: false,
    isDeleted: false,
    linesAdded: 0,
    linesRemoved: 0,
    hunks: [],
  },
];

describe("DiffViewPanel", () => {
  beforeEach(() => {
    useGitStore.setState({
      selectedFile: null,
      diff: [],
    });
    useUiStore.setState({ diffMode: "unified" });
    vi.clearAllMocks();
  });

  it("shows placeholder when no file selected", () => {
    render(<DiffViewPanel />);
    expect(screen.getByText(/select a file/i)).toBeInTheDocument();
  });

  // CD-001: Render unified diff
  it("CD-001: renders unified diff with correct additions and deletions", () => {
    useGitStore.setState({
      selectedFile: { path: "src/main.rs", status: "Modified", staged: false },
      diff: mockUnifiedDiff,
    });
    render(<DiffViewPanel />);

    // Line content — use function matcher to handle leading whitespace normalization
    expect(screen.getByText((t) => t === 'println!("hello");')).toBeInTheDocument();
    expect(screen.getByText((t) => t === 'println!("old");')).toBeInTheDocument();
  });

  // CD-002: Render side-by-side diff
  it("CD-002: renders in side-by-side mode when diffMode is sidebyside", () => {
    useGitStore.setState({
      selectedFile: { path: "src/main.rs", status: "Modified", staged: false },
      diff: mockUnifiedDiff,
    });
    useUiStore.setState({ diffMode: "sidebyside" });
    render(<DiffViewPanel />);
    // Mode should be applied
    expect(screen.getByRole("button", { name: /unified/i })).toBeInTheDocument();
  });

  // CD-003: Toggle between unified and side-by-side
  it("CD-003: toggle button switches diff mode", async () => {
    useGitStore.setState({
      selectedFile: { path: "src/main.rs", status: "Modified", staged: false },
      diff: mockUnifiedDiff,
    });
    render(<DiffViewPanel />);

    const toggleBtn = screen.getByRole("button", { name: /side-by-side|unified/i });
    await userEvent.click(toggleBtn);
    expect(useUiStore.getState().diffMode).not.toBe("unified");
  });

  // CD-004: Click Stage Hunk button
  it("CD-004: clicking Stage Hunk calls stageHunk IPC", async () => {
    vi.mocked(ipc.stageHunk).mockResolvedValue(undefined);
    vi.mocked(ipc.getStatus).mockResolvedValue({ staged: [], unstaged: [] });

    useGitStore.setState({
      selectedFile: { path: "src/main.rs", status: "Modified", staged: false },
      diff: mockUnifiedDiff,
    });
    render(<DiffViewPanel />);

    const stageBtn = screen.getByTitle("Stage hunk");
    await userEvent.click(stageBtn);
    expect(ipc.stageHunk).toHaveBeenCalled();
  });

  // CD-006: Click Discard Hunk with confirmation
  it("CD-006: clicking Discard Hunk shows confirmation dialog", async () => {
    vi.mocked(ipc.discardHunk).mockResolvedValue(undefined);
    vi.mocked(ipc.getStatus).mockResolvedValue({ staged: [], unstaged: [] });

    useGitStore.setState({
      selectedFile: { path: "src/main.rs", status: "Modified", staged: false },
      diff: mockUnifiedDiff,
    });
    render(<DiffViewPanel />);

    const discardBtn = screen.getByTitle("Discard hunk");
    await userEvent.click(discardBtn);
    expect(window.confirm).toHaveBeenCalled();
  });

  // CD-008: Empty diff indicator
  it("CD-008: shows empty file indicator for empty diff", () => {
    useGitStore.setState({
      selectedFile: { path: "empty.txt", status: "Added", staged: false },
      diff: [],
    });
    render(<DiffViewPanel />);
    expect(screen.getByText(/empty file/i)).toBeInTheDocument();
  });

  // CD-009: Binary file indicator
  it("CD-009: shows binary file message for binary diffs", () => {
    useGitStore.setState({
      selectedFile: { path: "image.png", status: "Modified", staged: false },
      diff: mockBinaryDiff,
    });
    render(<DiffViewPanel />);
    expect(screen.getByText(/binary file/i)).toBeInTheDocument();
  });
});
