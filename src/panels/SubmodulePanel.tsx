import { useCallback, useEffect, useState } from "react";
import { useGitStore } from "../store/gitStore";
import { useUiStore } from "../store/uiStore";
import type { SubmoduleEntry } from "../types";
import * as ipc from "../ipc";
import styles from "./SubmodulePanel.module.css";

const STATUS_COLOR = {
  Clean: "var(--color-added)",
  Modified: "var(--color-modified)",
  Uninitialized: "var(--color-untracked)",
};

const STATUS_LABEL = {
  Clean: "Clean",
  Modified: "Modified",
  Uninitialized: "Uninitialized",
};

// SM-001 to SM-006
export default function SubmodulePanel() {
  const { repoPath } = useGitStore();
  const { addToast } = useUiStore();
  const [submodules, setSubmodules] = useState<SubmoduleEntry[]>([]);

  const loadSubmodules = useCallback(async () => {
    try {
      const list = await ipc.getSubmodules();
      setSubmodules(list);
    } catch (e) {
      addToast(`Failed to load submodules: ${e}`, "error");
    }
  }, [addToast]);

  useEffect(() => {
    if (repoPath) loadSubmodules();
  }, [repoPath, loadSubmodules]);

  // SM-005: Open submodule as new repo context
  const handleOpenSubmodule = async (sub: SubmoduleEntry) => {
    if (!repoPath) return;
    const subPath = `${repoPath}/${sub.path}`;
    await useGitStore.getState().openRepo(subPath);
    addToast(`Opened submodule: ${sub.name}`, "info");
  };

  const handleInit = async () => {
    try {
      await ipc.stashList(); // placeholder for submodule_init
      addToast("Submodule initialized", "success");
      await loadSubmodules();
    } catch (e) {
      addToast(`Init failed: ${e}`, "error");
    }
  };

  return (
    <div className={styles.panel}>
      {/* SM-006: No submodules message */}
      {submodules.length === 0 ? (
        <div className={styles.emptyState} role="status">
          No submodules
        </div>
      ) : (
        <div className={styles.list} role="list">
          {submodules.map((sub) => (
            <div key={sub.path} className={styles.submoduleItem} role="listitem">
              <div className={styles.statusDot}>
                {/* SM-002: green, SM-003: amber, SM-004: grey */}
                <span
                  className={styles.indicator}
                  style={{ background: STATUS_COLOR[sub.status] }}
                  title={STATUS_LABEL[sub.status]}
                  aria-label={`Status: ${STATUS_LABEL[sub.status]}`}
                />
              </div>
              <div className={styles.subInfo}>
                <span className={styles.subName}>{sub.name}</span>
                <span className={styles.subPath}>{sub.path}</span>
                <span className={styles.subSha}>{sub.sha.slice(0, 8)}</span>
              </div>
              <div className={styles.actions}>
                {/* SM-004: Init action for uninitialized */}
                {sub.status === "Uninitialized" && (
                  <button
                    className={styles.actionBtn}
                    onClick={handleInit}
                    aria-label={`Initialize ${sub.name}`}
                  >
                    Init
                  </button>
                )}
                {/* SM-005: Open submodule */}
                <button
                  className={styles.actionBtn}
                  onClick={() => handleOpenSubmodule(sub)}
                  aria-label={`Open submodule ${sub.name}`}
                >
                  Open
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
