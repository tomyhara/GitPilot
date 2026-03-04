import React, { useEffect } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { useGitStore } from "../store/gitStore";
import { useUiStore } from "../store/uiStore";
import * as ipc from "../ipc";
import styles from "./Toolbar.module.css";

export default function Toolbar() {
  const { repoPath, currentBranch, branches, ahead, behind, openRepo, switchBranch, loadBranches } =
    useGitStore();
  const { theme, toggleTheme, toggleDiffMode, diffMode } = useUiStore();
  const { addToast } = useUiStore();

  useEffect(() => {
    if (repoPath) {
      loadBranches();
    }
  }, [repoPath, loadBranches]);

  const handleOpenRepo = async () => {
    const selected = await open({ directory: true, multiple: false });
    if (typeof selected === "string") {
      await openRepo(selected);
    }
  };

  const handleFetch = async () => {
    try {
      await ipc.fetchAll();
      addToast("Fetch completed", "success");
    } catch (e) {
      addToast(`Fetch failed: ${e}`, "error");
    }
  };

  const handlePull = async () => {
    try {
      await ipc.pull({});
      addToast("Pull completed", "success");
    } catch (e) {
      addToast(`Pull failed: ${e}`, "error");
    }
  };

  const handlePush = async () => {
    try {
      await ipc.push({});
      addToast("Push completed", "success");
    } catch (e) {
      addToast(`Push failed: ${e}`, "error");
    }
  };

  return (
    <div className={styles.toolbar} role="toolbar" aria-label="Main toolbar">
      <button
        className={styles.repoPath}
        onClick={handleOpenRepo}
        title="Open repository (Ctrl+O)"
        aria-label="Open repository"
      >
        {repoPath ?? "Open Repository…"}
      </button>

      <div className={styles.separator} />

      <select
        className={styles.branchSelector}
        value={currentBranch ?? ""}
        onChange={(e) => switchBranch(e.target.value)}
        aria-label="Current branch"
        title="Switch branch"
      >
        {branches.map((b) => (
          <option key={b.name} value={b.name}>
            {b.name}
          </option>
        ))}
        {!currentBranch && <option value="">No branch</option>}
      </select>

      {(ahead > 0 || behind > 0) && (
        <span className={styles.remoteBadge} aria-label={`${ahead} ahead, ${behind} behind`}>
          ↑{ahead} ↓{behind}
        </span>
      )}

      <div className={styles.separator} />

      <button
        className={styles.button}
        onClick={handleFetch}
        title="Fetch all (Ctrl+Shift+F)"
        aria-label="Fetch"
        disabled={!repoPath}
      >
        Fetch
      </button>

      <button
        className={styles.button}
        onClick={handlePull}
        title="Pull"
        aria-label="Pull"
        disabled={!repoPath}
      >
        Pull
      </button>

      <button
        className={styles.button}
        onClick={handlePush}
        title="Push (Ctrl+Shift+P)"
        aria-label="Push"
        disabled={!repoPath}
      >
        Push
      </button>

      <div className={styles.spacer} />

      <button
        className={styles.button}
        onClick={toggleDiffMode}
        title="Toggle diff mode (Ctrl+D)"
        aria-label={`Diff mode: ${diffMode}`}
      >
        {diffMode === "unified" ? "Unified" : "Side-by-side"}
      </button>

      <button
        className={styles.button}
        onClick={toggleTheme}
        title="Toggle theme (Ctrl+Shift+T)"
        aria-label={`Theme: ${theme}`}
      >
        {theme === "dark" ? "☀ Light" : "☾ Dark"}
      </button>
    </div>
  );
}
