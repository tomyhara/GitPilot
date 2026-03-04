import React, { useState } from "react";
import { useGitStore } from "../store/gitStore";
import { useUiStore } from "../store/uiStore";
import styles from "./ConflictResolverPanel.module.css";

interface ConflictRegion {
  index: number;
  ours: string[];
  theirs: string[];
  resolved: string[];
  isResolved: boolean;
}

function parseConflicts(content: string): ConflictRegion[] {
  const regions: ConflictRegion[] = [];
  const lines = content.split("\n");
  let inOurs = false;
  let inTheirs = false;
  let currentOurs: string[] = [];
  let currentTheirs: string[] = [];

  for (const line of lines) {
    if (line.startsWith("<<<<<<<")) {
      inOurs = true;
      currentOurs = [];
      currentTheirs = [];
    } else if (line.startsWith("=======")) {
      inOurs = false;
      inTheirs = true;
    } else if (line.startsWith(">>>>>>>")) {
      inTheirs = false;
      regions.push({
        index: regions.length,
        ours: currentOurs,
        theirs: currentTheirs,
        resolved: [],
        isResolved: false,
      });
    } else if (inOurs) {
      currentOurs.push(line);
    } else if (inTheirs) {
      currentTheirs.push(line);
    }
  }
  return regions;
}

// CR-001 to CR-008
export default function ConflictResolverPanel() {
  const { selectedFile, stageFiles } = useGitStore();
  const { addToast } = useUiStore();
  const [conflicts, setConflicts] = useState<ConflictRegion[]>([]);
  const [currentConflict, setCurrentConflict] = useState(0);
  const [centerContent, setCenterContent] = useState("");

  const unresolvedCount = conflicts.filter((c) => !c.isResolved).length;

  // CR-002: Accept Current (ours)
  const handleAcceptOurs = (index: number) => {
    setConflicts((prev) =>
      prev.map((c) =>
        c.index === index
          ? { ...c, resolved: c.ours, isResolved: false }
          : c
      )
    );
  };

  // CR-003: Accept Incoming (theirs)
  const handleAcceptTheirs = (index: number) => {
    setConflicts((prev) =>
      prev.map((c) =>
        c.index === index
          ? { ...c, resolved: c.theirs, isResolved: false }
          : c
      )
    );
  };

  // CR-004: Accept Both
  const handleAcceptBoth = (index: number) => {
    setConflicts((prev) =>
      prev.map((c) =>
        c.index === index
          ? { ...c, resolved: [...c.ours, ...c.theirs], isResolved: false }
          : c
      )
    );
  };

  // CR-006: Navigate conflicts
  const handlePrevConflict = () => {
    setCurrentConflict((i) => Math.max(0, i - 1));
  };

  const handleNextConflict = () => {
    setCurrentConflict((i) => Math.min(conflicts.length - 1, i + 1));
  };

  // CR-007: Mark as Resolved — stages the file
  const handleMarkResolved = async () => {
    if (!selectedFile) return;
    try {
      await stageFiles([selectedFile.path]);
      addToast(`${selectedFile.path} marked as resolved`, "success");
    } catch (e) {
      addToast(`Failed to mark as resolved: ${e}`, "error");
    }
  };

  if (!selectedFile) {
    return (
      <div className={styles.panel}>
        <div className={styles.placeholder}>No conflicted file selected</div>
      </div>
    );
  }

  return (
    <div className={styles.panel}>
      <div className={styles.header}>
        <span className={styles.filePath}>{selectedFile.path}</span>
        {/* CR-008: Conflict count indicator */}
        <span className={styles.conflictCount} aria-live="polite">
          {unresolvedCount} conflict{unresolvedCount !== 1 ? "s" : ""} remaining
        </span>
        <div className={styles.navButtons}>
          {/* CR-006: Previous/Next navigation */}
          <button
            className={styles.navBtn}
            onClick={handlePrevConflict}
            disabled={currentConflict === 0}
            title="Previous conflict (F7)"
            aria-label="Previous conflict"
          >
            ↑ Prev
          </button>
          <button
            className={styles.navBtn}
            onClick={handleNextConflict}
            disabled={currentConflict >= conflicts.length - 1}
            title="Next conflict (F8)"
            aria-label="Next conflict"
          >
            ↓ Next
          </button>
        </div>
        {/* CR-007: Mark as Resolved button */}
        <button
          className={styles.resolveBtn}
          onClick={handleMarkResolved}
          aria-label="Mark file as resolved"
        >
          Mark as Resolved
        </button>
      </div>

      {conflicts.length === 0 ? (
        <div className={styles.placeholder}>
          No conflicts detected. Select a conflicted file to begin resolving.
        </div>
      ) : (
        /* CR-001: 3-way merge view — ours / center / theirs */
        <div className={styles.threeWay}>
          <div className={styles.pane}>
            <div className={styles.paneHeader}>Current (Ours)</div>
            <pre className={styles.paneContent}>
              {conflicts[currentConflict]?.ours.join("\n")}
            </pre>
          </div>
          <div className={`${styles.pane} ${styles.centerPane}`}>
            <div className={styles.paneHeader}>
              Merge Result
              <div className={styles.acceptButtons}>
                {/* CR-002 */}
                <button onClick={() => handleAcceptOurs(currentConflict)} title="Accept Current">
                  ← Ours
                </button>
                {/* CR-004 */}
                <button onClick={() => handleAcceptBoth(currentConflict)} title="Accept Both">
                  Both
                </button>
                {/* CR-003 */}
                <button onClick={() => handleAcceptTheirs(currentConflict)} title="Accept Incoming">
                  Theirs →
                </button>
              </div>
            </div>
            {/* CR-005: Manual edit in center pane */}
            <textarea
              className={styles.centerEditor}
              value={conflicts[currentConflict]?.resolved.join("\n") ?? ""}
              onChange={(e) => {
                const val = e.target.value;
                setConflicts((prev) =>
                  prev.map((c) =>
                    c.index === currentConflict
                      ? { ...c, resolved: val.split("\n") }
                      : c
                  )
                );
              }}
              aria-label="Merge result editor"
            />
          </div>
          <div className={styles.pane}>
            <div className={styles.paneHeader}>Incoming (Theirs)</div>
            <pre className={styles.paneContent}>
              {conflicts[currentConflict]?.theirs.join("\n")}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
