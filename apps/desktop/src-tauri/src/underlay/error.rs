#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum UnderlayError {
    #[error("Progman was not found")]
    NoProgman,
    #[error("no WorkerW behind the desktop icons")]
    NoWorkerW,
    #[error("the previous wallpaper window is still closing")]
    WallpaperClosing,
    #[error("no primary monitor")]
    NoPrimaryMonitor,
    #[error("the TaskbarCreated listener is already running")]
    ShellListenerExists,
    #[error("the app is exiting")]
    AppExiting,
    #[error("{call} failed: {message}")]
    Win32 { call: &'static str, message: String },
    #[error("window error: {0}")]
    Window(String),
}

impl From<tauri::Error> for UnderlayError {
    fn from(error: tauri::Error) -> Self {
        Self::Window(error.to_string())
    }
}
