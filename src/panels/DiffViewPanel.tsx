import React, { useState } from "react";
import { useGitStore } from "../store/gitStore";
import { useUiStore } from "../store/uiStore";
import type { DiffHunk, DiffLine } from "../types";
import { buildHunkPatch } from "../utils";
import styles from "./DiffViewPanel.module.css";

// CD-008: Empty diff indicator
function EmptyFileIndicator() {
  return <div className={styles.placeholder}>Empty file</div>;
}

// CD-009: Binary file indicator
function BinaryFileIndicator() {
  return <div className={styles.placeholder}>Binary file — no diff available</div>;
}

// CD-007: Collapsible context region
function ContextLine({ line, oldNo, newNo }: { line: DiffLine; oldNo?: number; newNo?: number }) {
  return (
    <div className={styles.ctxLine}>
      <span className={styles.lineNo}>{oldNo ?? ""}</span>
      <span className={styles.lineNo}>{newNo ?? ""}</span>
      <span className={styles.lineContent}>&nbsp;{line.content}</span>
    </div>
  );
}

interface HunkViewProps {
  hunk: DiffHunk;
  filePath: string;
  staged: boolean;
}

function HunkView({ hunk, filePath, staged }: HunkViewProps) {
  const { stageHunk, discardHunk } = useGitStore();
  const { addToast } = useUiStore();
  const [selectedLines, setSelectedLines] = useState<Set<number>>(new Set());
  const { stageLines } = useGitStore();

  const handleStageHunk = async () => {
    const patch = buildHunkPatch(filePath, hunk.header, hunk.lines);
    try {
      await stageHunk(patch);
    } catch (e) {
      addToast(`Failed to stage hunk: ${e}`, "error");
    }
  };

  const handleDiscardHunk = async () => {
    // CD-006: Confirmation dialog before discard_hunk
    const confirmed = window.confirm("Discard this hunk? This cannot be undone.");
    if (!confirmed) return;
    const patch = buildHunkPatch(filePath, hunk.header, hunk.lines);
    try {
      await discardHunk(patch);
    } catch (e) {
      addToast(`Failed to discard hunk: ${e}`, "error");
    }
  };

  const handleStageSelectedLines = async () => {
    const selectedLinesList = hunk.lines.filter((_, i) => selectedLines.has(i));
    const patch = buildHunkPatch(filePath, hunk.header, selectedLinesList);
    try {
      await stageLines(patch);
      setSelectedLines(new Set());
    } catch (e) {
      addToast(`Failed to stage lines: ${e}`, "error");
    }
  };

  const toggleLineSelection = (index: number) => {
    setSelectedLines((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  return (
    <div className={styles.hunk}>
      <div className={styles.hunkHeader}>
        <span className={styles.hunkRange}>{hunk.header}</span>
        <div className={styles.hunkActions}>
          {selectedLines.size > 0 && (
            <button
              className={styles.actionBtn}
              onClick={handleStageSelectedLines}
              title="Stage selected lines"
            >
              Stage Lines
            </button>
          )}
          {!staged && (
            <button className={styles.actionBtn} onClick={handleStageHunk} title="Stage hunk">
              Stage Hunk
            </button>
          )}
          {!staged && (
            <button
              className={`${styles.actionBtn} ${styles.discardBtn}`}
              onClick={handleDiscardHunk}
              title="Discard hunk"
            >
              Discard
            </button>
          )}
        </div>
      </div>
      <div className={styles.lines}>
        {hunk.lines.map((line, i) => (
          <div
            key={i}
            className={`${styles.line} ${styles[`line-${line.lineType}`]} ${selectedLines.has(i) ? styles.lineSelected : ""}`}
            onClick={() => toggleLineSelection(i)}
            role="option"
            aria-selected={selectedLines.has(i)}
          >
            <span className={styles.lineNo}>{line.oldLineNo ?? ""}</span>
            <span className={styles.lineNo}>{line.newLineNo ?? ""}</span>
            <span className={styles.lineSign}>
              {line.lineType === "add" ? "+" : line.lineType === "del" ? "-" : " "}
            </span>
            <span className={styles.lineContent}>{line.content}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// CD-001 to CD-009
export default function DiffViewPanel() {
  const { selectedFile, diff } = useGitStore();
  const { diffMode, toggleDiffMode } = useUiStore();

  if (!selectedFile) {
    return (
      <div className={styles.panel}>
        <div className={styles.placeholder}>Select a file to view diff</div>
      </div>
    );
  }

  const fileDiff = diff[0];

  if (!fileDiff) {
    return (
      <div className={styles.panel}>
        <EmptyFileIndicator />
      </div>
    );
  }

  if (fileDiff.isBinary) {
    return (
      <div className={styles.panel}>
        <BinaryFileIndicator />
      </div>
    );
  }

  if (fileDiff.hunks.length === 0) {
    return (
      <div className={styles.panel}>
        <EmptyFileIndicator />
      </div>
    );
  }

  return (
    <div className={styles.panel}>
      <div className={styles.header}>
        <span className={styles.filePath}>
          {fileDiff.oldPath || fileDiff.newPath}
          {fileDiff.similarity !== undefined && (
            <span className={styles.similarity}> ({fileDiff.similarity}% similar)</span>
          )}
        </span>
        <span className={styles.stats}>
          <span className={styles.added}>+{fileDiff.linesAdded}</span>
          {" "}
          <span className={styles.removed}>-{fileDiff.linesRemoved}</span>
        </span>
        {/* CD-003: Toggle between unified and side-by-side */}
        <button
          className={styles.modeToggle}
          onClick={toggleDiffMode}
          title="Toggle diff mode (Ctrl+D)"
          aria-label={`Switch to ${diffMode === "unified" ? "side-by-side" : "unified"} diff`}
        >
          {diffMode === "unified" ? "Side-by-side" : "Unified"}
        </button>
      </div>
      <div className={`${styles.diffArea} ${styles[`mode-${diffMode}`]}`}>
        {fileDiff.hunks.map((hunk, i) => (
          <HunkView
            key={i}
            hunk={hunk}
            filePath={selectedFile.path}
            staged={selectedFile.staged}
          />
        ))}
      </div>
    </div>
  );
}
