import React, { useState, useEffect } from "react";
import { useGitStore } from "../store/gitStore";
import { useUiStore } from "../store/uiStore";
import { commitMsgLength } from "../utils";
import styles from "./CommitInputPanel.module.css";

// CI-001 to CI-005
export default function CommitInputPanel() {
  const { staged, commit, commitAmend, log } = useGitStore();
  const { addToast } = useUiStore();
  const [message, setMessage] = useState("");
  const [amend, setAmend] = useState(false);
  const [signOff, setSignOff] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);

  // CI-004: Amend checkbox loads previous message
  useEffect(() => {
    if (amend && log.length > 0) {
      setMessage(log[0].message);
    } else if (!amend) {
      setMessage("");
    }
  }, [amend, log]);

  const { firstLineLength, exceedsLimit } = commitMsgLength(message);

  // CI-001: Commit button disabled when no staged files
  // CI-002: Commit button disabled when message empty
  const canCommit = (staged.length > 0 || amend) && message.trim().length > 0;

  const handleCommit = async () => {
    if (!canCommit || isCommitting) return;
    setIsCommitting(true);
    try {
      let msg = message;
      if (signOff) {
        msg += "\n\nSigned-off-by: GitPilot User";
      }
      if (amend) {
        await commitAmend(msg);
      } else {
        await commit(msg);
      }
      // CI-005: Successful commit clears message
      setMessage("");
      setAmend(false);
      addToast("Committed successfully", "success");
    } catch (e) {
      addToast(`Commit failed: ${e}`, "error");
    } finally {
      setIsCommitting(false);
    }
  };

  return (
    <div className={styles.panel}>
      <div className={styles.header}>
        <span className={styles.title}>Commit</span>
        <span className={styles.stagedCount}>
          {staged.length} file{staged.length !== 1 ? "s" : ""} staged
        </span>
      </div>

      <div className={styles.messageArea}>
        <textarea
          className={styles.textarea}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Commit message…"
          aria-label="Commit message"
          rows={4}
        />
        {/* CI-003: Character count warning at 72 chars */}
        <div className={`${styles.charCount} ${exceedsLimit ? styles.charCountWarn : ""}`}>
          {firstLineLength}/72
          {exceedsLimit && <span className={styles.warnIcon} role="alert"> ⚠ First line too long</span>}
        </div>
      </div>

      <div className={styles.options}>
        <label className={styles.checkboxLabel}>
          <input
            type="checkbox"
            checked={amend}
            onChange={(e) => setAmend(e.target.checked)}
            aria-label="Amend previous commit"
          />
          Amend
        </label>
        <label className={styles.checkboxLabel}>
          <input
            type="checkbox"
            checked={signOff}
            onChange={(e) => setSignOff(e.target.checked)}
            aria-label="Add Signed-off-by line"
          />
          Sign-off
        </label>
      </div>

      <button
        className={styles.commitBtn}
        onClick={handleCommit}
        disabled={!canCommit || isCommitting}
        title="Commit staged changes (Ctrl+Enter)"
        aria-label="Commit"
      >
        {isCommitting ? "Committing…" : amend ? "Amend Commit" : "Commit"}
      </button>
    </div>
  );
}
