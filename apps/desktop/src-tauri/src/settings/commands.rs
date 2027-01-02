use serde::Serialize;
use serde_json::Value;
use tauri::ipc::Response;
use tauri::{AppHandle, Emitter, Manager, Runtime};

use super::active::{ActiveWallpaper, Params};
use super::{lock_settings, notify_changed, read_active, write_active};
use crate::MAIN_LABEL;
use crate::library::commands::{on_blocking_thread, open_library};
use crate::library::{ErrorKind, LibraryError, WallpaperId};

pub const STOPPED_EVENT: &str = "wallpaper:stopped";
const MAX_STOP_MESSAGE_CHARS: usize = 1024;

pub struct WallpaperWindowOpener(pub Box<dyn Fn() + Send + Sync>);

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveState {
    id: WallpaperId,
    params: Params,
    updated_at: u64,
}

fn open_wallpaper_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(opener) = app.try_state::<WallpaperWindowOpener>() {
        (opener.0)();
    }
}

#[tauri::command]
pub fn set_active_wallpaper<R: Runtime>(
    app: AppHandle<R>,
    id: String,
    params: Value,
) -> Result<(), LibraryError> {
    let active = ActiveWallpaper::parse(&id, params)
        .map_err(|error| LibraryError::invalid(error.to_string()))?;
    let _settings = lock_settings();
    open_library(&app)?.record(&active.id)?;
    write_active(&app, Some(&active))?;
    open_wallpaper_window(&app);
    notify_changed(&app);
    Ok(())
}

#[tauri::command]
pub fn clear_active_wallpaper<R: Runtime>(app: AppHandle<R>) -> Result<(), LibraryError> {
    let _settings = lock_settings();
    write_active(&app, None)?;
    notify_changed(&app);
    Ok(())
}

#[tauri::command]
pub async fn get_active_wallpaper<R: Runtime>(
    app: AppHandle<R>,
) -> Result<Option<ActiveState>, LibraryError> {
    let Some(active) = read_active(&app) else {
        return Ok(None);
    };
    let library = open_library(&app)?;
    let id = active.id.clone();
    match on_blocking_thread(move || library.record(&id)).await {
        Ok(record) => Ok(Some(ActiveState {
            id: active.id,
            params: active.params,
            updated_at: record.updated_at,
        })),
        Err(error) if error.kind == ErrorKind::Missing => {
            eprintln!(
                "[settings] the active wallpaper {} is not in the library",
                active.id
            );
            Ok(None)
        }
        Err(error) => Err(error),
    }
}

#[tauri::command]
pub async fn read_active_package<R: Runtime>(app: AppHandle<R>) -> Result<Response, LibraryError> {
    let active = read_active(&app).ok_or_else(|| LibraryError::missing("no active wallpaper"))?;
    let library = open_library(&app)?;
    on_blocking_thread(move || library.read(&active.id))
        .await
        .map(Response::new)
}

#[derive(Debug, Clone, Serialize)]
struct StoppedReport {
    id: WallpaperId,
    message: Option<String>,
}

#[tauri::command]
pub fn report_wallpaper_stopped<R: Runtime>(
    app: AppHandle<R>,
    id: String,
    message: Option<String>,
) -> Result<(), LibraryError> {
    let id =
        WallpaperId::parse(&id).ok_or_else(|| LibraryError::invalid("invalid wallpaper id"))?;
    let message = message.map(|text| text.chars().take(MAX_STOP_MESSAGE_CHARS).collect());
    app.emit_to(MAIN_LABEL, STOPPED_EVENT, StoppedReport { id, message })
        .map_err(|_| LibraryError::new(ErrorKind::Unavailable, "the main window is not reachable"))
}
