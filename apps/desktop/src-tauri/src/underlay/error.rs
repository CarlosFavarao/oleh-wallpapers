#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum UnderlayError {
    #[error("Progman was not found")]
    NoProgman,
    #[error("no WorkerW behind the desktop icons")]
    NoWorkerW,
    #[error("the previous wallpaper window is still closing")]
    WallpaperClosing,
    #[error("{call} failed: {message}")]
    Win32 { call: &'static str, message: String },
}
