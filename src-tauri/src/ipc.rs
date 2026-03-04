use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::State;

use crate::config::{ConfigManager, Settings};
use crate::git::commands::{self, GitError};
use crate::git::parser::{
    BranchEntry, FileDiff, LogEntry, StashEntry, StatusResult, SubmoduleEntry,
};

// ─── App State ────────────────────────────────────────────────────────────────

pub struct AppState {
    pub repo_path: std::sync::Mutex<Option<PathBuf>>,
    pub config: std::sync::Mutex<ConfigManager>,
}

// ─── Error Type ───────────────────────────────────────────────────────────────

#[derive(Debug, Serialize)]
pub struct IpcError {
    pub message: String,
    pub kind: String,
}

impl From<GitError> for IpcError {
    fn from(e: GitError) -> Self {
        let kind = match &e {
            GitError::NotFound => "git_not_found",
            GitError::NotRepo(_) => "not_repo",
            GitError::CommandFailed(_) => "command_failed",
            GitError::Io(_) => "io_error",
            GitError::Parse(_) => "parse_error",
        }
        .to_string();
        IpcError {
            message: e.to_string(),
            kind,
        }
    }
}

type IpcResult<T> = Result<T, IpcError>;

// ─── Helper ───────────────────────────────────────────────────────────────────

fn get_repo(state: &State<AppState>) -> IpcResult<PathBuf> {
    let path = state.repo_path.lock().unwrap();
    path.clone().ok_or_else(|| IpcError {
        message: "No repository open".to_string(),
        kind: "no_repo".to_string(),
    })
}

// ─── Commands ─────────────────────────────────────────────────────────────────

#[tauri::command]
pub fn get_status(state: State<AppState>, repo_path: Option<String>) -> IpcResult<StatusResult> {
    let path = if let Some(p) = repo_path {
        let pb = PathBuf::from(&p);
        *state.repo_path.lock().unwrap() = Some(pb.clone());
        pb
    } else {
        get_repo(&state)?
    };
    commands::get_status(&path).map_err(Into::into)
}

#[tauri::command]
pub fn get_diff(
    state: State<AppState>,
    file_path: Option<String>,
    staged: bool,
    commit_sha: Option<String>,
) -> IpcResult<Vec<FileDiff>> {
    let repo = get_repo(&state)?;
    let path_ref = file_path.as_deref();

    if let Some(sha) = commit_sha {
        commands::get_diff_commit(&repo, &sha).map_err(Into::into)
    } else if staged {
        commands::get_diff_staged(&repo, path_ref).map_err(Into::into)
    } else {
        commands::get_diff_unstaged(&repo, path_ref).map_err(Into::into)
    }
}

#[tauri::command]
pub fn stage_files(state: State<AppState>, paths: Vec<String>) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    let path_refs: Vec<&str> = paths.iter().map(|s| s.as_str()).collect();
    commands::stage_files(&repo, &path_refs).map_err(Into::into)
}

#[tauri::command]
pub fn unstage_files(state: State<AppState>, paths: Vec<String>) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    let path_refs: Vec<&str> = paths.iter().map(|s| s.as_str()).collect();
    commands::unstage_files(&repo, &path_refs).map_err(Into::into)
}

#[tauri::command]
pub fn stage_hunk(state: State<AppState>, patch: String) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    commands::stage_hunk(&repo, &patch).map_err(Into::into)
}

#[tauri::command]
pub fn stage_lines(state: State<AppState>, patch: String) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    commands::stage_lines(&repo, &patch).map_err(Into::into)
}

#[tauri::command]
pub fn discard_hunk(state: State<AppState>, patch: String) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    commands::discard_hunk(&repo, &patch).map_err(Into::into)
}

#[tauri::command]
pub fn commit(state: State<AppState>, message: String) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    commands::commit(&repo, &message).map_err(Into::into)
}

#[tauri::command]
pub fn commit_amend(state: State<AppState>, message: String) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    commands::commit_amend(&repo, &message).map_err(Into::into)
}

#[tauri::command]
pub fn get_log(state: State<AppState>, max_count: u32) -> IpcResult<Vec<LogEntry>> {
    let repo = get_repo(&state)?;
    commands::get_log(&repo, max_count).map_err(Into::into)
}

#[tauri::command]
pub fn get_branches(state: State<AppState>) -> IpcResult<Vec<BranchEntry>> {
    let repo = get_repo(&state)?;
    commands::get_branches(&repo).map_err(Into::into)
}

#[tauri::command]
pub fn create_branch(state: State<AppState>, name: String) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    commands::create_branch(&repo, &name).map_err(Into::into)
}

#[tauri::command]
pub fn switch_branch(state: State<AppState>, name: String) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    commands::switch_branch(&repo, &name).map_err(Into::into)
}

#[tauri::command]
pub fn delete_branch(state: State<AppState>, name: String) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    commands::delete_branch(&repo, &name).map_err(Into::into)
}

#[tauri::command]
pub fn stash_save(
    state: State<AppState>,
    message: String,
    include_untracked: bool,
) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    commands::stash_save(&repo, &message, include_untracked).map_err(Into::into)
}

#[tauri::command]
pub fn stash_apply(state: State<AppState>, index: u32) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    commands::stash_apply(&repo, index).map_err(Into::into)
}

#[tauri::command]
pub fn stash_pop(state: State<AppState>, index: u32) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    commands::stash_pop(&repo, index).map_err(Into::into)
}

#[tauri::command]
pub fn stash_drop(state: State<AppState>, index: u32) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    commands::stash_drop(&repo, index).map_err(Into::into)
}

#[tauri::command]
pub fn stash_list(state: State<AppState>) -> IpcResult<Vec<StashEntry>> {
    let repo = get_repo(&state)?;
    commands::stash_list(&repo).map_err(Into::into)
}

#[tauri::command]
pub fn fetch_all(state: State<AppState>) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    commands::fetch_all(&repo).map_err(Into::into)
}

#[tauri::command]
pub fn push(
    state: State<AppState>,
    remote: String,
    branch: String,
    force_with_lease: bool,
) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    commands::push(&repo, &remote, &branch, force_with_lease).map_err(Into::into)
}

#[tauri::command]
pub fn pull(state: State<AppState>, rebase: bool, ff_only: bool) -> IpcResult<()> {
    let repo = get_repo(&state)?;
    commands::pull(&repo, rebase, ff_only).map_err(Into::into)
}

#[tauri::command]
pub fn get_submodules(state: State<AppState>) -> IpcResult<Vec<SubmoduleEntry>> {
    let repo = get_repo(&state)?;
    commands::get_submodules(&repo).map_err(Into::into)
}

#[tauri::command]
pub fn get_settings(state: State<AppState>) -> IpcResult<Settings> {
    let config = state.config.lock().unwrap();
    Ok(config.load_settings())
}

#[tauri::command]
pub fn save_settings(state: State<AppState>, settings: Settings) -> IpcResult<()> {
    let config = state.config.lock().unwrap();
    config.save_settings(&settings).map_err(|e| IpcError {
        message: e.to_string(),
        kind: "config_error".to_string(),
    })
}

#[tauri::command]
pub fn get_ahead_behind(state: State<AppState>) -> IpcResult<(u32, u32)> {
    let repo = get_repo(&state)?;
    commands::get_ahead_behind(&repo).map_err(Into::into)
}
