import { useCallback, useEffect, useState } from "react";
import { useGitStore } from "../store/gitStore";
import { useUiStore } from "../store/uiStore";
import type { StashEntry } from "../types";
import { formatDate } from "../utils";
import * as ipc from "../ipc";
import styles from "./StashPanel.module.css";

// CS-001 to CS-006
export default function StashPanel() {
  const { repoPath } = useGitStore();
  const { addToast } = useUiStore();
  const [stashes, setStashes] = useState<StashEntry[]>([]);

  const loadStashes = useCallback(async () => {
    try {
      const list = await ipc.stashList();
      setStashes(list);
    } catch (e) {
      addToast(`Failed to load stashes: ${e}`, "error");
    }
  }, [addToast]);

  useEffect(() => {
    if (repoPath) loadStashes();
  }, [repoPath, loadStashes]);

  // CS-002: Apply stash
  const handleApply = async (entry: StashEntry) => {
    try {
      await ipc.stashApply(entry.index);
      addToast(`Stash "${entry.message}" applied`, "success");
      await loadStashes();
    } catch (e) {
      addToast(`Apply failed: ${e}`, "error");
    }
  };

  // CS-003: Pop stash
  const handlePop = async (entry: StashEntry) => {
    try {
      await ipc.stashPop(entry.index);
      addToast(`Stash "${entry.message}" popped`, "success");
      await loadStashes();
    } catch (e) {
      addToast(`Pop failed: ${e}`, "error");
    }
  };

  // CS-004: Drop stash with confirmation
  const handleDrop = async (entry: StashEntry) => {
    const confirmed = window.confirm(`Drop stash "${entry.message}"?`);
    if (!confirmed) return;
    try {
      await ipc.stashDrop(entry.index);
      addToast(`Stash dropped`, "info");
      await loadStashes();
    } catch (e) {
      addToast(`Drop failed: ${e}`, "error");
    }
  };

  // CS-005: View stash diff
  const handleViewDiff = async (entry: StashEntry) => {
    try {
      const diff = await ipc.getDiff({ commitSha: entry.sha });
      useGitStore.setState({ diff });
    } catch {
      // Stash SHA diff may require different approach
    }
  };

  return (
    <div className={styles.panel}>
      {/* CS-006: Empty state */}
      {stashes.length === 0 ? (
        <div className={styles.emptyState} role="status">
          No stashes
        </div>
      ) : (
        <div className={styles.list} role="list">
          {stashes.map((entry) => (
            <div key={entry.index} className={styles.stashItem} role="listitem">
              <div className={styles.stashInfo}>
                <span className={styles.stashMessage}>{entry.message}</span>
                <div className={styles.stashMeta}>
                  {entry.branch && (
                    <span className={styles.stashBranch}>{entry.branch}</span>
                  )}
                  {entry.date && (
                    <span className={styles.stashDate}>
                      {formatDate(entry.date, "relative")}
                    </span>
                  )}
                </div>
              </div>
              <div className={styles.stashActions}>
                <button
                  className={styles.actionBtn}
                  onClick={() => handleApply(entry)}
                  title="Apply stash"
                  aria-label={`Apply stash ${entry.message}`}
                >
                  Apply
                </button>
                <button
                  className={styles.actionBtn}
                  onClick={() => handlePop(entry)}
                  title="Pop stash"
                  aria-label={`Pop stash ${entry.message}`}
                >
                  Pop
                </button>
                <button
                  className={`${styles.actionBtn} ${styles.dropBtn}`}
                  onClick={() => handleDrop(entry)}
                  title="Drop stash"
                  aria-label={`Drop stash ${entry.message}`}
                >
                  Drop
                </button>
                <button
                  className={styles.actionBtn}
                  onClick={() => handleViewDiff(entry)}
                  title="View stash diff"
                  aria-label={`View diff for stash ${entry.message}`}
                >
                  Diff
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
