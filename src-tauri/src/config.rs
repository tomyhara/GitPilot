use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum ConfigError {
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("JSON error: {0}")]
    Json(#[from] serde_json::Error),
}

pub type ConfigResult<T> = Result<T, ConfigError>;

// ─── Settings ─────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub theme: Theme,
    pub diff_mode: DiffMode,
    pub date_format: DateFormat,
    pub font_family: String,
    pub font_size: u32,
    pub tab_size: u32,
    pub auto_fetch_interval: Option<u32>,
    pub confirm_discard: bool,
    pub git_binary_path: String,
    pub context_lines: u32,
    pub version: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    Light,
    Dark,
    System,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum DiffMode {
    Unified,
    SideBySide,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum DateFormat {
    Relative,
    Absolute,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            theme: Theme::System,
            diff_mode: DiffMode::Unified,
            date_format: DateFormat::Relative,
            font_family: String::from("monospace"),
            font_size: 13,
            tab_size: 4,
            auto_fetch_interval: None,
            confirm_discard: true,
            git_binary_path: String::from("git"),
            context_lines: 3,
            version: 1,
        }
    }
}

// ─── Config Manager ───────────────────────────────────────────────────────────

pub struct ConfigManager {
    config_dir: PathBuf,
}

impl ConfigManager {
    pub fn new(app_dir: &Path) -> Self {
        Self {
            config_dir: app_dir.join("config"),
        }
    }

    fn settings_path(&self) -> PathBuf {
        self.config_dir.join("settings.json")
    }

    fn layout_path(&self) -> PathBuf {
        self.config_dir.join("layout.json")
    }

    /// CF-001: Load default settings when no config file exists
    /// CF-002: Save and reload settings (round-trip)
    /// CF-003: Handle corrupted/invalid config JSON — falls back to defaults
    /// CF-004: Migrate config from older version — fills missing fields with defaults
    pub fn load_settings(&self) -> Settings {
        let path = self.settings_path();
        if !path.exists() {
            return Settings::default();
        }

        let content = match std::fs::read_to_string(&path) {
            Ok(c) => c,
            Err(e) => {
                log::warn!("Failed to read settings file: {}", e);
                return Settings::default();
            }
        };

        match serde_json::from_str::<serde_json::Value>(&content) {
            Ok(mut value) => {
                // CF-004: Migration — ensure all fields exist
                let defaults = serde_json::to_value(Settings::default()).unwrap();
                merge_defaults(&mut value, &defaults);

                // CF-003: If deserialization still fails after merge, use defaults
                serde_json::from_value(value).unwrap_or_else(|e| {
                    log::warn!("Config deserialization failed, using defaults: {}", e);
                    Settings::default()
                })
            }
            Err(e) => {
                // CF-003: Invalid JSON — fall back to defaults
                log::warn!("Corrupted config JSON, using defaults: {}", e);
                Settings::default()
            }
        }
    }

    pub fn save_settings(&self, settings: &Settings) -> ConfigResult<()> {
        std::fs::create_dir_all(&self.config_dir)?;
        let content = serde_json::to_string_pretty(settings)?;
        std::fs::write(self.settings_path(), content)?;
        Ok(())
    }

    pub fn load_layout(&self) -> Option<serde_json::Value> {
        let path = self.layout_path();
        if !path.exists() {
            return None;
        }
        let content = std::fs::read_to_string(&path).ok()?;
        serde_json::from_str(&content).ok()
    }

    pub fn save_layout(&self, layout: &serde_json::Value) -> ConfigResult<()> {
        std::fs::create_dir_all(&self.config_dir)?;
        let content = serde_json::to_string_pretty(layout)?;
        std::fs::write(self.layout_path(), content)?;
        Ok(())
    }
}

/// Recursively merge default values into target for missing fields.
fn merge_defaults(target: &mut serde_json::Value, defaults: &serde_json::Value) {
    if let (serde_json::Value::Object(t), serde_json::Value::Object(d)) = (target, defaults) {
        for (key, default_val) in d {
            if !t.contains_key(key) {
                t.insert(key.clone(), default_val.clone());
            } else {
                merge_defaults(t.get_mut(key).unwrap(), default_val);
            }
        }
    }
}

// ─── Tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn make_manager() -> (TempDir, ConfigManager) {
        let dir = TempDir::new().unwrap();
        let manager = ConfigManager::new(dir.path());
        (dir, manager)
    }

    // CF-001: Load default settings when no config file exists
    #[test]
    fn test_config_load_no_file_returns_defaults() {
        let (_dir, manager) = make_manager();
        let settings = manager.load_settings();
        assert_eq!(settings.theme, Theme::System);
        assert_eq!(settings.diff_mode, DiffMode::Unified);
        assert_eq!(settings.font_size, 13);
        assert_eq!(settings.tab_size, 4);
        assert!(settings.confirm_discard);
        assert_eq!(settings.context_lines, 3);
    }

    // CF-002: Save and reload settings (round-trip)
    #[test]
    fn test_config_save_and_reload_preserves_all_fields() {
        let (_dir, manager) = make_manager();
        let mut settings = Settings::default();
        settings.theme = Theme::Dark;
        settings.font_size = 16;
        settings.tab_size = 2;
        settings.confirm_discard = false;
        settings.context_lines = 5;
        manager.save_settings(&settings).unwrap();
        let reloaded = manager.load_settings();
        assert_eq!(reloaded.theme, Theme::Dark);
        assert_eq!(reloaded.font_size, 16);
        assert_eq!(reloaded.tab_size, 2);
        assert!(!reloaded.confirm_discard);
        assert_eq!(reloaded.context_lines, 5);
    }

    // CF-003: Handle corrupted/invalid config JSON
    #[test]
    fn test_config_load_corrupted_falls_back_to_defaults() {
        let (dir, manager) = make_manager();
        std::fs::create_dir_all(dir.path().join("config")).unwrap();
        std::fs::write(
            dir.path().join("config/settings.json"),
            "{ invalid json !!!",
        )
        .unwrap();
        let settings = manager.load_settings();
        // Should return defaults without panicking
        assert_eq!(settings.theme, Theme::System);
    }

    // CF-004: Migrate config from older version
    #[test]
    fn test_config_load_old_version_fills_missing_fields_with_defaults() {
        let (dir, manager) = make_manager();
        std::fs::create_dir_all(dir.path().join("config")).unwrap();
        // Write config with missing fields (simulating older version)
        std::fs::write(
            dir.path().join("config/settings.json"),
            r#"{"theme": "dark", "version": 0}"#,
        )
        .unwrap();
        let settings = manager.load_settings();
        // Missing fields should be filled with defaults
        assert_eq!(settings.font_size, 13);
        assert_eq!(settings.tab_size, 4);
        assert!(settings.confirm_discard);
    }
}
