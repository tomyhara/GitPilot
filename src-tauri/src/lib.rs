pub mod config;
pub mod git;
pub mod ipc;

pub fn run() {
    env_logger::init();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            ipc::get_status,
            ipc::get_diff,
            ipc::stage_files,
            ipc::unstage_files,
            ipc::stage_hunk,
            ipc::stage_lines,
            ipc::discard_hunk,
            ipc::commit,
            ipc::commit_amend,
            ipc::get_log,
            ipc::get_branches,
            ipc::create_branch,
            ipc::switch_branch,
            ipc::delete_branch,
            ipc::stash_save,
            ipc::stash_apply,
            ipc::stash_pop,
            ipc::stash_drop,
            ipc::stash_list,
            ipc::fetch_all,
            ipc::push,
            ipc::pull,
            ipc::get_submodules,
            ipc::get_settings,
            ipc::save_settings,
            ipc::get_ahead_behind,
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                if let Err(e) = git::watcher::start_watcher(handle) {
                    log::error!("File watcher error: {}", e);
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
