mod active;
pub mod commands;

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Runtime};
use tauri_plugin_store::StoreExt;

use crate::WALLPAPER_LABEL;
use crate::library::{ErrorKind, LibraryError, WallpaperId};
use active::ActiveWallpaper;

pub const CHANGED_EVENT: &str = "wallpaper:changed";
const SETTINGS_FILE: &str = "settings.json";
const ACTIVE_KEY: &str = "active";
static REVISION: AtomicU64 = AtomicU64::new(0);
static SETTINGS_LOCK: Mutex<()> = Mutex::new(());

#[derive(Debug, Clone, Copy, Serialize)]
struct Changed {
    revision: u64,
}

fn unavailable() -> LibraryError {
    LibraryError::new(ErrorKind::Unavailable, "the settings file is not available")
}

fn read_active<R: Runtime>(app: &AppHandle<R>) -> Option<ActiveWallpaper> {
    let stored = app.store(SETTINGS_FILE).ok()?.get(ACTIVE_KEY)?;
    ActiveWallpaper::from_stored(stored).unwrap_or_else(|reason| {
        eprintln!("[settings] ignoring the stored active wallpaper: {reason}");
        None
    })
}

fn write_active<R: Runtime>(
    app: &AppHandle<R>,
    active: Option<&ActiveWallpaper>,
) -> Result<(), LibraryError> {
    let store = app.store(SETTINGS_FILE).map_err(|_| unavailable())?;
    store.set(ACTIVE_KEY, ActiveWallpaper::to_stored(active));
    store.save().map_err(|_| unavailable())
}

fn notify_changed<R: Runtime>(app: &AppHandle<R>) {
    let revision = REVISION.fetch_add(1, Ordering::Relaxed) + 1;
    if let Err(error) = app.emit_to(WALLPAPER_LABEL, CHANGED_EVENT, Changed { revision }) {
        eprintln!("[settings] could not announce the active wallpaper: {error}");
    }
}

fn is_active<R: Runtime>(app: &AppHandle<R>, id: &WallpaperId) -> bool {
    read_active(app).is_some_and(|active| &active.id == id)
}

fn lock_settings() -> MutexGuard<'static, ()> {
    SETTINGS_LOCK.lock().unwrap_or_else(PoisonError::into_inner)
}

pub fn on_library_written<R: Runtime>(app: &AppHandle<R>, id: &WallpaperId) {
    let _settings = lock_settings();
    if is_active(app, id) {
        notify_changed(app);
    }
}

pub fn before_library_remove<R: Runtime>(
    app: &AppHandle<R>,
    id: &WallpaperId,
) -> Result<(), LibraryError> {
    let _settings = lock_settings();
    if is_active(app, id) {
        write_active(app, None)?;
        notify_changed(app);
    }
    Ok(())
}
