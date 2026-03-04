import { invoke } from "@tauri-apps/api/core";
import type {
  StatusResult,
  FileDiff,
  LogEntry,
  BranchEntry,
  StashEntry,
  SubmoduleEntry,
  Settings,
} from "../types";

// ─── Status ───────────────────────────────────────────────────────────────────

export async function getStatus(repoPath?: string): Promise<StatusResult> {
  return invoke("get_status", { repoPath });
}

// ─── Diff ─────────────────────────────────────────────────────────────────────

export async function getDiff(opts: {
  filePath?: string;
  staged?: boolean;
  commitSha?: string;
}): Promise<FileDiff[]> {
  return invoke("get_diff", {
    filePath: opts.filePath ?? null,
    staged: opts.staged ?? false,
    commitSha: opts.commitSha ?? null,
  });
}

// ─── Staging ──────────────────────────────────────────────────────────────────

export async function stageFiles(paths: string[]): Promise<void> {
  return invoke("stage_files", { paths });
}

export async function unstageFiles(paths: string[]): Promise<void> {
  return invoke("unstage_files", { paths });
}

export async function stageHunk(patch: string): Promise<void> {
  return invoke("stage_hunk", { patch });
}

export async function stageLines(patch: string): Promise<void> {
  return invoke("stage_lines", { patch });
}

export async function discardHunk(patch: string): Promise<void> {
  return invoke("discard_hunk", { patch });
}

// ─── Commit ───────────────────────────────────────────────────────────────────

export async function commit(message: string): Promise<void> {
  return invoke("commit", { message });
}

export async function commitAmend(message: string): Promise<void> {
  return invoke("commit_amend", { message });
}

// ─── Log ──────────────────────────────────────────────────────────────────────

export async function getLog(maxCount = 200): Promise<LogEntry[]> {
  return invoke("get_log", { maxCount });
}

// ─── Branches ─────────────────────────────────────────────────────────────────

export async function getBranches(): Promise<BranchEntry[]> {
  return invoke("get_branches");
}

export async function createBranch(name: string): Promise<void> {
  return invoke("create_branch", { name });
}

export async function switchBranch(name: string): Promise<void> {
  return invoke("switch_branch", { name });
}

export async function deleteBranch(name: string): Promise<void> {
  return invoke("delete_branch", { name });
}

// ─── Stash ────────────────────────────────────────────────────────────────────

export async function stashSave(
  message: string,
  includeUntracked = false
): Promise<void> {
  return invoke("stash_save", { message, includeUntracked });
}

export async function stashApply(index: number): Promise<void> {
  return invoke("stash_apply", { index });
}

export async function stashPop(index: number): Promise<void> {
  return invoke("stash_pop", { index });
}

export async function stashDrop(index: number): Promise<void> {
  return invoke("stash_drop", { index });
}

export async function stashList(): Promise<StashEntry[]> {
  return invoke("stash_list");
}

// ─── Remote ───────────────────────────────────────────────────────────────────

export async function fetchAll(): Promise<void> {
  return invoke("fetch_all");
}

export async function push(opts: {
  remote?: string;
  branch?: string;
  forceWithLease?: boolean;
}): Promise<void> {
  return invoke("push", {
    remote: opts.remote ?? "origin",
    branch: opts.branch ?? "HEAD",
    forceWithLease: opts.forceWithLease ?? false,
  });
}

export async function pull(opts: {
  rebase?: boolean;
  ffOnly?: boolean;
}): Promise<void> {
  return invoke("pull", {
    rebase: opts.rebase ?? false,
    ffOnly: opts.ffOnly ?? false,
  });
}

// ─── Submodules ───────────────────────────────────────────────────────────────

export async function getSubmodules(): Promise<SubmoduleEntry[]> {
  return invoke("get_submodules");
}

// ─── Settings ─────────────────────────────────────────────────────────────────

export async function getSettings(): Promise<Settings> {
  return invoke("get_settings");
}

export async function saveSettings(settings: Settings): Promise<void> {
  return invoke("save_settings", { settings });
}

// ─── Ahead/Behind ─────────────────────────────────────────────────────────────

export async function getAheadBehind(): Promise<[number, number]> {
  return invoke("get_ahead_behind");
}
