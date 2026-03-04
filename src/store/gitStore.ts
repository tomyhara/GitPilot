import { create } from "zustand";
import type { FileEntry, FileDiff, LogEntry, BranchEntry, StatusResult } from "../types";
import * as ipc from "../ipc";

interface GitState {
  repoPath: string | null;
  staged: FileEntry[];
  unstaged: FileEntry[];
  selectedFile: FileEntry | null;
  diff: FileDiff[];
  log: LogEntry[];
  branches: BranchEntry[];
  currentBranch: string | null;
  ahead: number;
  behind: number;
  isLoading: boolean;
  error: string | null;

  // Actions
  openRepo: (path: string) => Promise<void>;
  refreshStatus: () => Promise<void>;
  selectFile: (file: FileEntry | null) => Promise<void>;
  stageFiles: (paths: string[]) => Promise<void>;
  unstageFiles: (paths: string[]) => Promise<void>;
  stageHunk: (patch: string) => Promise<void>;
  stageLines: (patch: string) => Promise<void>;
  discardHunk: (patch: string) => Promise<void>;
  commit: (message: string) => Promise<void>;
  commitAmend: (message: string) => Promise<void>;
  loadLog: () => Promise<void>;
  loadBranches: () => Promise<void>;
  createBranch: (name: string) => Promise<void>;
  switchBranch: (name: string) => Promise<void>;
  deleteBranch: (name: string) => Promise<void>;
  clearError: () => void;
}

export const useGitStore = create<GitState>((set, get) => ({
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

  openRepo: async (path: string) => {
    set({ isLoading: true, error: null, selectedFile: null, diff: [] });
    try {
      const status = await ipc.getStatus(path);
      const [ahead, behind] = await ipc.getAheadBehind().catch(() => [0, 0] as [number, number]);
      set({
        repoPath: path,
        staged: status.staged,
        unstaged: status.unstaged,
        selectedFile: null,
        diff: [],
        ahead,
        behind,
        isLoading: false,
      });
    } catch (e) {
      set({ error: String(e), isLoading: false });
    }
  },

  refreshStatus: async () => {
    const { repoPath } = get();
    if (!repoPath) return;
    try {
      const status = await ipc.getStatus();
      const selectedFile = get().selectedFile;
      set({ staged: status.staged, unstaged: status.unstaged });
      // Refresh diff if file is still selected
      if (selectedFile) {
        await get().selectFile(selectedFile);
      }
    } catch (e) {
      set({ error: String(e) });
    }
  },

  selectFile: async (file: FileEntry | null) => {
    // FS-002: selectFile updates selectedFile and triggers diff fetch
    // FS-003: Clear selection when switching repos (called with null)
    set({ selectedFile: file });
    if (!file) {
      set({ diff: [] });
      return;
    }
    try {
      const diff = await ipc.getDiff({
        filePath: file.path,
        staged: file.staged,
      });
      set({ diff });
    } catch (e) {
      set({ error: String(e), diff: [] });
    }
  },

  stageFiles: async (paths: string[]) => {
    await ipc.stageFiles(paths);
    await get().refreshStatus();
  },

  unstageFiles: async (paths: string[]) => {
    await ipc.unstageFiles(paths);
    await get().refreshStatus();
  },

  stageHunk: async (patch: string) => {
    await ipc.stageHunk(patch);
    await get().refreshStatus();
  },

  stageLines: async (patch: string) => {
    await ipc.stageLines(patch);
    await get().refreshStatus();
  },

  discardHunk: async (patch: string) => {
    await ipc.discardHunk(patch);
    await get().refreshStatus();
  },

  commit: async (message: string) => {
    await ipc.commit(message);
    await get().refreshStatus();
    await get().loadLog();
  },

  commitAmend: async (message: string) => {
    await ipc.commitAmend(message);
    await get().refreshStatus();
    await get().loadLog();
  },

  loadLog: async () => {
    try {
      const log = await ipc.getLog(200);
      set({ log });
    } catch (e) {
      set({ error: String(e) });
    }
  },

  loadBranches: async () => {
    try {
      const branches = await ipc.getBranches();
      const current = branches.find((b) => b.isCurrent);
      set({ branches, currentBranch: current?.name ?? null });
    } catch (e) {
      set({ error: String(e) });
    }
  },

  createBranch: async (name: string) => {
    await ipc.createBranch(name);
    await get().loadBranches();
  },

  switchBranch: async (name: string) => {
    await ipc.switchBranch(name);
    await get().loadBranches();
    await get().refreshStatus();
    // FS-003: Clear selection when switching repos/branches
    set({ selectedFile: null, diff: [] });
  },

  deleteBranch: async (name: string) => {
    await ipc.deleteBranch(name);
    await get().loadBranches();
  },

  clearError: () => set({ error: null }),
}));
