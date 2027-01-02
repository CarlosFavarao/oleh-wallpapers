use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Manager, Runtime};

use super::error::{ErrorKind, LibraryError};
use super::id::WallpaperId;
use super::store::{EntryRecord, Library, ListedEntry, Origin};
use crate::settings;

const LIBRARY_FOLDER: &str = "wallpapers";
const ID_HEADER: &str = "x-wallpaper-id";
const ORIGIN_HEADER: &str = "x-origin";
const UPDATED_AT_HEADER: &str = "x-updated-at";

pub(crate) fn open_library<R: Runtime>(app: &AppHandle<R>) -> Result<Library, LibraryError> {
    let root = app.path().app_data_dir().map_err(|_| {
        LibraryError::new(
            ErrorKind::Unavailable,
            "the app data folder is not available",
        )
    })?;
    Ok(Library::new(root.join(LIBRARY_FOLDER)))
}

pub(crate) async fn on_blocking_thread<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, LibraryError> + Send + 'static,
) -> Result<T, LibraryError> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|_| LibraryError::new(ErrorKind::Unavailable, "the library task failed"))?
}

fn parse_id(text: &str) -> Result<WallpaperId, LibraryError> {
    WallpaperId::parse(text).ok_or_else(|| LibraryError::invalid("invalid wallpaper id"))
}

fn header<'a>(request: &'a Request<'_>, name: &str) -> Result<&'a str, LibraryError> {
    request
        .headers()
        .get(name)
        .and_then(|value| value.to_str().ok())
        .ok_or_else(|| LibraryError::invalid(format!("missing or unreadable {name} header")))
}

fn parse_write_request(request: &Request<'_>) -> Result<(WallpaperId, EntryRecord), LibraryError> {
    let id = parse_id(header(request, ID_HEADER)?)?;
    let origin = Origin::parse(header(request, ORIGIN_HEADER)?)
        .ok_or_else(|| LibraryError::invalid("invalid origin"))?;
    let updated_at = header(request, UPDATED_AT_HEADER)?
        .parse()
        .map_err(|_| LibraryError::invalid("invalid updatedAt"))?;
    Ok((id, EntryRecord { origin, updated_at }))
}

#[tauri::command]
pub async fn library_list<R: Runtime>(app: AppHandle<R>) -> Result<Vec<ListedEntry>, LibraryError> {
    let library = open_library(&app)?;
    on_blocking_thread(move || library.list()).await
}

#[tauri::command]
pub async fn library_read<R: Runtime>(
    app: AppHandle<R>,
    id: String,
) -> Result<Response, LibraryError> {
    let id = parse_id(&id)?;
    let library = open_library(&app)?;
    on_blocking_thread(move || library.read(&id))
        .await
        .map(Response::new)
}

#[tauri::command]
pub async fn library_write<R: Runtime>(
    app: AppHandle<R>,
    request: Request<'_>,
) -> Result<(), LibraryError> {
    let (id, record) = parse_write_request(&request)?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err(LibraryError::invalid("the request body must be raw bytes"));
    };
    let bytes = bytes.clone();
    let library = open_library(&app)?;
    let written = id.clone();
    on_blocking_thread(move || library.write(&written, record, bytes)).await?;
    settings::on_library_written(&app, &id);
    Ok(())
}

#[tauri::command]
pub async fn library_remove<R: Runtime>(app: AppHandle<R>, id: String) -> Result<(), LibraryError> {
    let id = parse_id(&id)?;
    let library = open_library(&app)?;
    settings::before_library_remove(&app, &id)?;
    on_blocking_thread(move || library.remove(&id)).await
}
