# GitPilot — Software Specification

**Portable Git GUI Client**

Version 1.0 | March 2026

-----

## 1. Overview

### 1.1 Product Summary

GitPilot is a portable, cross-platform Git GUI client that provides all essential Git operations in a single, customizable window. It is designed for developers who value clear diff visualization, effortless staging workflows, and intuitive conflict resolution.

### 1.2 Design Principles

- **Diff-first design:** The diff view is the visual centerpiece. All other panels support it.
- **Single-window workflow:** Every operation is accessible without leaving the main window.
- **Customizable layout:** All panels are freely draggable, resizable, and dockable to match individual workflows.
- **Zero installation:** Distributed as a portable binary. No installer required.
- **Minimal dependencies:** Relies only on the system-installed git CLI.

### 1.3 Target Users

Software developers who use Git daily and want a lightweight, visual tool that reduces friction in staging, diffing, and conflict resolution workflows. Assumed to have git CLI already installed.

-----

## 2. Technology Stack

|Component       |Technology                     |Rationale                                                      |
|----------------|-------------------------------|---------------------------------------------------------------|
|Runtime         |Tauri v2                       |Native performance, small binary (~5 MB), portable distribution|
|Backend         |Rust                           |Tauri backend language; handles git CLI orchestration, file I/O|
|Frontend        |React 18 + TypeScript          |Rich ecosystem; strong docking library support                 |
|Docking UI      |FlexLayout                     |Mature drag-and-drop docking panel system for React            |
|Diff Engine     |diff2html                      |Proven diff rendering with unified/side-by-side modes          |
|Git Integration |git CLI (via Tauri Command API)|Simple, reliable, no native binding needed                     |
|Build Tool      |Vite                           |Fast dev builds, optimized production output                   |
|State Management|Zustand                        |Lightweight, minimal boilerplate                               |

### 2.1 Supported Platforms

- Windows 10/11 (x64) — primary development target
- macOS 12+ (x64, Apple Silicon)
- Linux (x64, major distributions: Ubuntu, Fedora, Arch)

### 2.2 Prerequisites

- `git` 2.30+ installed and available in PATH
- No other runtime dependencies (WebView2 is bundled on Windows via Tauri)

-----

## 3. Architecture

### 3.1 High-Level Architecture

The application follows a strict frontend-backend separation via Tauri’s IPC (invoke) mechanism.

```
[React Frontend]  ← IPC (invoke/events) →  [Rust Backend]  →  [git CLI]
```

- **Frontend (WebView):** UI rendering, panel layout management, user interaction
- **Backend (Rust):** Git command execution, output parsing, file system operations, configuration persistence
- **IPC layer:** Typed command interface with serialized JSON payloads

### 3.2 Backend Module Structure

|Module         |Responsibility                                                          |
|---------------|------------------------------------------------------------------------|
|`git::commands`|Wraps git CLI calls (status, diff, log, branch, merge, stash, etc.)     |
|`git::parser`  |Parses git output into structured data (diff hunks, log entries, status)|
|`git::watcher` |Monitors working directory for file changes via `notify` crate          |
|`config`       |Reads/writes user preferences and layout state (JSON config file)       |
|`ipc`          |Defines Tauri command handlers exposed to the frontend                  |

### 3.3 Frontend Module Structure

|Module   |Responsibility                                                   |
|---------|-----------------------------------------------------------------|
|`panels/`|Individual panel components (FileList, DiffView, CommitLog, etc.)|
|`layout/`|FlexLayout integration, panel registration, layout serialization |
|`store/` |Zustand stores for git state, UI state, and user preferences     |
|`hooks/` |Custom hooks for git operations (useGitStatus, useGitDiff, etc.) |
|`theme/` |Light/Dark theme definitions and CSS custom properties           |
|`ipc/`   |Typed wrappers around Tauri invoke calls                         |

### 3.4 Data Flow

1. User interacts with a panel (e.g., selects a file in FileList)
1. Panel dispatches action to Zustand store
1. Store triggers Tauri invoke call to Rust backend
1. Backend executes git CLI command, parses output
1. Parsed result returned to frontend via IPC
1. Store updates, React re-renders affected panels

Additionally, the file watcher in the backend emits events when the working directory changes, triggering automatic status refresh without user action.

-----

## 4. UI Layout System

### 4.1 Docking Panel System

The UI is built on FlexLayout, a React-based docking layout manager. Users can freely drag panels to any position, resize them by dragging borders, and tab panels together. The layout state is serialized to a JSON config file and restored on startup.

**Panel Behaviors:**

- **Drag & Drop:** Any panel can be dragged to a new position (left, right, top, bottom, or as a tab)
- **Resize:** All splitter bars between panels are draggable
- **Tabbing:** Panels can be stacked as tabs within the same area
- **Minimize/Restore:** Panels can be collapsed to a sidebar strip
- **Close/Reopen:** Panels can be closed and reopened from the View menu

**Layout Persistence:**

- Layout is auto-saved on every change to a local JSON config file
- Config location: `<app_dir>/config/layout.json`
- A “Reset to Default” option restores the factory layout
- Multiple layout presets can be saved and named by the user

### 4.2 Default Layout

The default layout arranges panels for a diff-centric workflow:

```
┌────────────────────────────────────────────────────────────────┐
│ Toolbar: [Branch] [Fetch] [Pull] [Push]  [Repo Path]          │
├────────────────┬───────────────────────────────────────────────┤
│  File List     │  Diff View                                   │
│  ┌───────────┐ │  (unified / side-by-side)                    │
│  │ Staged    │ │                                              │
│  ├───────────┤ │  Hunk / line-level staging controls          │
│  │ Unstaged  │ │                                              │
│  └───────────┘ │                                              │
├────────────────┼───────────────────────────────────────────────┤
│ Commit Input   │  Commit Log / Branch Graph [tabs]            │
└────────────────┴───────────────────────────────────────────────┘
```

-----

## 5. Panel Specifications

### 5.1 Toolbar (Fixed)

The toolbar is a fixed bar at the top of the window and is not part of the docking system.

|Element         |Type                    |Behavior                                                                          |
|----------------|------------------------|----------------------------------------------------------------------------------|
|Repository Path |Breadcrumb + Open button|Shows current repo path. Click to open a different repo.                          |
|Branch Selector |Dropdown                |Shows current branch. Select to switch. Shows recent branches first.              |
|Fetch           |Button                  |Runs `git fetch --all`. Shows progress indicator.                                 |
|Pull            |Button + dropdown       |Default: `git pull`. Dropdown: `pull --rebase`, `pull --ff-only`.                 |
|Push            |Button + dropdown       |Default: `git push`. Dropdown: `push --force-with-lease`, push to specific remote.|
|Remote Indicator|Badge                   |Shows ahead/behind count relative to upstream.                                    |

### 5.2 File List Panel

Displays the working directory status, split into Staged and Unstaged sections.

**Features:**

- Two collapsible sections: Staged (index) and Unstaged (working tree)
- File icons indicate status: modified (M), added (A), deleted (D), renamed (R), untracked (?)
- Color-coded status badges matching standard git conventions
- **Stage/Unstage actions:** Click checkbox to stage/unstage individual files; bulk actions via header checkboxes
- **Context menu:** Discard changes, open in editor, copy path, add to .gitignore
- File count badges on section headers
- Filter/search input to quickly find files in large changesets

**Interactions with Diff View:**

- Clicking a file opens its diff in the Diff View panel
- Double-click opens the file in the system default editor
- Drag file from Unstaged to Staged section to stage (and vice versa)

### 5.3 Diff View Panel

The primary panel. Renders file diffs with syntax highlighting.

**Display Modes:**

- **Unified diff:** Single column, additions/deletions inline (default)
- **Side-by-side diff:** Two columns, old vs new, with synchronized scrolling
- Toggle between modes via toolbar button within the panel

**Staging Controls (within Diff View):**

- **Hunk staging:** Stage/unstage button on each diff hunk header
- **Line staging:** Select individual lines, right-click to stage/unstage selected lines
- **Discard hunk:** Discard button on each hunk (with confirmation dialog)

**Visual Features:**

- Syntax highlighting via a lightweight highlighter (Prism.js or Shiki)
- Line numbers for both old and new content
- Diff statistics summary (lines added/removed) in panel header
- Collapsible unchanged regions (context folding)
- Minimap/scrollbar marker showing diff hunk positions

### 5.4 Commit Log Panel

Shows the commit history as a scrollable list with virtual scrolling for large repositories.

**Columns:** Graph (branch/merge lines), Commit message (first line), Author, Date (relative or absolute, user-configurable), SHA (abbreviated, click to copy full hash)

**Features:**

- Virtual scrolling for performance (renders only visible rows)
- Search/filter by message, author, file path, or date range
- Clicking a commit shows its diff in the Diff View panel
- Right-click context menu: cherry-pick, revert, create branch, create tag, reset to here
- Branch/tag labels shown as colored badges inline

### 5.5 Branch Graph Panel

A visual representation of branch topology rendered on an HTML5 Canvas.

**Features:**

- SVG or Canvas-rendered commit graph with colored branch lanes
- Merge commits shown with connecting lines
- Branch labels and HEAD indicator
- Click a commit node to select it (syncs with Commit Log and Diff View)
- Horizontal and vertical scrolling with zoom
- Option to show/hide remote branches

### 5.6 Commit Input Panel

A compact panel for composing and executing commits.

**Elements:**

- Multiline text area for commit message
- Character count indicator for first line (warns at 72 chars)
- Commit button (disabled when no staged files or empty message)
- Amend checkbox to amend the previous commit
- Sign-off checkbox (appends Signed-off-by line)
- Commit message templates (configurable)

### 5.7 Conflict Resolver Panel

Appears automatically when merge conflicts are detected. Replaces or tabs alongside the Diff View.

**3-Way Merge View:**

- **Left:** Current branch (ours)
- **Center:** Merge result (editable)
- **Right:** Incoming branch (theirs)

**Conflict Resolution Tools:**

- Accept Current / Accept Incoming / Accept Both buttons per conflict region
- Manual editing in the center panel
- Navigation buttons: Previous/Next conflict
- Conflict count indicator in panel header
- Mark as Resolved button (stages the file)

### 5.8 Stash Panel

Manages git stash entries.

**Features:**

- List of stash entries with message, date, and branch info
- Quick Stash button in toolbar (stashes all with auto-generated message)
- Stash with options: include untracked files, keep staged changes
- Apply / Pop / Drop actions per stash entry
- View stash diff (shows in Diff View panel)

### 5.9 Submodule Panel

Displays and manages git submodules.

**Features:**

- List of submodules with name, path, current commit, and branch
- Status indicator: clean, modified, uninitialized
- Actions: init, update, sync, deinit
- **Open submodule:** Opens the submodule as a new repository within GitPilot (new tab or window)

-----

## 6. Key Workflows

### 6.1 Stage & Commit Workflow

1. Open repository (drag-and-drop folder or File > Open)
1. File List panel auto-populates with changes
1. Click a file to view its diff in the Diff View panel
1. Stage changes: per file (checkbox), per hunk, or per line
1. Write commit message in the Commit Input panel
1. Click Commit. Push via toolbar if desired.

### 6.2 Conflict Resolution Workflow

1. After a merge/rebase with conflicts, conflicted files appear in File List with a conflict icon
1. Click a conflicted file to open the 3-way merge view in the Conflict Resolver panel
1. Resolve each conflict using Accept/Edit controls
1. Click “Mark as Resolved” to stage the resolved file
1. After all conflicts are resolved, complete the merge/rebase via Commit

### 6.3 Stash Workflow

1. Click Quick Stash in the toolbar, or open the Stash panel for options
1. Later, open the Stash panel to view saved stashes
1. Click Apply or Pop to restore, or view the stash diff first

-----

## 7. Theming

### 7.1 Theme System

The application supports Light and Dark themes, toggled via a button in the toolbar or via keyboard shortcut. Themes are implemented using CSS custom properties (variables), allowing all UI components including the diff view and docking panels to adapt consistently.

**Color Palette Strategy:**

- **Diff colors:** Addition green (#2EA04370 / #22863A), Deletion red (#F8514940 / #CB2431), adapted for both themes
- **Branch colors:** Deterministic color assignment per branch name (hash-based) from a curated palette
- **Status colors:** Modified (amber), Added (green), Deleted (red), Untracked (grey), Conflicted (magenta)

### 7.2 Theme Toggle

- Toolbar icon toggles between Light and Dark
- Keyboard shortcut: `Ctrl+Shift+T`
- Preference persisted in config file
- Follows system theme on first launch

-----

## 8. Keyboard Shortcuts

|Shortcut      |Action                                   |
|--------------|-----------------------------------------|
|`Ctrl+O`      |Open repository                          |
|`Ctrl+Enter`  |Commit staged changes                    |
|`Ctrl+Shift+P`|Push                                     |
|`Ctrl+Shift+F`|Fetch all                                |
|`Ctrl+S`      |Stage selected file(s)                   |
|`Ctrl+Shift+S`|Unstage selected file(s)                 |
|`Ctrl+D`      |Toggle diff mode (unified / side-by-side)|
|`Ctrl+Shift+T`|Toggle Light/Dark theme                  |
|`Ctrl+Z`      |Discard changes (with confirmation)      |
|`Ctrl+K`      |Quick stash                              |
|`Ctrl+G`      |Focus commit log search                  |
|`F7` / `F8`   |Previous / Next conflict                 |
|`Ctrl+1..9`   |Focus panel by index                     |
|`Ctrl+Shift+R`|Reset layout to default                  |

All keyboard shortcuts are user-configurable via a keybindings settings panel.

-----

## 9. Configuration & Persistence

### 9.1 Config File Location

All configuration is stored alongside the portable binary to maintain portability:

- `<app_dir>/config/settings.json` — Application preferences
- `<app_dir>/config/layout.json` — Panel layout state
- `<app_dir>/config/keybindings.json` — Custom keyboard shortcuts
- `<app_dir>/config/recent.json` — Recently opened repositories

### 9.2 User-Configurable Settings

|Setting            |Default         |Description                                    |
|-------------------|----------------|-----------------------------------------------|
|Theme              |System          |Light, Dark, or follow system                  |
|Diff mode          |Unified         |Unified or Side-by-side                        |
|Date format        |Relative        |Relative (2 hours ago) or absolute (2026-03-04)|
|Font family        |System monospace|Font used in diff view and commit log          |
|Font size          |13px            |Font size in code/diff areas                   |
|Tab size           |4               |Tab display width in diffs                     |
|Auto-fetch interval|Off             |Off, or interval in minutes (5, 10, 15, 30)    |
|Confirm discard    |On              |Show confirmation before discarding changes    |
|Git binary path    |git (PATH)      |Override path to git executable                |
|Context lines      |3               |Number of context lines in diffs               |

-----

## 10. Distribution & Packaging

### 10.1 Build Targets

|Platform|Format              |Notes                                                        |
|--------|--------------------|-------------------------------------------------------------|
|Windows |.zip (portable)     |Single folder with .exe + WebView2 loader. No MSI/installer. |
|macOS   |.dmg or .tar.gz     |Self-contained .app bundle                                   |
|Linux   |.AppImage or .tar.gz|AppImage for broad compatibility, tar.gz for manual placement|

### 10.2 Portable Design

- Config directory is relative to the binary (not in AppData/home)
- No registry entries or system modifications
- Can run from a USB drive
- Self-update check with manual download (no auto-update)

-----

## 11. Non-Functional Requirements

|Category      |Requirement                                                  |
|--------------|-------------------------------------------------------------|
|Startup time  |< 2 seconds to interactive on SSD                            |
|Memory usage  |< 150 MB at idle, < 300 MB with large repo open              |
|Binary size   |< 15 MB compressed (platform-dependent)                      |
|Diff rendering|< 500 ms for files up to 10,000 lines                        |
|Commit log    |Virtual scroll handles 100,000+ commits without lag          |
|Accessibility |Full keyboard navigation; high-contrast colors in both themes|
|Localization  |English only (UI strings externalized for future i18n)       |

-----

## 12. Future Considerations

The following features are out of scope for v1.0 but are noted for potential future versions:

- Interactive rebase UI
- Built-in terminal panel
- Multiple repository tabs
- Git LFS support
- GPG commit signing UI
- Plugin/extension system
- Localization (multi-language)
- Integrated image diff viewer (for PNG/SVG changes)
