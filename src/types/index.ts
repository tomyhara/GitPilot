// ─── Git Types ────────────────────────────────────────────────────────────────

export type FileStatus =
  | "Modified"
  | "Added"
  | "Deleted"
  | "Renamed"
  | "Copied"
  | "Untracked"
  | "Ignored"
  | "Unmerged";

export interface FileEntry {
  path: string;
  oldPath?: string;
  status: FileStatus;
  staged: boolean;
  similarity?: number;
}

export interface StatusResult {
  staged: FileEntry[];
  unstaged: FileEntry[];
}

export interface DiffLine {
  lineType: "add" | "del" | "ctx";
  content: string;
  oldLineNo?: number;
  newLineNo?: number;
}

export interface DiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  header: string;
  lines: DiffLine[];
}

export interface FileDiff {
  oldPath: string;
  newPath: string;
  isBinary: boolean;
  isNew: boolean;
  isDeleted: boolean;
  similarity?: number;
  hunks: DiffHunk[];
  linesAdded: number;
  linesRemoved: number;
}

export interface LogEntry {
  sha: string;
  shortSha: string;
  authorName: string;
  authorEmail: string;
  date: string;
  message: string;
  parents: string[];
  isMerge: boolean;
  refs: string[];
}

export interface BranchEntry {
  name: string;
  isCurrent: boolean;
  isRemote: boolean;
  upstream?: string;
  sha: string;
}

export interface StashEntry {
  index: number;
  message: string;
  branch: string;
  date: string;
  sha: string;
}

export type SubmoduleStatus = "Clean" | "Modified" | "Uninitialized";

export interface SubmoduleEntry {
  path: string;
  name: string;
  sha: string;
  status: SubmoduleStatus;
}

// ─── Settings ─────────────────────────────────────────────────────────────────

export type Theme = "light" | "dark" | "system";
export type DiffMode = "unified" | "sidebyside";
export type DateFormat = "relative" | "absolute";

export interface Settings {
  theme: Theme;
  diffMode: DiffMode;
  dateFormat: DateFormat;
  fontFamily: string;
  fontSize: number;
  tabSize: number;
  autoFetchInterval?: number;
  confirmDiscard: boolean;
  gitBinaryPath: string;
  contextLines: number;
  version: number;
}

// ─── UI Types ─────────────────────────────────────────────────────────────────

export type ToastLevel = "info" | "warning" | "error" | "success";

export interface Toast {
  id: string;
  message: string;
  level: ToastLevel;
}
