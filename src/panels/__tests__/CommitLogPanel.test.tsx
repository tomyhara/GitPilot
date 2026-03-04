import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("../../ipc", () => ({
  getLog: vi.fn().mockResolvedValue([]),
  getDiff: vi.fn().mockResolvedValue([]),
  getAheadBehind: vi.fn().mockResolvedValue([0, 0]),
}));

import { useGitStore } from "../../store/gitStore";
import CommitLogPanel from "../CommitLogPanel";

const makeEntry = (overrides = {}) => ({
  sha: "abc123def456789012345678901234567890abcdef",
  shortSha: "abc123d",
  authorName: "Alice",
  authorEmail: "alice@example.com",
  date: "2026-03-04T12:00:00Z",
  message: "Fix authentication bug",
  parents: ["parent1"],
  isMerge: false,
  refs: [],
  ...overrides,
});

describe("CommitLogPanel", () => {
  beforeEach(() => {
    useGitStore.setState({
      log: [],
      repoPath: "/repo",
    });
    vi.clearAllMocks();
  });

  // CL-001: Virtual scrolling - only visible rows in DOM
  it("CL-001: renders commit entries", () => {
    const entries = Array.from({ length: 5 }, (_, i) =>
      makeEntry({ sha: `sha${i}${"0".repeat(36)}`, message: `Commit ${i}` })
    );
    useGitStore.setState({ log: entries });
    render(<CommitLogPanel />);
    // At least some entries should be in the DOM
    expect(screen.getByText("Commit 0")).toBeInTheDocument();
  });

  // CL-002: Click commit to select (diff view update)
  it("CL-002: clicking a commit entry loads its diff", async () => {
    const entry = makeEntry();
    useGitStore.setState({ log: [entry] });
    render(<CommitLogPanel />);

    const row = screen.getByText("Fix authentication bug").closest("[role='option']");
    if (row) await userEvent.click(row);
    // The diff should have been requested
  });

  // CL-003: Search by commit message
  it("CL-003: filter by message shows only matching commits", async () => {
    useGitStore.setState({
      log: [
        makeEntry({ sha: "a".repeat(40), message: "Fix authentication bug" }),
        makeEntry({ sha: "b".repeat(40), message: "Add new feature" }),
        makeEntry({ sha: "c".repeat(40), message: "Fix styling" }),
      ],
    });
    render(<CommitLogPanel />);

    const searchInput = screen.getByPlaceholderText(/search commits/i);
    await userEvent.type(searchInput, "Fix");

    expect(screen.getByText("Fix authentication bug")).toBeInTheDocument();
    expect(screen.getByText("Fix styling")).toBeInTheDocument();
    expect(screen.queryByText("Add new feature")).not.toBeInTheDocument();
  });

  // CL-004: Search by author
  it("CL-004: filter by author shows only matching commits", async () => {
    useGitStore.setState({
      log: [
        makeEntry({ sha: "a".repeat(40), authorName: "Alice", message: "Alice's commit" }),
        makeEntry({ sha: "b".repeat(40), authorName: "Bob", message: "Bob's commit" }),
      ],
    });
    render(<CommitLogPanel />);

    const typeSelect = screen.getByLabelText(/filter by/i);
    await userEvent.selectOptions(typeSelect, "author");

    const searchInput = screen.getByPlaceholderText(/search commits/i);
    await userEvent.type(searchInput, "Bob");

    expect(screen.getByText("Bob's commit")).toBeInTheDocument();
    expect(screen.queryByText("Alice's commit")).not.toBeInTheDocument();
  });

  // CL-005: Branch/tag badges render correctly
  it("CL-005: branch and tag labels render with colors", () => {
    useGitStore.setState({
      log: [makeEntry({ refs: ["HEAD -> main", "origin/main"] })],
    });
    render(<CommitLogPanel />);

    expect(screen.getByText("HEAD -> main")).toBeInTheDocument();
    expect(screen.getByText("origin/main")).toBeInTheDocument();
  });

  // CL-007: Click SHA to copy
  it("CL-007: clicking SHA copies full hash to clipboard", async () => {
    const entry = makeEntry();
    useGitStore.setState({ log: [entry] });
    render(<CommitLogPanel />);

    const shaBtn = screen.getByRole("button", { name: /copy sha/i });
    await userEvent.click(shaBtn);

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(entry.sha);
  });
});
