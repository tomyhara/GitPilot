import { describe, it, expect, beforeEach, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";

// We test the store by mocking IPC calls
vi.mock("../../ipc", () => ({
  getStatus: vi.fn(),
  getDiff: vi.fn(),
  stageFiles: vi.fn(),
  unstageFiles: vi.fn(),
  stageHunk: vi.fn(),
  stageLines: vi.fn(),
  discardHunk: vi.fn(),
  commit: vi.fn(),
  commitAmend: vi.fn(),
  getLog: vi.fn(),
  getBranches: vi.fn(),
  createBranch: vi.fn(),
  switchBranch: vi.fn(),
  deleteBranch: vi.fn(),
  stashSave: vi.fn(),
  stashApply: vi.fn(),
  stashPop: vi.fn(),
  stashDrop: vi.fn(),
  stashList: vi.fn(),
  fetchAll: vi.fn(),
  push: vi.fn(),
  pull: vi.fn(),
  getAheadBehind: vi.fn().mockResolvedValue([0, 0] as [number, number]),
}));

import * as ipc from "../../ipc";
import { useGitStore } from "../gitStore";

const mockStatus = {
  staged: [
    { path: "src/main.rs", status: "Modified" as const, staged: true },
  ],
  unstaged: [
    { path: "src/lib.rs", status: "Modified" as const, staged: false },
  ],
};

describe("gitStore", () => {
  beforeEach(() => {
    // Reset store to initial state
    useGitStore.setState({
      repoPath: null,
      staged: [],
      unstaged: [],
      selectedFile: null,
      diff: [],
      log: [],
      branches: [],
      currentBranch: null,
      ahead: 0,
      behind: 0,
      isLoading: false,
      error: null,
    });
    vi.clearAllMocks();
  });

  // FS-001: Set file list updates staged/unstaged arrays
  it("FS-001: openRepo sets staged/unstaged arrays correctly", async () => {
    vi.mocked(ipc.getStatus).mockResolvedValue(mockStatus);

    await useGitStore.getState().openRepo("/path/to/repo");

    const state = useGitStore.getState();
    expect(state.staged).toHaveLength(1);
    expect(state.staged[0].path).toBe("src/main.rs");
    expect(state.unstaged).toHaveLength(1);
    expect(state.unstaged[0].path).toBe("src/lib.rs");
  });

  // FS-002: Select file updates selectedFile and triggers diff fetch
  it("FS-002: selectFile updates selectedFile and calls getDiff", async () => {
    const mockDiff = [{ oldPath: "src/main.rs", newPath: "src/main.rs", hunks: [], isBinary: false, isNew: false, isDeleted: false, linesAdded: 1, linesRemoved: 0 }];
    vi.mocked(ipc.getDiff).mockResolvedValue(mockDiff);

    const file = { path: "src/main.rs", status: "Modified" as const, staged: false };
    await useGitStore.getState().selectFile(file);

    const state = useGitStore.getState();
    expect(state.selectedFile).toEqual(file);
    expect(ipc.getDiff).toHaveBeenCalledWith({ filePath: "src/main.rs", staged: false });
    expect(state.diff).toEqual(mockDiff);
  });

  // FS-003: Clear selection when switching repos (openRepo resets selectedFile)
  it("FS-003: openRepo clears selectedFile", async () => {
    vi.mocked(ipc.getStatus).mockResolvedValue(mockStatus);

    // Set a selected file first
    useGitStore.setState({
      selectedFile: { path: "old.rs", status: "Modified", staged: false },
    });

    await useGitStore.getState().openRepo("/path/to/new/repo");

    expect(useGitStore.getState().selectedFile).toBeNull();
  });

  // FS-003: selectFile(null) clears selection
  it("FS-003: selectFile(null) clears selection and diff", async () => {
    useGitStore.setState({
      selectedFile: { path: "file.rs", status: "Modified", staged: false },
      diff: [{ oldPath: "", newPath: "", hunks: [], isBinary: false, isNew: false, isDeleted: false, linesAdded: 0, linesRemoved: 0 }],
    });

    await useGitStore.getState().selectFile(null);

    expect(useGitStore.getState().selectedFile).toBeNull();
    expect(useGitStore.getState().diff).toEqual([]);
  });

  it("stageFiles calls IPC and refreshes status", async () => {
    vi.mocked(ipc.stageFiles).mockResolvedValue(undefined);
    vi.mocked(ipc.getStatus).mockResolvedValue(mockStatus);
    useGitStore.setState({ repoPath: "/repo" });

    await useGitStore.getState().stageFiles(["file.rs"]);

    expect(ipc.stageFiles).toHaveBeenCalledWith(["file.rs"]);
    expect(ipc.getStatus).toHaveBeenCalled();
  });

  it("unstageFiles calls IPC and refreshes status", async () => {
    vi.mocked(ipc.unstageFiles).mockResolvedValue(undefined);
    vi.mocked(ipc.getStatus).mockResolvedValue(mockStatus);
    useGitStore.setState({ repoPath: "/repo" });

    await useGitStore.getState().unstageFiles(["file.rs"]);

    expect(ipc.unstageFiles).toHaveBeenCalledWith(["file.rs"]);
  });
});
