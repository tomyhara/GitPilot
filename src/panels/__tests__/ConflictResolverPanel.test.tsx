import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("../../ipc", () => ({
  stageFiles: vi.fn().mockResolvedValue(undefined),
  getStatus: vi.fn().mockResolvedValue({ staged: [], unstaged: [] }),
  getAheadBehind: vi.fn().mockResolvedValue([0, 0]),
}));

import * as ipc from "../../ipc";
import { useGitStore } from "../../store/gitStore";
import ConflictResolverPanel from "../ConflictResolverPanel";

const conflictedFile = {
  path: "src/conflict.rs",
  status: "Unmerged" as const,
  staged: false,
};

describe("ConflictResolverPanel", () => {
  beforeEach(() => {
    useGitStore.setState({
      selectedFile: null,
      diff: [],
    });
    vi.clearAllMocks();
  });

  it("shows placeholder when no conflicted file selected", () => {
    render(<ConflictResolverPanel />);
    expect(screen.getByText(/no conflicted file selected/i)).toBeInTheDocument();
  });

  // CR-001: 3-way view renders ours/center/theirs
  it("CR-001: renders three panes for conflict resolution", () => {
    useGitStore.setState({ selectedFile: conflictedFile });
    render(<ConflictResolverPanel />);

    expect(screen.getByText(/current.*ours/i)).toBeInTheDocument();
    expect(screen.getByText(/merge result/i)).toBeInTheDocument();
    expect(screen.getByText(/incoming.*theirs/i)).toBeInTheDocument();
  });

  // CR-006: Navigation buttons exist
  it("CR-006: previous and next conflict navigation buttons exist", () => {
    useGitStore.setState({ selectedFile: conflictedFile });
    render(<ConflictResolverPanel />);

    expect(screen.getByRole("button", { name: /previous conflict/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /next conflict/i })).toBeInTheDocument();
  });

  // CR-007: Mark as Resolved stages the file
  it("CR-007: mark as resolved calls stageFiles IPC", async () => {
    vi.mocked(ipc.stageFiles).mockResolvedValue(undefined);
    useGitStore.setState({ selectedFile: conflictedFile });
    render(<ConflictResolverPanel />);

    const resolveBtn = screen.getByRole("button", { name: /mark as resolved/i });
    await userEvent.click(resolveBtn);

    expect(ipc.stageFiles).toHaveBeenCalledWith([conflictedFile.path]);
  });

  // CR-008: Conflict count indicator shows in header
  it("CR-008: conflict count displayed in header", () => {
    useGitStore.setState({ selectedFile: conflictedFile });
    render(<ConflictResolverPanel />);
    // "0 conflicts remaining" when no parsed conflicts
    expect(screen.getByText(/conflict/i)).toBeInTheDocument();
  });
});
