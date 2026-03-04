import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mockStashes = [
  {
    index: 0,
    message: "WIP on main: changes",
    branch: "main",
    date: "2026-03-04T10:00:00Z",
    sha: "stash0sha",
  },
  {
    index: 1,
    message: "WIP on feature: other",
    branch: "feature",
    date: "2026-03-03T09:00:00Z",
    sha: "stash1sha",
  },
];

vi.mock("../../ipc", () => ({
  stashList: vi.fn().mockResolvedValue(mockStashes),
  stashApply: vi.fn().mockResolvedValue(undefined),
  stashPop: vi.fn().mockResolvedValue(undefined),
  stashDrop: vi.fn().mockResolvedValue(undefined),
  getDiff: vi.fn().mockResolvedValue([]),
  getAheadBehind: vi.fn().mockResolvedValue([0, 0]),
}));

import * as ipc from "../../ipc";
import { useGitStore } from "../../store/gitStore";
import StashPanel from "../StashPanel";

describe("StashPanel", () => {
  beforeEach(() => {
    useGitStore.setState({ repoPath: "/repo" });
    vi.clearAllMocks();
    vi.mocked(ipc.stashList).mockResolvedValue(mockStashes);
  });

  // CS-001: Render stash list with message, date, branch
  it("CS-001: renders stash list with message, branch, and date", async () => {
    render(<StashPanel />);
    expect(await screen.findByText("WIP on main: changes")).toBeInTheDocument();
    expect(screen.getByText("main")).toBeInTheDocument();
    expect(screen.getByText("WIP on feature: other")).toBeInTheDocument();
  });

  // CS-002: Click Apply
  it("CS-002: clicking Apply calls stashApply IPC", async () => {
    vi.mocked(ipc.stashApply).mockResolvedValue(undefined);
    render(<StashPanel />);
    await screen.findByText("WIP on main: changes");

    const applyBtns = screen.getAllByRole("button", { name: /apply stash/i });
    await userEvent.click(applyBtns[0]);
    expect(ipc.stashApply).toHaveBeenCalledWith(0);
  });

  // CS-003: Click Pop
  it("CS-003: clicking Pop calls stashPop IPC", async () => {
    vi.mocked(ipc.stashPop).mockResolvedValue(undefined);
    render(<StashPanel />);
    await screen.findByText("WIP on main: changes");

    const popBtns = screen.getAllByRole("button", { name: /pop stash/i });
    await userEvent.click(popBtns[0]);
    expect(ipc.stashPop).toHaveBeenCalledWith(0);
  });

  // CS-004: Click Drop with confirmation
  it("CS-004: clicking Drop shows confirmation before dropping", async () => {
    vi.mocked(ipc.stashDrop).mockResolvedValue(undefined);
    render(<StashPanel />);
    await screen.findByText("WIP on main: changes");

    const dropBtns = screen.getAllByRole("button", { name: /drop stash/i });
    await userEvent.click(dropBtns[0]);
    expect(window.confirm).toHaveBeenCalled();
    expect(ipc.stashDrop).toHaveBeenCalledWith(0);
  });

  // CS-006: Empty state
  it("CS-006: shows empty state when no stashes", async () => {
    vi.mocked(ipc.stashList).mockResolvedValue([]);
    render(<StashPanel />);
    expect(await screen.findByText("No stashes")).toBeInTheDocument();
  });
});
