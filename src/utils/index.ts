// ─── branchColor ──────────────────────────────────────────────────────────────

// FU-001: Same branch name always produces same color
// FU-002: Different branch names produce visually distinct colors
const BRANCH_PALETTE = [
  "#e06c75", "#98c379", "#e5c07b", "#61afef",
  "#c678dd", "#56b6c2", "#d19a66", "#be5046",
  "#7ec8e3", "#b48ead", "#a3be8c", "#ebcb8b",
];

export function branchColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return BRANCH_PALETTE[hash % BRANCH_PALETTE.length];
}

// ─── formatDate ───────────────────────────────────────────────────────────────

// FU-003: Relative mode shows "2 hours ago" style strings
// FU-004: Absolute mode shows ISO-format dates
export function formatDate(
  isoDate: string,
  mode: "relative" | "absolute"
): string {
  const date = new Date(isoDate);
  if (isNaN(date.getTime())) return isoDate;

  if (mode === "absolute") {
    return date.toISOString().replace("T", " ").replace(/\.\d{3}Z$/, "");
  }

  // Relative mode
  const now = Date.now();
  const diff = now - date.getTime();
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30);
  const years = Math.floor(days / 365);

  if (seconds < 60) return "just now";
  if (minutes < 60) return `${minutes} minute${minutes !== 1 ? "s" : ""} ago`;
  if (hours < 24) return `${hours} hour${hours !== 1 ? "s" : ""} ago`;
  if (days < 7) return `${days} day${days !== 1 ? "s" : ""} ago`;
  if (weeks < 4) return `${weeks} week${weeks !== 1 ? "s" : ""} ago`;
  if (months < 12) return `${months} month${months !== 1 ? "s" : ""} ago`;
  return `${years} year${years !== 1 ? "s" : ""} ago`;
}

// ─── truncateSHA ──────────────────────────────────────────────────────────────

// FU-005: Returns first 7 characters of full SHA
export function truncateSHA(sha: string): string {
  return sha.slice(0, 7);
}

// ─── commitMsgLength ─────────────────────────────────────────────────────────

// FU-006: Warns when first line exceeds 72 chars
export function commitMsgLength(message: string): {
  firstLineLength: number;
  exceedsLimit: boolean;
} {
  const firstLine = message.split("\n")[0] ?? "";
  return {
    firstLineLength: firstLine.length,
    exceedsLimit: firstLine.length > 72,
  };
}

// ─── Status helpers ───────────────────────────────────────────────────────────

export type FileStatus =
  | "Modified"
  | "Added"
  | "Deleted"
  | "Renamed"
  | "Copied"
  | "Untracked"
  | "Ignored"
  | "Unmerged";

export const STATUS_SYMBOL: Record<FileStatus, string> = {
  Modified: "M",
  Added: "A",
  Deleted: "D",
  Renamed: "R",
  Copied: "C",
  Untracked: "?",
  Ignored: "!",
  Unmerged: "U",
};

export const STATUS_COLOR: Record<FileStatus, string> = {
  Modified: "var(--color-modified)",
  Added: "var(--color-added)",
  Deleted: "var(--color-deleted)",
  Renamed: "var(--color-renamed)",
  Copied: "var(--color-added)",
  Untracked: "var(--color-untracked)",
  Ignored: "var(--color-untracked)",
  Unmerged: "var(--color-conflicted)",
};

// ─── Patch helpers ────────────────────────────────────────────────────────────

/**
 * Build a minimal patch string for a single hunk suitable for `git apply`.
 */
export function buildHunkPatch(
  filePath: string,
  hunkHeader: string,
  lines: Array<{ lineType: string; content: string }>
): string {
  const lineContent = lines
    .map((l) => {
      if (l.lineType === "add") return `+${l.content}`;
      if (l.lineType === "del") return `-${l.content}`;
      return ` ${l.content}`;
    })
    .join("\n");

  return [
    `diff --git a/${filePath} b/${filePath}`,
    `--- a/${filePath}`,
    `+++ b/${filePath}`,
    hunkHeader,
    lineContent,
    "",
  ].join("\n");
}
