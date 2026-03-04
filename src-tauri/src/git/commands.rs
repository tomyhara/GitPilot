use std::path::{Path, PathBuf};
use std::process::{Command, Output};
use thiserror::Error;

use super::parser::{
    parse_ahead_behind, parse_branch, parse_diff, parse_log, parse_stash, parse_status,
    parse_submodule, BranchEntry, FileDiff, LogEntry, StashEntry, StatusResult, SubmoduleEntry,
};

#[derive(Debug, Error)]
pub enum GitError {
    #[error("Git not found in PATH. Please install git 2.30+.")]
    NotFound,
    #[error("Not a git repository: {0}")]
    NotRepo(String),
    #[error("Git command failed: {0}")]
    CommandFailed(String),
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Parse error: {0}")]
    Parse(#[from] super::parser::ParseError),
}

pub type GitResult<T> = Result<T, GitError>;

/// Run a git command in the given repository directory.
fn run_git(repo: &Path, args: &[&str]) -> GitResult<String> {
    let output = Command::new("git")
        .args(args)
        .current_dir(repo)
        .output()
        .map_err(|e| {
            if e.kind() == std::io::ErrorKind::NotFound {
                GitError::NotFound
            } else {
                GitError::Io(e)
            }
        })?;

    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).to_string())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        Err(GitError::CommandFailed(stderr))
    }
}

/// Run a git command with stdin input.
fn run_git_with_stdin(repo: &Path, args: &[&str], stdin_data: &[u8]) -> GitResult<String> {
    use std::io::Write;
    use std::process::Stdio;

    let mut child = Command::new("git")
        .args(args)
        .current_dir(repo)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| {
            if e.kind() == std::io::ErrorKind::NotFound {
                GitError::NotFound
            } else {
                GitError::Io(e)
            }
        })?;

    if let Some(mut stdin) = child.stdin.take() {
        stdin.write_all(stdin_data)?;
    }

    let output = child.wait_with_output()?;

    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).to_string())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        Err(GitError::CommandFailed(stderr))
    }
}

// ─── Status ───────────────────────────────────────────────────────────────────

pub fn get_status(repo: &Path) -> GitResult<StatusResult> {
    // Verify it's a git repo
    run_git(repo, &["rev-parse", "--git-dir"]).map_err(|_| {
        GitError::NotRepo(repo.display().to_string())
    })?;

    let output = run_git(
        repo,
        &["status", "--porcelain=v2", "--branch", "-z"],
    )?;
    Ok(parse_status(&output)?)
}

// ─── Diff ─────────────────────────────────────────────────────────────────────

/// UC-015: Diff of staged file (index vs HEAD)
pub fn get_diff_staged(repo: &Path, path: Option<&str>) -> GitResult<Vec<FileDiff>> {
    let mut args = vec!["diff", "--cached", "-U3"];
    if let Some(p) = path {
        args.push("--");
        args.push(p);
    }
    let output = run_git(repo, &args)?;
    Ok(parse_diff(&output)?)
}

/// UC-016: Diff of unstaged file (worktree vs index)
pub fn get_diff_unstaged(repo: &Path, path: Option<&str>) -> GitResult<Vec<FileDiff>> {
    let mut args = vec!["diff", "-U3"];
    if let Some(p) = path {
        args.push("--");
        args.push(p);
    }
    let output = run_git(repo, &args)?;
    Ok(parse_diff(&output)?)
}

/// Get diff for a specific commit
pub fn get_diff_commit(repo: &Path, sha: &str) -> GitResult<Vec<FileDiff>> {
    let parent = format!("{}^", sha);
    let output = run_git(repo, &["diff", "-U3", &parent, sha])?;
    Ok(parse_diff(&output)?)
}

// ─── Staging ──────────────────────────────────────────────────────────────────

/// UC-001 / UC-002: Stage one or more files
pub fn stage_files(repo: &Path, paths: &[&str]) -> GitResult<()> {
    let mut args = vec!["add", "--"];
    args.extend_from_slice(paths);
    run_git(repo, &args)?;
    Ok(())
}

/// UC-003: Unstage files
pub fn unstage_files(repo: &Path, paths: &[&str]) -> GitResult<()> {
    let mut args = vec!["restore", "--staged", "--"];
    args.extend_from_slice(paths);
    let result = run_git(repo, &args);
    if result.is_err() {
        // Fallback for repos with no commits
        let mut reset_args = vec!["rm", "--cached", "--"];
        reset_args.extend_from_slice(paths);
        run_git(repo, &reset_args)?;
    }
    Ok(())
}

/// UC-004: Stage a specific hunk via `git apply --cached`
pub fn stage_hunk(repo: &Path, patch: &str) -> GitResult<()> {
    run_git_with_stdin(repo, &["apply", "--cached"], patch.as_bytes())?;
    Ok(())
}

/// UC-005: Stage specific lines (partial hunk staging)
pub fn stage_lines(repo: &Path, patch: &str) -> GitResult<()> {
    run_git_with_stdin(repo, &["apply", "--cached"], patch.as_bytes())?;
    Ok(())
}

/// UC-006: Discard a specific hunk
pub fn discard_hunk(repo: &Path, patch: &str) -> GitResult<()> {
    // Apply the reversed patch to the working tree
    run_git_with_stdin(repo, &["apply", "--reverse"], patch.as_bytes())?;
    Ok(())
}

// ─── Commit ───────────────────────────────────────────────────────────────────

/// UC-007: Commit with message (message passed via stdin using -F -)
pub fn commit(repo: &Path, message: &str) -> GitResult<()> {
    run_git_with_stdin(repo, &["commit", "-F", "-"], message.as_bytes())?;
    Ok(())
}

/// UC-008: Amend previous commit
pub fn commit_amend(repo: &Path, message: &str) -> GitResult<()> {
    run_git_with_stdin(repo, &["commit", "--amend", "-F", "-"], message.as_bytes())?;
    Ok(())
}

// ─── Log ──────────────────────────────────────────────────────────────────────

pub fn get_log(repo: &Path, max_count: u32) -> GitResult<Vec<LogEntry>> {
    let count_str = max_count.to_string();
    let format = "%H%n%h%n%an%n%ae%n%aI%n%s%n%P%n%D";
    let output = run_git(
        repo,
        &[
            "log",
            &format!("--max-count={}", count_str),
            &format!("--format={}\x00", format),
            "--all",
        ],
    )?;
    Ok(parse_log(&output)?)
}

// ─── Branch ───────────────────────────────────────────────────────────────────

pub fn get_branches(repo: &Path) -> GitResult<Vec<BranchEntry>> {
    let format = "%(refname:short)|%(objectname:short)|%(upstream:short)|%(HEAD)";
    let output = run_git(
        repo,
        &["branch", "-a", &format!("--format={}", format)],
    )?;
    Ok(parse_branch(&output)?)
}

/// UC-009: Create and switch to a new branch
pub fn create_branch(repo: &Path, name: &str) -> GitResult<()> {
    run_git(repo, &["checkout", "-b", name])?;
    Ok(())
}

/// Switch to an existing branch
pub fn switch_branch(repo: &Path, name: &str) -> GitResult<()> {
    run_git(repo, &["checkout", name])?;
    Ok(())
}

/// UC-010: Delete a (merged) branch
pub fn delete_branch(repo: &Path, name: &str) -> GitResult<()> {
    run_git(repo, &["branch", "-d", name])?;
    Ok(())
}

// ─── Stash ────────────────────────────────────────────────────────────────────

/// UC-011: Stash with message
pub fn stash_save(repo: &Path, message: &str, include_untracked: bool) -> GitResult<()> {
    let mut args = vec!["stash", "push", "-m", message];
    if include_untracked {
        args.push("--include-untracked");
    }
    run_git(repo, &args)?;
    Ok(())
}

/// UC-012: Pop stash
pub fn stash_pop(repo: &Path, index: u32) -> GitResult<()> {
    let stash_ref = format!("stash@{{{}}}", index);
    run_git(repo, &["stash", "pop", &stash_ref])?;
    Ok(())
}

/// UC-013: Apply stash (preserves stash)
pub fn stash_apply(repo: &Path, index: u32) -> GitResult<()> {
    let stash_ref = format!("stash@{{{}}}", index);
    run_git(repo, &["stash", "apply", &stash_ref])?;
    Ok(())
}

/// Drop a stash entry
pub fn stash_drop(repo: &Path, index: u32) -> GitResult<()> {
    let stash_ref = format!("stash@{{{}}}", index);
    run_git(repo, &["stash", "drop", &stash_ref])?;
    Ok(())
}

pub fn stash_list(repo: &Path) -> GitResult<Vec<StashEntry>> {
    let output = run_git(repo, &["stash", "list"])?;
    Ok(parse_stash(&output)?)
}

// ─── Remote ───────────────────────────────────────────────────────────────────

/// UC-014: Fetch from all remotes
pub fn fetch_all(repo: &Path) -> GitResult<()> {
    run_git(repo, &["fetch", "--all"])?;
    Ok(())
}

pub fn push(repo: &Path, remote: &str, branch: &str, force_with_lease: bool) -> GitResult<()> {
    let mut args = vec!["push", remote, branch];
    if force_with_lease {
        args.push("--force-with-lease");
    }
    run_git(repo, &args)?;
    Ok(())
}

pub fn pull(repo: &Path, rebase: bool, ff_only: bool) -> GitResult<()> {
    let mut args = vec!["pull"];
    if rebase {
        args.push("--rebase");
    } else if ff_only {
        args.push("--ff-only");
    }
    run_git(repo, &args)?;
    Ok(())
}

// ─── Submodules ───────────────────────────────────────────────────────────────

pub fn get_submodules(repo: &Path) -> GitResult<Vec<SubmoduleEntry>> {
    let output = run_git(repo, &["submodule", "status"])?;
    Ok(parse_submodule(&output)?)
}

pub fn submodule_init(repo: &Path) -> GitResult<()> {
    run_git(repo, &["submodule", "init"])?;
    Ok(())
}

pub fn submodule_update(repo: &Path) -> GitResult<()> {
    run_git(repo, &["submodule", "update", "--init", "--recursive"])?;
    Ok(())
}

// ─── Ahead/Behind ─────────────────────────────────────────────────────────────

pub fn get_ahead_behind(repo: &Path) -> GitResult<(u32, u32)> {
    let output = run_git(
        repo,
        &["rev-list", "--left-right", "--count", "HEAD...@{upstream}"],
    )
    .unwrap_or_else(|_| String::from("0\t0\n"));
    Ok(parse_ahead_behind(&output)?)
}

// ─── Tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    fn init_repo() -> TempDir {
        let dir = TempDir::new().unwrap();
        Command::new("git")
            .args(["init"])
            .current_dir(dir.path())
            .output()
            .unwrap();
        Command::new("git")
            .args(["config", "user.email", "test@example.com"])
            .current_dir(dir.path())
            .output()
            .unwrap();
        Command::new("git")
            .args(["config", "user.name", "Test User"])
            .current_dir(dir.path())
            .output()
            .unwrap();
        dir
    }

    fn make_commit(dir: &Path, filename: &str, content: &str, message: &str) {
        fs::write(dir.join(filename), content).unwrap();
        Command::new("git")
            .args(["add", filename])
            .current_dir(dir)
            .output()
            .unwrap();
        Command::new("git")
            .args(["commit", "-m", message])
            .current_dir(dir)
            .output()
            .unwrap();
    }

    // UC-001: Stage single file
    #[test]
    fn test_commands_stage_files_single_file_staged() {
        let dir = init_repo();
        fs::write(dir.path().join("file.txt"), "hello").unwrap();
        stage_files(dir.path(), &["file.txt"]).unwrap();
        let status = get_status(dir.path()).unwrap();
        assert!(status.staged.iter().any(|f| f.path == "file.txt"));
    }

    // UC-002: Stage multiple files
    #[test]
    fn test_commands_stage_files_multiple_files_all_staged() {
        let dir = init_repo();
        fs::write(dir.path().join("a.txt"), "a").unwrap();
        fs::write(dir.path().join("b.txt"), "b").unwrap();
        stage_files(dir.path(), &["a.txt", "b.txt"]).unwrap();
        let status = get_status(dir.path()).unwrap();
        assert!(status.staged.iter().any(|f| f.path == "a.txt"));
        assert!(status.staged.iter().any(|f| f.path == "b.txt"));
    }

    // UC-003: Unstage single file
    #[test]
    fn test_commands_unstage_files_file_moves_to_unstaged() {
        let dir = init_repo();
        // Need at least one commit for restore --staged to work
        make_commit(dir.path(), "file.txt", "initial", "init");
        fs::write(dir.path().join("file.txt"), "modified").unwrap();
        stage_files(dir.path(), &["file.txt"]).unwrap();
        unstage_files(dir.path(), &["file.txt"]).unwrap();
        let status = get_status(dir.path()).unwrap();
        assert!(!status.staged.iter().any(|f| f.path == "file.txt"));
    }

    // UC-007: Commit with message
    #[test]
    fn test_commands_commit_creates_commit_with_message() {
        let dir = init_repo();
        fs::write(dir.path().join("file.txt"), "hello").unwrap();
        stage_files(dir.path(), &["file.txt"]).unwrap();
        commit(dir.path(), "test commit message").unwrap();
        let log = get_log(dir.path(), 1).unwrap();
        assert_eq!(log.len(), 1);
        assert_eq!(log[0].message, "test commit message");
    }

    // UC-008: Amend previous commit
    #[test]
    fn test_commands_commit_amend_updates_head_commit() {
        let dir = init_repo();
        make_commit(dir.path(), "file.txt", "content", "original message");
        fs::write(dir.path().join("file.txt"), "updated").unwrap();
        stage_files(dir.path(), &["file.txt"]).unwrap();
        commit_amend(dir.path(), "amended message").unwrap();
        let log = get_log(dir.path(), 5).unwrap();
        assert_eq!(log.len(), 1); // Still only one commit
        assert_eq!(log[0].message, "amended message");
    }

    // UC-009: Create and switch branch
    #[test]
    fn test_commands_create_branch_creates_and_switches() {
        let dir = init_repo();
        make_commit(dir.path(), "file.txt", "content", "initial");
        create_branch(dir.path(), "feature-branch").unwrap();
        let branches = get_branches(dir.path()).unwrap();
        let current = branches.iter().find(|b| b.is_current);
        assert!(current.is_some());
        assert_eq!(current.unwrap().name, "feature-branch");
    }

    // UC-010: Delete merged branch
    #[test]
    fn test_commands_delete_branch_removes_ref() {
        let dir = init_repo();
        make_commit(dir.path(), "file.txt", "content", "initial");
        Command::new("git")
            .args(["branch", "to-delete"])
            .current_dir(dir.path())
            .output()
            .unwrap();
        delete_branch(dir.path(), "to-delete").unwrap();
        let branches = get_branches(dir.path()).unwrap();
        assert!(!branches.iter().any(|b| b.name == "to-delete"));
    }

    // UC-011: Stash with message
    #[test]
    fn test_commands_stash_save_cleans_working_tree() {
        let dir = init_repo();
        make_commit(dir.path(), "file.txt", "initial", "init");
        fs::write(dir.path().join("file.txt"), "modified").unwrap();
        stash_save(dir.path(), "my stash", false).unwrap();
        let status = get_status(dir.path()).unwrap();
        assert!(status.staged.is_empty());
        assert!(status.unstaged.is_empty() ||
                !status.unstaged.iter().any(|f| f.path == "file.txt"));
    }

    // UC-012: Pop stash
    #[test]
    fn test_commands_stash_pop_removes_stash_and_restores() {
        let dir = init_repo();
        make_commit(dir.path(), "file.txt", "initial", "init");
        fs::write(dir.path().join("file.txt"), "stashed content").unwrap();
        stash_save(dir.path(), "test stash", false).unwrap();
        stash_pop(dir.path(), 0).unwrap();
        let content = fs::read_to_string(dir.path().join("file.txt")).unwrap();
        assert_eq!(content, "stashed content");
        let stashes = stash_list(dir.path()).unwrap();
        assert!(stashes.is_empty());
    }

    // UC-013: Apply stash (preserves stash)
    #[test]
    fn test_commands_stash_apply_restores_but_keeps_stash() {
        let dir = init_repo();
        make_commit(dir.path(), "file.txt", "initial", "init");
        fs::write(dir.path().join("file.txt"), "stashed content").unwrap();
        stash_save(dir.path(), "test stash", false).unwrap();
        stash_apply(dir.path(), 0).unwrap();
        let stashes = stash_list(dir.path()).unwrap();
        assert!(!stashes.is_empty()); // Stash preserved
    }

    // UC-015 + UC-016: get_diff_staged and get_diff_unstaged
    #[test]
    fn test_commands_get_diff_staged_returns_index_diff() {
        let dir = init_repo();
        make_commit(dir.path(), "file.txt", "initial\n", "init");
        fs::write(dir.path().join("file.txt"), "initial\nmodified\n").unwrap();
        stage_files(dir.path(), &["file.txt"]).unwrap();
        let diffs = get_diff_staged(dir.path(), Some("file.txt")).unwrap();
        assert!(!diffs.is_empty());
        assert!(diffs[0].lines_added > 0);
    }

    #[test]
    fn test_commands_get_diff_unstaged_returns_worktree_diff() {
        let dir = init_repo();
        make_commit(dir.path(), "file.txt", "initial\n", "init");
        fs::write(dir.path().join("file.txt"), "initial\nmodified\n").unwrap();
        let diffs = get_diff_unstaged(dir.path(), Some("file.txt")).unwrap();
        assert!(!diffs.is_empty());
        assert!(diffs[0].lines_added > 0);
    }
}
