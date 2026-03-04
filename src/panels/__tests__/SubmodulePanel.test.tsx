import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mockSubmodules = [
  { path: "lib/module-a", name: "module-a", sha: "abc123def456", status: "Clean" as const },
  { path: "lib/module-b", name: "module-b", sha: "def456abc123", status: "Modified" as const },
  { path: "lib/module-c", name: "module-c", sha: "000000000000", status: "Uninitialized" as const },
];

vi.mock("../../ipc", () => ({
  getSubmodules: vi.fn().mockResolvedValue(mockSubmodules),
  stashList: vi.fn().mockResolvedValue([]),
  getAheadBehind: vi.fn().mockResolvedValue([0, 0]),
  getStatus: vi.fn().mockResolvedValue({ staged: [], unstaged: [] }),
}));

import * as ipc from "../../ipc";
import { useGitStore } from "../../store/gitStore";
import SubmodulePanel from "../SubmodulePanel";

describe("SubmodulePanel", () => {
  beforeEach(() => {
    useGitStore.setState({ repoPath: "/repo" });
    vi.clearAllMocks();
    vi.mocked(ipc.getSubmodules).mockResolvedValue(mockSubmodules);
  });

  // SM-001: Render submodule list with name, path, commit, status
  it("SM-001: renders submodule list with name, path and status", async () => {
    render(<SubmodulePanel />);
    expect(await screen.findByText("module-a")).toBeInTheDocument();
    expect(screen.getByText("lib/module-a")).toBeInTheDocument();
    expect(screen.getByText("module-b")).toBeInTheDocument();
  });

  // SM-002: Clean status shows green indicator
  it("SM-002: clean status indicator has green color", async () => {
    render(<SubmodulePanel />);
    await screen.findByText("module-a");
    const indicators = screen.getAllByTitle("Clean");
    expect(indicators[0]).toHaveStyle({ background: "var(--color-added)" });
  });

  // SM-003: Modified status shows amber indicator
  it("SM-003: modified status indicator has amber color", async () => {
    render(<SubmodulePanel />);
    await screen.findByText("module-b");
    const indicators = screen.getAllByTitle("Modified");
    expect(indicators[0]).toHaveStyle({ background: "var(--color-modified)" });
  });

  // SM-004: Uninitialized shows grey indicator and init action
  it("SM-004: uninitialized status shows grey indicator with init action", async () => {
    render(<SubmodulePanel />);
    await screen.findByText("module-c");
    const indicators = screen.getAllByTitle("Uninitialized");
    expect(indicators[0]).toHaveStyle({ background: "var(--color-untracked)" });
    expect(screen.getByRole("button", { name: /initialize module-c/i })).toBeInTheDocument();
  });

  // SM-005: Open submodule button exists
  it("SM-005: open submodule button exists for each submodule", async () => {
    render(<SubmodulePanel />);
    await screen.findByText("module-a");
    const openBtns = screen.getAllByRole("button", { name: /open submodule/i });
    expect(openBtns.length).toBeGreaterThanOrEqual(1);
  });

  // SM-006: Empty state when no submodules
  it("SM-006: shows empty state when no submodules", async () => {
    vi.mocked(ipc.getSubmodules).mockResolvedValue([]);
    render(<SubmodulePanel />);
    expect(await screen.findByText("No submodules")).toBeInTheDocument();
  });
});
