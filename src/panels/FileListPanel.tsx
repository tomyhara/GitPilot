import React, { useState } from "react";
import { useGitStore } from "../store/gitStore";
import { useUiStore } from "../store/uiStore";
import type { FileEntry } from "../types";
import { STATUS_SYMBOL, STATUS_COLOR } from "../utils";
import styles from "./FileListPanel.module.css";

// CF-006: Empty state when no changes
function EmptyState() {
  return (
    <div className={styles.emptyState} role="status">
      No changes
    </div>
  );
}

interface FileItemProps {
  file: FileEntry;
  isSelected: boolean;
  onSelect: () => void;
  onStageToggle: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
}

function FileItem({ file, isSelected, onSelect, onStageToggle, onContextMenu }: FileItemProps) {
  return (
    <div
      className={`${styles.fileItem} ${isSelected ? styles.selected : ""}`}
      onClick={onSelect}
      onContextMenu={onContextMenu}
      onDoubleClick={() => {/* open in editor */}}
      role="option"
      aria-selected={isSelected}
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onSelect(); }}
    >
      <input
        type="checkbox"
        checked={file.staged}
        onChange={(e) => { e.stopPropagation(); onStageToggle(); }}
        onClick={(e) => e.stopPropagation()}
        aria-label={`${file.staged ? "Unstage" : "Stage"} ${file.path}`}
      />
      <span
        className={styles.statusBadge}
        style={{ color: STATUS_COLOR[file.status] }}
        title={file.status}
        aria-hidden="true"
      >
        {STATUS_SYMBOL[file.status]}
      </span>
      <span className={styles.filePath} title={file.path}>
        {file.path}
        {file.oldPath && <span className={styles.oldPath}> ← {file.oldPath}</span>}
      </span>
      {file.similarity !== undefined && (
        <span className={styles.similarity}>{file.similarity}%</span>
      )}
    </div>
  );
}

// CF-001 to CF-008 component implementation
export default function FileListPanel() {
  const { staged, unstaged, selectedFile, selectFile, stageFiles, unstageFiles } = useGitStore();
  const { addToast } = useUiStore();
  const [filter, setFilter] = useState("");
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; file: FileEntry } | null>(null);
  const [stagedOpen, setStagedOpen] = useState(true);
  const [unstagedOpen, setUnstagedOpen] = useState(true);

  // CF-005: Filter input narrows file list
  const filteredStaged = staged.filter((f) => f.path.toLowerCase().includes(filter.toLowerCase()));
  const filteredUnstaged = unstaged.filter((f) => f.path.toLowerCase().includes(filter.toLowerCase()));

  const handleStageToggle = async (file: FileEntry) => {
    if (file.staged) {
      await unstageFiles([file.path]);
    } else {
      await stageFiles([file.path]);
    }
  };

  // CF-008: Bulk stage via header checkbox
  const handleBulkStage = async () => {
    const paths = filteredUnstaged.map((f) => f.path);
    if (paths.length > 0) await stageFiles(paths);
  };

  const handleBulkUnstage = async () => {
    const paths = filteredStaged.map((f) => f.path);
    if (paths.length > 0) await unstageFiles(paths);
  };

  // CF-007: Context menu with discard confirmation
  const handleContextMenu = (e: React.MouseEvent, file: FileEntry) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, file });
  };

  const handleDiscard = async (file: FileEntry) => {
    // CF-007: Confirmation dialog before action
    const confirmed = window.confirm(`Discard changes to "${file.path}"?`);
    if (confirmed) {
      try {
        await useGitStore.getState().discardHunk(`--- a/${file.path}\n+++ b/${file.path}\n`);
        addToast(`Discarded changes to ${file.path}`, "info");
      } catch {
        addToast("Discard failed", "error");
      }
    }
    setContextMenu(null);
  };

  const isEmpty = staged.length === 0 && unstaged.length === 0;

  return (
    <div className={styles.panel} onClick={() => setContextMenu(null)}>
      <div className={styles.filterBar}>
        <input
          type="search"
          placeholder="Filter files…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className={styles.filterInput}
          aria-label="Filter files"
        />
      </div>

      {isEmpty && <EmptyState />}

      {/* Staged Section */}
      <div className={styles.section}>
        <div
          className={styles.sectionHeader}
          onClick={() => setStagedOpen((o) => !o)}
          role="button"
          aria-expanded={stagedOpen}
          tabIndex={0}
        >
          <span className={styles.sectionToggle}>{stagedOpen ? "▾" : "▸"}</span>
          <span>Staged</span>
          <span className={styles.fileCount}>{filteredStaged.length}</span>
          {filteredStaged.length > 0 && (
            <input
              type="checkbox"
              title="Unstage all"
              checked={true}
              onChange={(e) => { e.stopPropagation(); handleBulkUnstage(); }}
              onClick={(e) => e.stopPropagation()}
              aria-label="Unstage all files"
            />
          )}
        </div>
        {stagedOpen && (
          <div role="listbox" aria-label="Staged files">
            {filteredStaged.map((file) => (
              <FileItem
                key={file.path}
                file={file}
                isSelected={selectedFile?.path === file.path && selectedFile?.staged === file.staged}
                onSelect={() => selectFile(file)}
                onStageToggle={() => handleStageToggle(file)}
                onContextMenu={(e) => handleContextMenu(e, file)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Unstaged Section */}
      <div className={styles.section}>
        <div
          className={styles.sectionHeader}
          onClick={() => setUnstagedOpen((o) => !o)}
          role="button"
          aria-expanded={unstagedOpen}
          tabIndex={0}
        >
          <span className={styles.sectionToggle}>{unstagedOpen ? "▾" : "▸"}</span>
          <span>Unstaged</span>
          <span className={styles.fileCount}>{filteredUnstaged.length}</span>
          {filteredUnstaged.length > 0 && (
            <input
              type="checkbox"
              title="Stage all"
              checked={false}
              onChange={(e) => { e.stopPropagation(); handleBulkStage(); }}
              onClick={(e) => e.stopPropagation()}
              aria-label="Stage all files"
            />
          )}
        </div>
        {unstagedOpen && (
          <div role="listbox" aria-label="Unstaged files">
            {filteredUnstaged.map((file) => (
              <FileItem
                key={file.path}
                file={file}
                isSelected={selectedFile?.path === file.path && !file.staged}
                onSelect={() => selectFile(file)}
                onStageToggle={() => handleStageToggle(file)}
                onContextMenu={(e) => handleContextMenu(e, file)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <div
          className={styles.contextMenu}
          style={{ top: contextMenu.y, left: contextMenu.x }}
          role="menu"
          aria-label="File context menu"
        >
          <button role="menuitem" onClick={() => handleDiscard(contextMenu.file)}>
            Discard changes
          </button>
          <button role="menuitem" onClick={() => {
            navigator.clipboard.writeText(contextMenu.file.path);
            setContextMenu(null);
          }}>
            Copy path
          </button>
        </div>
      )}
    </div>
  );
}
