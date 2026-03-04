# GitPilot — Test Plan

**Version 1.0 | March 2026**

Companion document to: GitPilot Software Specification v1.0

-----

## 1. Test Strategy

### 1.1 Objectives

- Verify that all specified features work correctly across supported platforms
- Ensure the application remains stable under edge cases and error conditions
- Validate that non-functional requirements (performance, memory, binary size) are met
- Confirm that git CLI integration produces correct results for all supported git operations

### 1.2 Test Levels

The test strategy is organized into four levels, each with a distinct scope and tooling approach.

|Level      |Scope                                     |Tools                                                   |Automation               |
|-----------|------------------------------------------|--------------------------------------------------------|-------------------------|
|Unit       |Individual functions, parsers, state logic|Rust: `cargo test` / Frontend: Vitest                   |Fully automated, CI gated|
|Integration|Backend ↔ git CLI, Frontend ↔ Backend IPC |Rust: `cargo test` with temp repos / Vitest + Tauri mock|Fully automated, CI gated|
|Component  |Individual React panels in isolation      |Vitest + React Testing Library                          |Automated, CI gated      |
|E2E        |Full application workflows across panels  |Playwright or WebdriverIO (Tauri driver)                |Automated, nightly CI    |

### 1.3 Test Environment

**Primary development and test platform:** Windows 11 (x64)

**CI cross-platform matrix:**

- Windows 11 (x64)
- macOS 14 (Apple Silicon)
- Ubuntu 24.04 (x64)

**Git versions to test against:** 2.30 (minimum supported), latest stable

### 1.4 Test Data

A set of reusable test repositories is maintained as fixtures:

|Fixture         |Description                                                      |
|----------------|-----------------------------------------------------------------|
|`repo-clean`    |Clean working tree, multiple branches, tags                      |
|`repo-dirty`    |Mixed staged/unstaged/untracked files with various statuses      |
|`repo-conflict` |Pre-configured merge conflict state (multiple conflicted files)  |
|`repo-large`    |100,000+ commits, 5,000+ files for performance testing           |
|`repo-submodule`|Repository with initialized and uninitialized submodules         |
|`repo-stash`    |Multiple stash entries with different options (untracked, staged)|
|`repo-binary`   |Contains binary files (images, compiled objects) in changeset    |
|`repo-unicode`  |Files and directories with non-ASCII names (CJK, emoji, accents) |
|`repo-rename`   |Files that have been renamed/moved with content changes          |

These fixtures are created programmatically by a setup script (`tests/fixtures/create_fixtures.sh`) and can be regenerated at any time.

-----

## 2. Unit Tests

### 2.1 Backend (Rust)

#### 2.1.1 `git::parser` Module

|Test ID|Target              |Description                      |Input                                          |Expected Result                                  |
|-------|--------------------|---------------------------------|-----------------------------------------------|-------------------------------------------------|
|UP-001 |`parse_status`      |Parse clean status               |`git status --porcelain=v2` empty output       |Empty file list                                  |
|UP-002 |`parse_status`      |Parse mixed statuses             |Porcelain output with M, A, D, R, ?, !!        |Correct status enum for each file                |
|UP-003 |`parse_status`      |Parse staged + unstaged same file|File with both index and worktree changes      |File appears in both sections with correct status|
|UP-004 |`parse_status`      |Parse renamed file               |Porcelain v2 rename entry with similarity score|Rename detected, old/new paths captured          |
|UP-005 |`parse_diff`        |Parse unified diff output        |Standard `git diff` output                     |Correct hunks, line numbers, add/delete counts   |
|UP-006 |`parse_diff`        |Parse diff with binary file      |Diff output containing “Binary files differ”   |Binary flag set, no hunk data                    |
|UP-007 |`parse_diff`        |Parse diff with empty file       |Diff for newly created empty file              |Valid diff with zero hunks                       |
|UP-008 |`parse_diff`        |Parse diff with rename           |Diff with rename header                        |Old/new path and similarity percentage captured  |
|UP-009 |`parse_log`         |Parse log entries                |`git log --format=...` output                  |Correct SHA, author, date, message, parent refs  |
|UP-010 |`parse_log`         |Parse merge commit               |Log entry with multiple parents                |Merge flag set, all parent SHAs captured         |
|UP-011 |`parse_branch`      |Parse branch list                |`git branch -a --format=...` output            |Local/remote branches, current branch marked     |
|UP-012 |`parse_stash`       |Parse stash list                 |`git stash list` output                        |Stash index, message, branch, date extracted     |
|UP-013 |`parse_submodule`   |Parse submodule status           |`git submodule status` output                  |Path, commit SHA, status prefix (+, -, U)        |
|UP-014 |`parse_ahead_behind`|Parse upstream tracking          |`git rev-list --left-right --count` output     |Correct ahead/behind counts                      |
|UP-015 |`parse_status`      |Handle non-UTF-8 filenames       |Porcelain output with quoted octal escapes     |Filenames decoded correctly                      |

#### 2.1.2 `git::commands` Module

|Test ID|Target         |Description                                 |Verification                               |
|-------|---------------|--------------------------------------------|-------------------------------------------|
|UC-001 |`stage_files`  |Stage single file                           |`git status` confirms file is staged       |
|UC-002 |`stage_files`  |Stage multiple files                        |All specified files appear in index        |
|UC-003 |`unstage_files`|Unstage single file                         |File moves from staged to unstaged         |
|UC-004 |`stage_hunk`   |Stage specific hunk via `git apply --cached`|Only the targeted hunk is staged           |
|UC-005 |`stage_lines`  |Stage specific lines                        |Partial hunk staging produces correct index|
|UC-006 |`discard_hunk` |Discard specific hunk                       |Working tree reverts the targeted hunk only|
|UC-007 |`commit`       |Commit with message                         |New commit created with correct message    |
|UC-008 |`commit_amend` |Amend previous commit                       |HEAD commit updated, no new commit         |
|UC-009 |`create_branch`|Create and switch branch                    |New branch created at HEAD, HEAD updated   |
|UC-010 |`delete_branch`|Delete merged branch                        |Branch ref removed                         |
|UC-011 |`stash_save`   |Stash with message                          |New stash entry, working tree clean        |
|UC-012 |`stash_pop`    |Pop stash                                   |Stash removed, changes restored            |
|UC-013 |`stash_apply`  |Apply stash                                 |Stash preserved, changes restored          |
|UC-014 |`fetch_all`    |Fetch from all remotes                      |Remote refs updated                        |
|UC-015 |`get_diff`     |Diff of staged file                         |Correct diff output for index vs HEAD      |
|UC-016 |`get_diff`     |Diff of unstaged file                       |Correct diff output for worktree vs index  |

#### 2.1.3 `config` Module

|Test ID|Description                                     |Verification                           |
|-------|------------------------------------------------|---------------------------------------|
|CF-001 |Load default settings when no config file exists|All settings match defaults from spec  |
|CF-002 |Save and reload settings                        |Round-trip preserves all fields        |
|CF-003 |Handle corrupted/invalid config JSON            |Falls back to defaults, logs warning   |
|CF-004 |Migrate config from older version               |Missing new fields filled with defaults|

### 2.2 Frontend (TypeScript)

#### 2.2.1 Zustand Stores

|Test ID|Store        |Description                                             |Verification                                 |
|-------|-------------|--------------------------------------------------------|---------------------------------------------|
|FS-001 |`gitStore`   |Set file list updates staged/unstaged arrays            |Correct categorization by status             |
|FS-002 |`gitStore`   |Select file updates selectedFile and triggers diff fetch|State change + IPC call                      |
|FS-003 |`gitStore`   |Clear selection when switching repos                    |selectedFile is null after repo change       |
|FS-004 |`uiStore`    |Toggle theme persists preference                        |Theme state and CSS class updated            |
|FS-005 |`uiStore`    |Toggle diff mode                                        |diffMode toggles between unified/side-by-side|
|FS-006 |`layoutStore`|Save/restore layout model                               |FlexLayout JSON round-trips correctly        |

#### 2.2.2 Utility Functions

|Test ID|Function           |Description                                            |
|-------|-------------------|-------------------------------------------------------|
|FU-001 |`branchColor()`    |Same branch name always produces the same color        |
|FU-002 |`branchColor()`    |Different branch names produce visually distinct colors|
|FU-003 |`formatDate()`     |Relative mode shows “2 hours ago” style strings        |
|FU-004 |`formatDate()`     |Absolute mode shows ISO-format dates                   |
|FU-005 |`truncateSHA()`    |Returns first 7 characters of full SHA                 |
|FU-006 |`commitMsgLength()`|Warns when first line exceeds 72 chars                 |

-----

## 3. Integration Tests

### 3.1 Backend ↔ Git CLI

These tests operate on real temporary git repositories created by fixture scripts.

|Test ID|Scenario               |Steps                                                              |Expected                                                    |
|-------|-----------------------|-------------------------------------------------------------------|------------------------------------------------------------|
|IG-001 |Full stage-commit cycle|Create file → stage → commit → verify log                          |New commit in log with correct message and file             |
|IG-002 |Partial hunk staging   |Modify file with 2 hunks → stage hunk 1 only → commit              |Commit contains only hunk 1 changes; hunk 2 remains unstaged|
|IG-003 |Merge with conflict    |Merge divergent branches → detect conflicts → list conflicted files|Conflict state correctly reported                           |
|IG-004 |Conflict resolution    |Resolve conflict by writing file → stage → commit                  |Clean merge commit, no conflict markers                     |
|IG-005 |Stash round-trip       |Stash → verify clean tree → pop → verify restored                  |Working tree matches pre-stash state                        |
|IG-006 |Branch operations      |Create → switch → commit → switch back → delete                    |Branch lifecycle completes without error                    |
|IG-007 |Submodule status       |Init submodule → check status → modify → check status              |Status transitions correctly                                |
|IG-008 |Large repo log         |Load `repo-large` → request first 100 log entries                  |Returns within 500 ms, correct data                         |
|IG-009 |Unicode filenames      |Stage/commit files with CJK names                                  |Files handled correctly end-to-end                          |
|IG-010 |Binary file diff       |View diff of a modified PNG                                        |Binary flag detected, no crash                              |
|IG-011 |Rename detection       |Rename file + modify → view diff                                   |Rename shown with similarity %, combined diff               |
|IG-012 |Concurrent file watcher|Modify file externally during status query                         |File watcher detects change, status refreshes               |
|IG-013 |git not in PATH        |Remove git from PATH → attempt any operation                       |Graceful error message, no crash                            |
|IG-014 |Non-repo directory     |Open a non-git directory                                           |Clear error message, UI remains functional                  |
|IG-015 |Shallow clone repo     |Open a shallow clone → view log                                    |Log displays available commits, no error                    |

### 3.2 Frontend ↔ Backend IPC

|Test ID|Scenario                                   |Verification                              |
|-------|-------------------------------------------|------------------------------------------|
|II-001 |Invoke `get_status` and verify store update|File list panel reflects correct state    |
|II-002 |Invoke `get_diff` for selected file        |Diff view renders correct content         |
|II-003 |File watcher event triggers auto-refresh   |Store updates without user interaction    |
|II-004 |IPC error handling (backend returns error) |Error toast displayed, UI remains usable  |
|II-005 |Rapid successive IPC calls (debounce)      |No duplicate requests, final state correct|

-----

## 4. Component Tests (React Panels)

Each panel is tested in isolation using React Testing Library with mocked Zustand stores and IPC.

### 4.1 File List Panel

|Test ID|Scenario                               |Verification                                             |
|-------|---------------------------------------|---------------------------------------------------------|
|CF-001 |Render with mixed staged/unstaged files|Both sections display correct file count and status icons|
|CF-002 |Click checkbox to stage a file         |`stage_files` IPC called with correct path               |
|CF-003 |Click checkbox to unstage a file       |`unstage_files` IPC called with correct path             |
|CF-004 |Click file to select                   |`selectedFile` store updated, Diff View notified         |
|CF-005 |Filter input narrows file list         |Only matching files visible                              |
|CF-006 |Empty state (no changes)               |“No changes” message displayed                           |
|CF-007 |Context menu: Discard changes          |Confirmation dialog appears before action                |
|CF-008 |Bulk stage via header checkbox         |All unstaged files staged                                |

### 4.2 Diff View Panel

|Test ID|Scenario                                  |Verification                                            |
|-------|------------------------------------------|--------------------------------------------------------|
|CD-001 |Render unified diff                       |Correct line numbers, additions (green), deletions (red)|
|CD-002 |Render side-by-side diff                  |Two columns with synchronized scroll position           |
|CD-003 |Toggle between unified and side-by-side   |Mode switches, content preserved                        |
|CD-004 |Click “Stage Hunk” button                 |`stage_hunk` IPC called with correct hunk data          |
|CD-005 |Select lines → right-click → “Stage Lines”|`stage_lines` IPC called with line range                |
|CD-006 |Click “Discard Hunk”                      |Confirmation dialog shown before `discard_hunk` call    |
|CD-007 |Large diff with context folding           |Collapsed regions can be expanded                       |
|CD-008 |Empty diff (new empty file)               |Panel shows “Empty file” indicator, no crash            |
|CD-009 |Binary file selected                      |“Binary file” message, no diff rendered                 |

### 4.3 Commit Log Panel

|Test ID|Scenario                                 |Verification                                                       |
|-------|-----------------------------------------|-------------------------------------------------------------------|
|CL-001 |Render log entries with virtual scrolling|Only visible rows rendered in DOM                                  |
|CL-002 |Click commit to select                   |Diff View shows that commit’s changes                              |
|CL-003 |Search by commit message                 |List filtered to matching entries                                  |
|CL-004 |Search by author                         |List filtered to matching author                                   |
|CL-005 |Branch/tag badges render correctly       |Labels shown inline with correct colors                            |
|CL-006 |Right-click context menu                 |All options present: cherry-pick, revert, create branch, tag, reset|
|CL-007 |Click SHA to copy                        |Full SHA copied to clipboard                                       |

### 4.4 Commit Input Panel

|Test ID|Scenario                                   |Verification                                  |
|-------|-------------------------------------------|----------------------------------------------|
|CI-001 |Commit button disabled when no staged files|Button is disabled                            |
|CI-002 |Commit button disabled when message empty  |Button is disabled                            |
|CI-003 |Character count warns at 72 chars          |Warning indicator appears when first line > 72|
|CI-004 |Amend checkbox loads previous message      |Text area populated with HEAD commit message  |
|CI-005 |Successful commit clears message           |Text area empty after commit                  |

### 4.5 Conflict Resolver Panel

|Test ID|Scenario                                    |Verification                                |
|-------|--------------------------------------------|--------------------------------------------|
|CR-001 |3-way view renders ours/center/theirs       |Three panes with correct content            |
|CR-002 |“Accept Current” on a conflict              |Center pane updated with ours content       |
|CR-003 |“Accept Incoming” on a conflict             |Center pane updated with theirs content     |
|CR-004 |“Accept Both” on a conflict                 |Center pane shows both versions concatenated|
|CR-005 |Manual edit in center pane                  |Edits preserved in merge result             |
|CR-006 |Navigate Previous/Next conflict             |View scrolls to correct conflict region     |
|CR-007 |“Mark as Resolved” stages the file          |File moves from conflicted to staged        |
|CR-008 |Conflict count updates as conflicts resolved|Header badge decrements correctly           |

### 4.6 Stash Panel

|Test ID|Scenario                      |Verification                               |
|-------|------------------------------|-------------------------------------------|
|CS-001 |Render stash list             |Entries show message, date, branch         |
|CS-002 |Click Apply                   |`stash_apply` called, changes restored     |
|CS-003 |Click Pop                     |`stash_pop` called, entry removed from list|
|CS-004 |Click Drop                    |Confirmation dialog, then entry removed    |
|CS-005 |Click stash entry to view diff|Diff View shows stash contents             |
|CS-006 |Empty state                   |“No stashes” message displayed             |

### 4.7 Submodule Panel

|Test ID|Scenario                       |Verification                             |
|-------|-------------------------------|-----------------------------------------|
|SM-001 |Render submodule list          |Name, path, commit, status shown         |
|SM-002 |Status indicator: clean        |Green indicator                          |
|SM-003 |Status indicator: modified     |Amber indicator                          |
|SM-004 |Status indicator: uninitialized|Grey indicator with init action available|
|SM-005 |Click “Open submodule”         |Submodule opened as new repo context     |
|SM-006 |No submodules                  |“No submodules” message displayed        |

-----

## 5. End-to-End Tests

### 5.1 Core Workflows

|Test ID|Workflow           |Steps                                                             |Verification                                   |
|-------|-------------------|------------------------------------------------------------------|-----------------------------------------------|
|E2E-001|Open repository    |Launch app → File > Open → select repo                            |Toolbar shows branch, File List populated      |
|E2E-002|Drag-and-drop open |Drag folder onto window                                           |Same as E2E-001                                |
|E2E-003|Stage & commit     |Modify file → select in File List → stage → write message → commit|New commit in log, working tree clean          |
|E2E-004|Hunk staging       |Modify file with 3 hunks → stage hunk 2 only → commit             |Only hunk 2 in commit diff                     |
|E2E-005|Line staging       |Modify 5 lines → select 2 lines → stage selected → commit         |Only 2 lines in commit diff                    |
|E2E-006|Discard changes    |Modify file → right-click → Discard → confirm                     |File reverted to HEAD                          |
|E2E-007|Conflict resolution|Trigger merge conflict → resolve in Conflict Resolver → commit    |Clean merge commit                             |
|E2E-008|Stash & restore    |Make changes → Quick Stash → verify clean → Pop → verify restored |Round-trip preserves all changes               |
|E2E-009|Branch switch      |Create branch → make commit → switch back to main                 |Correct branch in toolbar, file content matches|
|E2E-010|Push & fetch       |Commit → Push → verify remote → Fetch in new clone                |Round-trip through remote works                |
|E2E-011|Theme toggle       |Toggle theme via toolbar and via Ctrl+Shift+T                     |All panels update consistently                 |

### 5.2 Layout System

|Test ID|Scenario                  |Steps                                                        |Verification                        |
|-------|--------------------------|-------------------------------------------------------------|------------------------------------|
|E2E-L01|Drag panel to new position|Drag File List panel to right side                           |Panel docks at new position         |
|E2E-L02|Resize panels             |Drag splitter between File List and Diff View                |Both panels resize proportionally   |
|E2E-L03|Tab panels                |Drag Branch Graph onto Commit Log                            |Panels become tabs in same area     |
|E2E-L04|Close and reopen panel    |Close Stash panel → View menu → reopen                       |Panel appears at default position   |
|E2E-L05|Layout persistence        |Rearrange layout → close app → reopen                        |Layout matches pre-close state      |
|E2E-L06|Reset to default          |Rearrange → Reset to Default                                 |All panels back to default positions|
|E2E-L07|Save/load named preset    |Save layout as “Code Review” → rearrange → load “Code Review”|Layout restored to saved state      |
|E2E-L08|Minimize/restore panel    |Minimize File List → restore from sidebar                    |Panel restored to previous size     |

### 5.3 Keyboard Shortcuts

|Test ID|Shortcut      |Verification                                   |
|-------|--------------|-----------------------------------------------|
|E2E-K01|`Ctrl+O`      |Open repository dialog appears                 |
|E2E-K02|`Ctrl+Enter`  |Commit executed (with staged files and message)|
|E2E-K03|`Ctrl+S`      |Selected file staged                           |
|E2E-K04|`Ctrl+Shift+S`|Selected file unstaged                         |
|E2E-K05|`Ctrl+D`      |Diff mode toggles                              |
|E2E-K06|`Ctrl+K`      |Quick stash executed                           |
|E2E-K07|`F7` / `F8`   |Navigate conflicts                             |
|E2E-K08|`Ctrl+1..9`   |Correct panel focused                          |
|E2E-K09|`Ctrl+Shift+R`|Layout reset to default                        |

-----

## 6. Cross-Platform Tests

These tests verify platform-specific behavior and must pass on all three target platforms.

|Test ID|Scenario             |Platform-Specific Concern                                            |
|-------|---------------------|---------------------------------------------------------------------|
|XP-001 |Application launch   |Windows: WebView2 availability. macOS: Gatekeeper. Linux: WebKitGTK. |
|XP-002 |File path handling   |Windows backslashes vs POSIX forward slashes                         |
|XP-003 |Git binary detection |PATH resolution differences across platforms                         |
|XP-004 |File system watcher  |inotify (Linux) vs FSEvents (macOS) vs ReadDirectoryChanges (Windows)|
|XP-005 |Keyboard shortcuts   |Ctrl vs Cmd on macOS                                                 |
|XP-006 |Native file dialog   |Open directory dialog uses native OS dialog                          |
|XP-007 |Drag-and-drop from OS|Drop folder from Explorer / Finder / Nautilus                        |
|XP-008 |Config file location |Config stored relative to binary on all platforms                    |
|XP-009 |Line ending handling |CRLF (Windows) vs LF (Linux/macOS) in diffs                          |
|XP-010 |High DPI rendering   |Panels, fonts, and diff view render crisply at 150%, 200% scaling    |

-----

## 7. Performance Tests

Performance tests are automated and run nightly against `repo-large`.

|Test ID|Metric                             |Target     |Measurement Method                             |
|-------|-----------------------------------|-----------|-----------------------------------------------|
|PF-001 |Cold startup to interactive        |< 2 seconds|Timer from process start to first IPC response |
|PF-002 |Repository open (repo-large)       |< 3 seconds|Timer from open action to File List populated  |
|PF-003 |Diff render (10,000-line file)     |< 500 ms   |Timer from file select to diff fully painted   |
|PF-004 |Commit log scroll (100k commits)   |60 fps     |Frame rate measurement during scroll           |
|PF-005 |Memory at idle                     |< 150 MB   |Process memory after launch with no repo       |
|PF-006 |Memory with large repo             |< 300 MB   |Process memory with repo-large open, log loaded|
|PF-007 |File watcher latency               |< 200 ms   |Timer from external file write to UI refresh   |
|PF-008 |Stage 500 files at once            |< 1 second |Timer from bulk stage action to completion     |
|PF-009 |Branch graph render (100+ branches)|< 1 second |Timer from tab switch to graph fully painted   |
|PF-010 |Binary size (compressed)           |< 15 MB    |Measure release build artifact                 |

-----

## 8. Error Handling & Edge Cases

|Test ID|Scenario                                          |Expected Behavior                                                 |
|-------|--------------------------------------------------|------------------------------------------------------------------|
|EH-001 |git not installed                                 |Error dialog: “git not found in PATH. Please install git 2.30+.”  |
|EH-002 |git version too old (< 2.30)                      |Warning dialog with version requirement                           |
|EH-003 |Open non-git directory                            |Error toast: “Not a git repository.” UI remains functional.       |
|EH-004 |Repository on network drive (slow I/O)            |Operations complete with progress indicator; no UI freeze         |
|EH-005 |Loss of network during push/fetch                 |Error message with retry option                                   |
|EH-006 |Corrupted git repository                          |Error displayed from git stderr; no crash                         |
|EH-007 |Read-only file system                             |Commit fails gracefully with descriptive message                  |
|EH-008 |Extremely long file paths (> 260 chars on Windows)|Handled via long path prefix (\\?\) or error message              |
|EH-009 |Repository with no commits (empty repo)           |File List shows untracked files; Commit Log shows empty state     |
|EH-010 |Detached HEAD state                               |Toolbar shows commit SHA instead of branch name; warning indicator|
|EH-011 |Config file locked by another process             |Falls back to defaults; logs warning                              |
|EH-012 |Disk full during commit                           |git error propagated; no data loss                                |
|EH-013 |Concurrent git operations (user + auto-fetch)     |Queueing or locking prevents conflicting operations               |
|EH-014 |Repository deleted while open                     |File watcher detects removal; error state shown                   |
|EH-015 |Binary file opened in diff view                   |“Binary file” indicator shown; no attempt to render               |

-----

## 9. Security Considerations

|Test ID|Scenario                            |Verification                                                    |
|-------|------------------------------------|----------------------------------------------------------------|
|SC-001 |Command injection via branch name   |Special characters in branch names are properly escaped         |
|SC-002 |Command injection via file path     |Paths with spaces, quotes, backticks handled safely             |
|SC-003 |Command injection via commit message|Message passed as stdin, not as shell argument                  |
|SC-004 |Malicious repository (crafted .git) |Application does not execute arbitrary commands from repo config|
|SC-005 |Config file with injected values    |JSON parsing rejects invalid types; no eval of strings          |

-----

## 10. Accessibility Tests

|Test ID|Scenario                    |Verification                                                     |
|-------|----------------------------|-----------------------------------------------------------------|
|AC-001 |Full keyboard navigation    |All panels, buttons, and inputs reachable via Tab/Arrow keys     |
|AC-002 |Screen reader compatibility |Panels and controls have appropriate ARIA labels                 |
|AC-003 |Color contrast (Light theme)|All text meets WCAG 2.1 AA contrast ratio (4.5:1)                |
|AC-004 |Color contrast (Dark theme) |Same as AC-003 for dark theme                                    |
|AC-005 |Diff colors distinguishable |Addition/deletion distinguishable without color (via +/- markers)|
|AC-006 |Focus indicator visible     |Focused elements have clear visible outline in both themes       |
|AC-007 |Reduced motion              |Animations respect `prefers-reduced-motion` OS setting           |

-----

## 11. CI/CD Integration

### 11.1 Pipeline Structure

```
┌─────────────┐    ┌──────────────┐    ┌───────────────┐    ┌──────────────┐
│   Lint &     │ →  │  Unit Tests  │ →  │  Integration  │ →  │   Build &    │
│  Type Check  │    │  (all plat.) │    │    Tests      │    │   Package    │
└─────────────┘    └──────────────┘    └───────────────┘    └──────────────┘
                                                                   │
                                              ┌────────────────────┤
                                              ▼                    ▼
                                       ┌────────────┐      ┌────────────┐
                                       │  E2E Tests │      │ Perf Tests │
                                       │  (nightly) │      │  (nightly) │
                                       └────────────┘      └────────────┘
```

### 11.2 Triggers

|Trigger         |Tests Run                                     |
|----------------|----------------------------------------------|
|Pull request    |Lint, Type Check, Unit, Integration, Component|
|Merge to main   |All above + Build & Package                   |
|Nightly schedule|All above + E2E + Performance                 |
|Release tag     |All above + Cross-platform E2E + Signing      |

### 11.3 Quality Gates

- All unit/integration/component tests pass (zero failures)
- Code coverage > 80% for backend, > 70% for frontend
- No new Clippy warnings (Rust) or ESLint errors (TypeScript)
- Performance tests within defined thresholds
- Binary size within limit

-----

## 12. Test Naming Convention

All test functions follow a consistent naming pattern:

```
test_<module>_<scenario>_<expected>
```

Examples:

- `test_parser_status_with_renames_detects_rename_pairs`
- `test_commands_stage_hunk_applies_only_target_hunk`
- `test_config_load_corrupted_falls_back_to_defaults`

Frontend tests use `describe`/`it` blocks:

```typescript
describe('FileListPanel', () => {
  it('should stage file when checkbox clicked', () => { ... });
  it('should show empty state when no changes', () => { ... });
});
```
