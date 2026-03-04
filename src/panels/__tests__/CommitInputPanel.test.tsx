import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("../../ipc", () => ({
  commit: vi.fn().mockResolvedValue(undefined),
  commitAmend: vi.fn().mockResolvedValue(undefined),
  getLog: vi.fn().mockResolvedValue([]),
  getStatus: vi.fn().mockResolvedValue({ staged: [], unstaged: [] }),
  getAheadBehind: vi.fn().mockResolvedValue([0, 0]),
}));

import * as ipc from "../../ipc";
import { useGitStore } from "../../store/gitStore";
import CommitInputPanel from "../CommitInputPanel";

describe("CommitInputPanel", () => {
  beforeEach(() => {
    useGitStore.setState({
      staged: [],
      log: [],
    });
    vi.clearAllMocks();
  });

  // CI-001: Commit button disabled when no staged files
  it("CI-001: commit button is disabled when no staged files", () => {
    useGitStore.setState({ staged: [] });
    render(<CommitInputPanel />);

    const commitBtn = screen.getByRole("button", { name: /commit/i });
    expect(commitBtn).toBeDisabled();
  });

  // CI-002: Commit button disabled when message is empty
  it("CI-002: commit button is disabled when message is empty", () => {
    useGitStore.setState({
      staged: [{ path: "file.rs", status: "Modified", staged: true }],
    });
    render(<CommitInputPanel />);

    const commitBtn = screen.getByRole("button", { name: /^commit$/i });
    expect(commitBtn).toBeDisabled();
  });

  it("commit button is enabled when staged files exist and message is non-empty", async () => {
    useGitStore.setState({
      staged: [{ path: "file.rs", status: "Modified", staged: true }],
    });
    render(<CommitInputPanel />);

    const textarea = screen.getByLabelText(/commit message/i);
    await userEvent.type(textarea, "My commit message");

    const commitBtn = screen.getByRole("button", { name: /^commit$/i });
    expect(commitBtn).not.toBeDisabled();
  });

  // CI-003: Character count warns at 72 chars
  it("CI-003: warning appears when first line exceeds 72 characters", async () => {
    useGitStore.setState({
      staged: [{ path: "file.rs", status: "Modified", staged: true }],
    });
    render(<CommitInputPanel />);

    const textarea = screen.getByLabelText(/commit message/i);
    await userEvent.type(textarea, "a".repeat(73));

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/too long/i)).toBeInTheDocument();
  });

  // CI-004: Amend checkbox loads previous message
  it("CI-004: amend checkbox loads HEAD commit message", async () => {
    useGitStore.setState({
      staged: [{ path: "file.rs", status: "Modified", staged: true }],
      log: [
        {
          sha: "abc123",
          shortSha: "abc123",
          authorName: "Alice",
          authorEmail: "a@b.com",
          date: "2026-03-04",
          message: "Previous commit message",
          parents: [],
          isMerge: false,
          refs: [],
        },
      ],
    });
    render(<CommitInputPanel />);

    const amendCheckbox = screen.getByLabelText(/amend/i);
    await userEvent.click(amendCheckbox);

    const textarea = screen.getByLabelText(/commit message/i);
    expect((textarea as HTMLTextAreaElement).value).toBe("Previous commit message");
  });

  // CI-005: Successful commit clears message
  it("CI-005: successful commit clears the message textarea", async () => {
    vi.mocked(ipc.commit).mockResolvedValue(undefined);
    vi.mocked(ipc.getStatus).mockResolvedValue({ staged: [], unstaged: [] });
    vi.mocked(ipc.getLog).mockResolvedValue([]);

    useGitStore.setState({
      staged: [{ path: "file.rs", status: "Modified", staged: true }],
    });
    render(<CommitInputPanel />);

    const textarea = screen.getByLabelText(/commit message/i);
    await userEvent.type(textarea, "My commit message");

    const commitBtn = screen.getByRole("button", { name: /^commit$/i });
    await userEvent.click(commitBtn);

    expect(ipc.commit).toHaveBeenCalledWith("My commit message");
    // After commit, textarea should be cleared
    expect((textarea as HTMLTextAreaElement).value).toBe("");
  });
});
