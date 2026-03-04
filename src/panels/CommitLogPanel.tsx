import React, { useEffect, useRef, useState } from "react";
import { useGitStore } from "../store/gitStore";
import { useUiStore } from "../store/uiStore";
import type { LogEntry } from "../types";
import { branchColor, formatDate, truncateSHA } from "../utils";
import styles from "./CommitLogPanel.module.css";

const ROW_HEIGHT = 32;
const OVERSCAN = 10;

interface CommitRowProps {
  entry: LogEntry;
  isSelected: boolean;
  onSelect: () => void;
  dateFormat: "relative" | "absolute";
}

function CommitRow({ entry, isSelected, onSelect, dateFormat }: CommitRowProps) {
  const { addToast } = useUiStore();

  const handleCopySHA = (e: React.MouseEvent) => {
    e.stopPropagation();
    // CL-007: Click SHA to copy full hash
    navigator.clipboard.writeText(entry.sha);
    addToast("SHA copied to clipboard", "info");
  };

  return (
    <div
      className={`${styles.row} ${isSelected ? styles.selected : ""}`}
      style={{ height: ROW_HEIGHT }}
      onClick={onSelect}
      role="option"
      aria-selected={isSelected}
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter") onSelect(); }}
    >
      {/* CL-005: Branch/tag badges */}
      {entry.refs.length > 0 && (
        <div className={styles.refs}>
          {entry.refs.map((ref) => (
            <span
              key={ref}
              className={styles.refBadge}
              style={{ background: branchColor(ref) }}
            >
              {ref}
            </span>
          ))}
        </div>
      )}
      <span className={styles.message} title={entry.message}>
        {entry.isMerge && <span className={styles.mergeBadge}>M</span>}
        {entry.message}
      </span>
      <span className={styles.author}>{entry.authorName}</span>
      <span className={styles.date}>{formatDate(entry.date, dateFormat)}</span>
      {/* CL-007: Clickable SHA */}
      <button
        className={styles.sha}
        onClick={handleCopySHA}
        title={`Copy full SHA: ${entry.sha}`}
        aria-label={`Copy SHA ${entry.shortSha}`}
      >
        {truncateSHA(entry.sha)}
      </button>
    </div>
  );
}

// CL-001 to CL-007
export default function CommitLogPanel() {
  const { log, loadLog, repoPath } = useGitStore();
  const { diffMode } = useUiStore();
  const [filter, setFilter] = useState("");
  const [filterType, setFilterType] = useState<"message" | "author">("message");
  const [selectedSha, setSelectedSha] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [containerHeight, setContainerHeight] = useState(400);

  useEffect(() => {
    if (repoPath) loadLog();
  }, [repoPath, loadLog]);

  // CL-003/CL-004: Filter by message or author
  const filtered = log.filter((entry) => {
    if (!filter) return true;
    const q = filter.toLowerCase();
    if (filterType === "author") {
      return entry.authorName.toLowerCase().includes(q) ||
             entry.authorEmail.toLowerCase().includes(q);
    }
    return entry.message.toLowerCase().includes(q);
  });

  // CL-001: Virtual scrolling — only render visible rows
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleCount = Math.ceil(containerHeight / ROW_HEIGHT) + OVERSCAN * 2;
  const endIndex = Math.min(filtered.length, startIndex + visibleCount);
  const visibleEntries = filtered.slice(startIndex, endIndex);
  const totalHeight = filtered.length * ROW_HEIGHT;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setContainerHeight(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  };

  const handleSelectCommit = (entry: LogEntry) => {
    // CL-002: Click commit to show diff
    setSelectedSha(entry.sha);
    useGitStore.getState().selectFile(null);
    // Load commit diff
    import("../ipc").then(({ getDiff }) =>
      getDiff({ staged: false, commitSha: entry.sha }).then((diff) => {
        useGitStore.setState({ diff });
      })
    );
  };

  return (
    <div className={styles.panel}>
      <div className={styles.searchBar}>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value as "message" | "author")}
          className={styles.filterType}
          aria-label="Filter by"
        >
          <option value="message">Message</option>
          <option value="author">Author</option>
        </select>
        <input
          type="search"
          placeholder="Search commits…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className={styles.searchInput}
          aria-label="Search commits"
        />
      </div>
      <div
        ref={containerRef}
        className={styles.list}
        onScroll={handleScroll}
        role="listbox"
        aria-label="Commit log"
        tabIndex={0}
      >
        <div style={{ height: totalHeight, position: "relative" }}>
          <div style={{ position: "absolute", top: startIndex * ROW_HEIGHT, width: "100%" }}>
            {visibleEntries.map((entry) => (
              <CommitRow
                key={entry.sha}
                entry={entry}
                isSelected={selectedSha === entry.sha}
                onSelect={() => handleSelectCommit(entry)}
                dateFormat="relative"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
