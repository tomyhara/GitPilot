use notify::{Config, Event, RecommendedWatcher, RecursiveMode, Watcher};
use std::sync::mpsc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

const DEBOUNCE_MS: u64 = 200;

pub fn start_watcher(app: AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let (tx, rx) = mpsc::channel::<Result<Event, notify::Error>>();

    let mut watcher = RecommendedWatcher::new(
        move |res| {
            let _ = tx.send(res);
        },
        Config::default().with_poll_interval(Duration::from_millis(DEBOUNCE_MS)),
    )?;

    // Start watching the current directory (repo path is set dynamically)
    // We'll watch when the app sends a "watch_repo" command
    let mut current_path: Option<std::path::PathBuf> = None;

    loop {
        match rx.recv_timeout(Duration::from_millis(500)) {
            Ok(Ok(event)) => {
                log::debug!("File system event: {:?}", event);
                // Emit to frontend
                let _ = app.emit("fs-change", &serde_json::json!({
                    "paths": event.paths.iter()
                        .map(|p| p.to_string_lossy().to_string())
                        .collect::<Vec<_>>()
                }));
            }
            Ok(Err(e)) => {
                log::error!("Watcher error: {}", e);
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {
                // Normal timeout, continue loop
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => {
                log::info!("File watcher channel disconnected, stopping.");
                break;
            }
        }

        // Check if we should watch a new path (via app state)
        let _ = current_path.as_ref(); // placeholder to avoid unused warning
    }

    Ok(())
}

/// Watch a specific repository path
pub fn watch_path(
    watcher: &mut RecommendedWatcher,
    path: &std::path::Path,
) -> Result<(), notify::Error> {
    watcher.watch(path, RecursiveMode::Recursive)
}

pub fn unwatch_path(
    watcher: &mut RecommendedWatcher,
    path: &std::path::Path,
) -> Result<(), notify::Error> {
    watcher.unwatch(path)
}
