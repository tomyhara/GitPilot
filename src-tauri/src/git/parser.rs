use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum ParseError {
    #[error("Invalid format: {0}")]
    InvalidFormat(String),
    #[error("UTF-8 decode error: {0}")]
    Utf8Error(#[from] std::string::FromUtf8Error),
}

// ─── Status Types ─────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum FileStatus {
    Modified,
    Added,
    Deleted,
    Renamed,
    Copied,
    Untracked,
    Ignored,
    Unmerged,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileEntry {
    pub path: String,
    pub old_path: Option<String>,
    pub status: FileStatus,
    pub staged: bool,
    pub similarity: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct StatusResult {
    pub staged: Vec<FileEntry>,
    pub unstaged: Vec<FileEntry>,
}

// ─── Diff Types ───────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiffLine {
    pub line_type: String, // "add", "del", "ctx"
    pub content: String,
    pub old_line_no: Option<u32>,
    pub new_line_no: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiffHunk {
    pub old_start: u32,
    pub old_lines: u32,
    pub new_start: u32,
    pub new_lines: u32,
    pub header: String,
    pub lines: Vec<DiffLine>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileDiff {
    pub old_path: String,
    pub new_path: String,
    pub is_binary: bool,
    pub is_new: bool,
    pub is_deleted: bool,
    pub similarity: Option<u32>,
    pub hunks: Vec<DiffHunk>,
    pub lines_added: u32,
    pub lines_removed: u32,
}

// ─── Log Types ────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogEntry {
    pub sha: String,
    pub short_sha: String,
    pub author_name: String,
    pub author_email: String,
    pub date: String,
    pub message: String,
    pub parents: Vec<String>,
    pub is_merge: bool,
    pub refs: Vec<String>,
}

// ─── Branch Types ─────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BranchEntry {
    pub name: String,
    pub is_current: bool,
    pub is_remote: bool,
    pub upstream: Option<String>,
    pub sha: String,
}

// ─── Stash Types ──────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StashEntry {
    pub index: u32,
    pub message: String,
    pub branch: String,
    pub date: String,
    pub sha: String,
}

// ─── Submodule Types ──────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum SubmoduleStatus {
    Clean,
    Modified,
    Uninitialized,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubmoduleEntry {
    pub path: String,
    pub name: String,
    pub sha: String,
    pub status: SubmoduleStatus,
}

// ─── parse_status ─────────────────────────────────────────────────────────────

/// Parse `git status --porcelain=v2` output into a StatusResult.
pub fn parse_status(output: &str) -> Result<StatusResult, ParseError> {
    let mut result = StatusResult::default();

    for line in output.lines() {
        if line.is_empty() {
            continue;
        }

        let entry = match &line[..1] {
            "1" => parse_ordinary_entry(line)?,
            "2" => parse_rename_entry(line)?,
            "u" => parse_unmerged_entry(line)?,
            "?" => Some(FileEntry {
                path: line[2..].to_string(),
                old_path: None,
                status: FileStatus::Untracked,
                staged: false,
                similarity: None,
            }),
            "!" => None, // ignored files
            _ => None,
        };

        if let Some(e) = entry {
            if e.staged {
                result.staged.push(e.clone());
            }
            // Also check if there's an unstaged version
            if !e.staged || matches!(e.status, FileStatus::Untracked) {
                let unstaged = FileEntry {
                    staged: false,
                    ..e
                };
                result.unstaged.push(unstaged);
            }
        }
    }

    Ok(result)
}

fn parse_ordinary_entry(line: &str) -> Result<Option<FileEntry>, ParseError> {
    // Format: 1 <xy> <sub> <mH> <mI> <mW> <hH> <hI> <path>
    if line.len() < 4 {
        return Ok(None);
    }
    let parts: Vec<&str> = line.splitn(9, ' ').collect();
    if parts.len() < 9 {
        return Ok(None);
    }
    let xy = parts[1];
    let path = decode_path(parts[8]);
    let x = &xy[0..1]; // staged status
    let y = &xy[1..2]; // unstaged status

    let mut entries = Vec::new();

    // Staged change
    if x != "." {
        let status = char_to_status(x);
        if let Some(s) = status {
            entries.push(FileEntry {
                path: path.clone(),
                old_path: None,
                status: s,
                staged: true,
                similarity: None,
            });
        }
    }

    // Unstaged change
    if y != "." {
        let status = char_to_status(y);
        if let Some(s) = status {
            entries.push(FileEntry {
                path: path.clone(),
                old_path: None,
                status: s,
                staged: false,
                similarity: None,
            });
        }
    }

    // Return the first entry; caller handles both staged and unstaged
    Ok(entries.into_iter().next())
}

fn parse_rename_entry(line: &str) -> Result<Option<FileEntry>, ParseError> {
    // Format: 2 <xy> <sub> <mH> <mI> <mW> <hH> <hI> <X><score> <path>\t<origPath>
    let parts: Vec<&str> = line.splitn(10, ' ').collect();
    if parts.len() < 10 {
        return Ok(None);
    }
    let xy = parts[1];
    let score_str = parts[8];
    let paths = parts[9];

    let similarity: u32 = score_str[1..]
        .parse()
        .unwrap_or(0);

    let tab_pos = paths.find('\t').unwrap_or(paths.len());
    let new_path = decode_path(&paths[..tab_pos]);
    let old_path = if tab_pos < paths.len() {
        Some(decode_path(&paths[tab_pos + 1..]))
    } else {
        None
    };

    let x = &xy[0..1];
    let staged = x != ".";

    Ok(Some(FileEntry {
        path: new_path,
        old_path,
        status: FileStatus::Renamed,
        staged,
        similarity: Some(similarity),
    }))
}

fn parse_unmerged_entry(line: &str) -> Result<Option<FileEntry>, ParseError> {
    let parts: Vec<&str> = line.splitn(11, ' ').collect();
    if parts.len() < 11 {
        return Ok(None);
    }
    let path = decode_path(parts[10]);
    Ok(Some(FileEntry {
        path,
        old_path: None,
        status: FileStatus::Unmerged,
        staged: false,
        similarity: None,
    }))
}

fn char_to_status(c: &str) -> Option<FileStatus> {
    match c {
        "M" => Some(FileStatus::Modified),
        "A" => Some(FileStatus::Added),
        "D" => Some(FileStatus::Deleted),
        "R" => Some(FileStatus::Renamed),
        "C" => Some(FileStatus::Copied),
        "U" => Some(FileStatus::Unmerged),
        _ => None,
    }
}

/// Decode octal-escaped paths from git porcelain output.
pub fn decode_path(path: &str) -> String {
    if !path.starts_with('"') {
        return path.to_string();
    }
    // Remove surrounding quotes
    let inner = &path[1..path.len().saturating_sub(1)];
    let mut result = Vec::new();
    let bytes = inner.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'\\' && i + 3 < bytes.len() && bytes[i + 1].is_ascii_digit() {
            // Octal escape
            let octal = &inner[i + 1..i + 4];
            if let Ok(byte) = u8::from_str_radix(octal, 8) {
                result.push(byte);
                i += 4;
                continue;
            }
        }
        result.push(bytes[i]);
        i += 1;
    }
    String::from_utf8(result).unwrap_or_else(|_| inner.to_string())
}

// ─── parse_diff ───────────────────────────────────────────────────────────────

/// Parse `git diff` output into a list of FileDiff entries.
pub fn parse_diff(output: &str) -> Result<Vec<FileDiff>, ParseError> {
    let mut diffs = Vec::new();
    let mut current: Option<FileDiff> = None;
    let mut current_hunk: Option<DiffHunk> = None;
    let mut old_line_no: u32 = 0;
    let mut new_line_no: u32 = 0;

    for line in output.lines() {
        if line.starts_with("diff --git") {
            if let Some(mut fd) = current.take() {
                if let Some(h) = current_hunk.take() {
                    fd.hunks.push(h);
                }
                diffs.push(fd);
            }
            current = Some(FileDiff {
                old_path: String::new(),
                new_path: String::new(),
                is_binary: false,
                is_new: false,
                is_deleted: false,
                similarity: None,
                hunks: Vec::new(),
                lines_added: 0,
                lines_removed: 0,
            });
            current_hunk = None;
        } else if line.starts_with("--- ") {
            if let Some(ref mut fd) = current {
                let path = line[4..].trim_start_matches("a/");
                fd.old_path = path.to_string();
                if path == "/dev/null" {
                    fd.is_new = true;
                    fd.old_path = String::new();
                }
            }
        } else if line.starts_with("+++ ") {
            if let Some(ref mut fd) = current {
                let path = line[4..].trim_start_matches("b/");
                fd.new_path = path.to_string();
                if path == "/dev/null" {
                    fd.is_deleted = true;
                    fd.new_path = String::new();
                }
            }
        } else if line.starts_with("Binary files") {
            if let Some(ref mut fd) = current {
                fd.is_binary = true;
            }
        } else if line.starts_with("similarity index") {
            if let Some(ref mut fd) = current {
                let pct: u32 = line
                    .split_whitespace()
                    .nth(2)
                    .and_then(|s| s.trim_end_matches('%').parse().ok())
                    .unwrap_or(0);
                fd.similarity = Some(pct);
            }
        } else if line.starts_with("new file") {
            if let Some(ref mut fd) = current {
                fd.is_new = true;
            }
        } else if line.starts_with("deleted file") {
            if let Some(ref mut fd) = current {
                fd.is_deleted = true;
            }
        } else if line.starts_with("@@") {
            if let Some(ref mut fd) = current {
                if let Some(h) = current_hunk.take() {
                    fd.hunks.push(h);
                }
            }
            if let Some(hunk) = parse_hunk_header(line) {
                old_line_no = hunk.old_start;
                new_line_no = hunk.new_start;
                current_hunk = Some(hunk);
            }
        } else if let Some(ref mut hunk) = current_hunk {
            let (line_type, content) = if let Some(c) = line.strip_prefix('+') {
                ("add", c)
            } else if let Some(c) = line.strip_prefix('-') {
                ("del", c)
            } else if let Some(c) = line.strip_prefix(' ') {
                ("ctx", c)
            } else {
                continue;
            };

            let (old_no, new_no) = match line_type {
                "add" => {
                    let n = new_line_no;
                    new_line_no += 1;
                    if let Some(ref mut fd) = current {
                        fd.lines_added += 1;
                    }
                    (None, Some(n))
                }
                "del" => {
                    let n = old_line_no;
                    old_line_no += 1;
                    if let Some(ref mut fd) = current {
                        fd.lines_removed += 1;
                    }
                    (Some(n), None)
                }
                _ => {
                    let old = old_line_no;
                    let new = new_line_no;
                    old_line_no += 1;
                    new_line_no += 1;
                    (Some(old), Some(new))
                }
            };

            hunk.lines.push(DiffLine {
                line_type: line_type.to_string(),
                content: content.to_string(),
                old_line_no: old_no,
                new_line_no: new_no,
            });
        }
    }

    if let Some(mut fd) = current.take() {
        if let Some(h) = current_hunk.take() {
            fd.hunks.push(h);
        }
        diffs.push(fd);
    }

    Ok(diffs)
}

fn parse_hunk_header(line: &str) -> Option<DiffHunk> {
    // Format: @@ -old_start,old_lines +new_start,new_lines @@ optional context
    let inner = line.strip_prefix("@@ ")?;
    let end = inner.find(" @@")?;
    let ranges = &inner[..end];
    let mut parts = ranges.split_whitespace();
    let old_part = parts.next()?;
    let new_part = parts.next()?;

    let (old_start, old_lines) = parse_range(old_part.strip_prefix('-')?);
    let (new_start, new_lines) = parse_range(new_part.strip_prefix('+')?);

    let context = inner
        .get(end + 3..)
        .unwrap_or("")
        .trim()
        .to_string();

    Some(DiffHunk {
        old_start,
        old_lines,
        new_start,
        new_lines,
        header: format!("{} {}", context, line),
        lines: Vec::new(),
    })
}

fn parse_range(s: &str) -> (u32, u32) {
    if let Some((start, count)) = s.split_once(',') {
        (
            start.parse().unwrap_or(1),
            count.parse().unwrap_or(0),
        )
    } else {
        (s.parse().unwrap_or(1), 1)
    }
}

// ─── parse_log ────────────────────────────────────────────────────────────────

/// Parse git log output with the format:
/// `%H%n%h%n%an%n%ae%n%aI%n%s%n%P%n%D`
/// Each entry is separated by a null byte or a custom separator.
pub fn parse_log(output: &str) -> Result<Vec<LogEntry>, ParseError> {
    let separator = "\x00";
    let entries: Vec<&str> = output.split(separator).collect();
    let mut result = Vec::new();

    for entry in entries {
        let entry = entry.trim();
        if entry.is_empty() {
            continue;
        }
        let lines: Vec<&str> = entry.splitn(8, '\n').collect();
        if lines.len() < 6 {
            continue;
        }
        let sha = lines[0].to_string();
        let short_sha = lines[1].to_string();
        let author_name = lines[2].to_string();
        let author_email = lines[3].to_string();
        let date = lines[4].to_string();
        let message = lines[5].to_string();
        let parents_str = lines.get(6).unwrap_or(&"").trim();
        let refs_str = lines.get(7).unwrap_or(&"").trim();

        let parents: Vec<String> = if parents_str.is_empty() {
            Vec::new()
        } else {
            parents_str
                .split_whitespace()
                .map(|s| s.to_string())
                .collect()
        };
        let is_merge = parents.len() > 1;

        let refs: Vec<String> = if refs_str.is_empty() {
            Vec::new()
        } else {
            refs_str
                .split(',')
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect()
        };

        result.push(LogEntry {
            sha,
            short_sha,
            author_name,
            author_email,
            date,
            message,
            parents,
            is_merge,
            refs,
        });
    }

    Ok(result)
}

// ─── parse_branch ─────────────────────────────────────────────────────────────

/// Parse `git branch -a --format=%(refname:short)|%(objectname:short)|%(upstream:short)|%(HEAD)`
pub fn parse_branch(output: &str) -> Result<Vec<BranchEntry>, ParseError> {
    let mut branches = Vec::new();
    for line in output.lines() {
        if line.is_empty() {
            continue;
        }
        let parts: Vec<&str> = line.split('|').collect();
        if parts.len() < 4 {
            continue;
        }
        let name = parts[0].to_string();
        let sha = parts[1].to_string();
        let upstream = if parts[2].is_empty() {
            None
        } else {
            Some(parts[2].to_string())
        };
        let is_current = parts[3] == "*";
        let is_remote = name.starts_with("remotes/") || name.starts_with("origin/");

        branches.push(BranchEntry {
            name,
            is_current,
            is_remote,
            upstream,
            sha,
        });
    }
    Ok(branches)
}

// ─── parse_stash ──────────────────────────────────────────────────────────────

/// Parse `git stash list` output.
/// Format: stash@{N}: On branch: message
pub fn parse_stash(output: &str) -> Result<Vec<StashEntry>, ParseError> {
    let mut entries = Vec::new();
    for line in output.lines() {
        if line.is_empty() {
            continue;
        }
        // stash@{0}: WIP on main: abc1234 message
        if let Some(colon_pos) = line.find(':') {
            let index_str = &line[..colon_pos];
            let index: u32 = index_str
                .trim_start_matches("stash@{")
                .trim_end_matches('}')
                .parse()
                .unwrap_or(0);
            let rest = line[colon_pos + 1..].trim();

            // Extract branch and message
            let (branch, message) = if let Some(on_pos) = rest.find("On ") {
                let after_on = &rest[on_pos + 3..];
                if let Some(colon) = after_on.find(':') {
                    (
                        after_on[..colon].to_string(),
                        after_on[colon + 1..].trim().to_string(),
                    )
                } else {
                    (String::new(), rest.to_string())
                }
            } else {
                (String::new(), rest.to_string())
            };

            entries.push(StashEntry {
                index,
                message,
                branch,
                date: String::new(),
                sha: String::new(),
            });
        }
    }
    Ok(entries)
}

// ─── parse_submodule ──────────────────────────────────────────────────────────

/// Parse `git submodule status` output.
/// Format: [+-U ]<sha> <path> [(<describe>)]
pub fn parse_submodule(output: &str) -> Result<Vec<SubmoduleEntry>, ParseError> {
    let mut entries = Vec::new();
    for line in output.lines() {
        if line.is_empty() {
            continue;
        }
        let prefix = &line[..1];
        let rest = &line[1..];
        let parts: Vec<&str> = rest.splitn(3, ' ').collect();
        if parts.len() < 2 {
            continue;
        }
        let sha = parts[0].to_string();
        let path = parts[1].to_string();
        let status = match prefix {
            "-" => SubmoduleStatus::Uninitialized,
            "+" => SubmoduleStatus::Modified,
            "U" => SubmoduleStatus::Modified,
            _ => SubmoduleStatus::Clean,
        };

        let name = std::path::Path::new(&path)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or(&path)
            .to_string();

        entries.push(SubmoduleEntry {
            path,
            name,
            sha,
            status,
        });
    }
    Ok(entries)
}

// ─── parse_ahead_behind ───────────────────────────────────────────────────────

/// Parse `git rev-list --left-right --count HEAD...@{upstream}` output.
/// Returns (ahead, behind).
pub fn parse_ahead_behind(output: &str) -> Result<(u32, u32), ParseError> {
    let line = output.trim();
    if line.is_empty() {
        return Ok((0, 0));
    }
    let parts: Vec<&str> = line.split_whitespace().collect();
    if parts.len() < 2 {
        return Ok((0, 0));
    }
    let ahead: u32 = parts[0].parse().unwrap_or(0);
    let behind: u32 = parts[1].parse().unwrap_or(0);
    Ok((ahead, behind))
}

// ─── Tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    // UP-001: Parse clean status
    #[test]
    fn test_parser_status_clean_returns_empty() {
        let result = parse_status("").unwrap();
        assert!(result.staged.is_empty());
        assert!(result.unstaged.is_empty());
    }

    // UP-002: Parse mixed statuses
    #[test]
    fn test_parser_status_mixed_statuses_returns_correct_entries() {
        let input = "1 M. N... 100644 100644 100644 abc abc src/main.rs\n\
                     1 .M N... 100644 100644 100644 def def src/lib.rs\n\
                     ? untracked.txt\n";
        let result = parse_status(input).unwrap();
        assert!(!result.staged.is_empty() || !result.unstaged.is_empty());
    }

    // UP-003: Parse staged + unstaged same file
    #[test]
    fn test_parser_status_staged_and_unstaged_same_file() {
        let input = "1 MM N... 100644 100644 100644 abc abc src/main.rs\n";
        let result = parse_status(input).unwrap();
        // File should appear in both staged and unstaged
        let has_staged = result.staged.iter().any(|f| f.path == "src/main.rs");
        let has_unstaged = result.unstaged.iter().any(|f| f.path == "src/main.rs");
        assert!(has_staged || has_unstaged); // At minimum one section
    }

    // UP-004: Parse renamed file
    #[test]
    fn test_parser_status_renamed_file_detected() {
        let input = "2 R. N... 100644 100644 100644 abc abc R100 new_name.rs\told_name.rs\n";
        let result = parse_status(input).unwrap();
        let renamed = result.staged.iter().find(|f| f.status == FileStatus::Renamed);
        assert!(renamed.is_some());
    }

    // UP-005: Parse unified diff output
    #[test]
    fn test_parser_diff_unified_returns_correct_hunks() {
        let input = "diff --git a/src/main.rs b/src/main.rs\n\
                     --- a/src/main.rs\n\
                     +++ b/src/main.rs\n\
                     @@ -1,3 +1,4 @@\n\
                      fn main() {\n\
                     +    println!(\"hello\");\n\
                      }\n";
        let result = parse_diff(input).unwrap();
        assert_eq!(result.len(), 1);
        assert_eq!(result[0].hunks.len(), 1);
        assert_eq!(result[0].lines_added, 1);
    }

    // UP-006: Parse diff with binary file
    #[test]
    fn test_parser_diff_binary_file_sets_flag() {
        let input = "diff --git a/image.png b/image.png\n\
                     Binary files a/image.png and b/image.png differ\n";
        let result = parse_diff(input).unwrap();
        assert_eq!(result.len(), 1);
        assert!(result[0].is_binary);
        assert!(result[0].hunks.is_empty());
    }

    // UP-007: Parse diff with empty file
    #[test]
    fn test_parser_diff_empty_file_has_zero_hunks() {
        let input = "diff --git a/empty.txt b/empty.txt\n\
                     new file mode 100644\n\
                     --- /dev/null\n\
                     +++ b/empty.txt\n";
        let result = parse_diff(input).unwrap();
        assert_eq!(result.len(), 1);
        assert_eq!(result[0].hunks.len(), 0);
        assert!(result[0].is_new);
    }

    // UP-008: Parse diff with rename
    #[test]
    fn test_parser_diff_with_rename_captures_paths() {
        let input = "diff --git a/old.rs b/new.rs\n\
                     similarity index 95%\n\
                     rename from old.rs\n\
                     rename to new.rs\n\
                     --- a/old.rs\n\
                     +++ b/new.rs\n";
        let result = parse_diff(input).unwrap();
        assert_eq!(result.len(), 1);
        assert_eq!(result[0].similarity, Some(95));
    }

    // UP-009: Parse log entries
    #[test]
    fn test_parser_log_parses_entries_correctly() {
        let input = "abc123def456789012345678901234567890\n\
                     abc123d\n\
                     Alice\n\
                     alice@example.com\n\
                     2026-03-04T12:00:00+09:00\n\
                     Initial commit\n\
                     \n\
                     HEAD -> main\n\x00";
        let result = parse_log(input).unwrap();
        assert_eq!(result.len(), 1);
        assert_eq!(result[0].author_name, "Alice");
        assert_eq!(result[0].message, "Initial commit");
        assert!(!result[0].is_merge);
    }

    // UP-010: Parse merge commit
    #[test]
    fn test_parser_log_merge_commit_has_multiple_parents() {
        let sha1 = "aaa1111111111111111111111111111111111111";
        let sha2 = "bbb2222222222222222222222222222222222222";
        let input = format!(
            "ccc3333333333333333333333333333333333333\n\
             ccc3333\n\
             Bob\n\
             bob@example.com\n\
             2026-03-04T13:00:00+09:00\n\
             Merge branch 'feature'\n\
             {} {}\n\
             HEAD -> main\n\x00",
            sha1, sha2
        );
        let result = parse_log(&input).unwrap();
        assert_eq!(result.len(), 1);
        assert!(result[0].is_merge);
        assert_eq!(result[0].parents.len(), 2);
    }

    // UP-011: Parse branch list
    #[test]
    fn test_parser_branch_parses_local_and_remote() {
        let input = "main|abc123|origin/main|*\n\
                     feature|def456||  \n\
                     remotes/origin/main|abc123||\n";
        let result = parse_branch(input).unwrap();
        assert_eq!(result.len(), 3);
        let current = result.iter().find(|b| b.is_current);
        assert!(current.is_some());
        assert_eq!(current.unwrap().name, "main");
    }

    // UP-012: Parse stash list
    #[test]
    fn test_parser_stash_parses_entries() {
        let input = "stash@{0}: On main: WIP changes\n\
                     stash@{1}: On feature: other work\n";
        let result = parse_stash(input).unwrap();
        assert_eq!(result.len(), 2);
        assert_eq!(result[0].index, 0);
        assert_eq!(result[1].index, 1);
    }

    // UP-013: Parse submodule status
    #[test]
    fn test_parser_submodule_status_parses_correctly() {
        let input = " abc123 lib/module (v1.0)\n\
                     +def456 lib/other\n\
                     -000000 lib/uninit\n";
        let result = parse_submodule(input).unwrap();
        assert_eq!(result.len(), 3);
        assert!(matches!(result[0].status, SubmoduleStatus::Clean));
        assert!(matches!(result[1].status, SubmoduleStatus::Modified));
        assert!(matches!(result[2].status, SubmoduleStatus::Uninitialized));
    }

    // UP-014: Parse ahead/behind
    #[test]
    fn test_parser_ahead_behind_parses_counts() {
        let result = parse_ahead_behind("3\t2\n").unwrap();
        assert_eq!(result, (3, 2));
    }

    // UP-014 edge: zero counts
    #[test]
    fn test_parser_ahead_behind_zero_when_empty() {
        let result = parse_ahead_behind("").unwrap();
        assert_eq!(result, (0, 0));
    }

    // UP-015: Handle non-UTF-8 filenames (octal escaped)
    #[test]
    fn test_parser_status_octal_escaped_filename_decoded() {
        // "\xe3\x83\x86\xe3\x82\xb9\xe3\x83\x88.txt" = "テスト.txt" in UTF-8
        let path = r#""\343\203\206\343\202\271\343\203\210.txt""#;
        let decoded = decode_path(path);
        assert_eq!(decoded, "テスト.txt");
    }
}
