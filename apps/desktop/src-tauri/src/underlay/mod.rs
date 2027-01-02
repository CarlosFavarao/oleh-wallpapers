mod error;
mod plan;
mod single_flight;
mod win32;

use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use tauri::window::Color;
use tauri::{App, AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

pub use error::UnderlayError;
use plan::{Rect, Target, WallpaperWindow, plan_attachment};
use single_flight::SingleFlight;

use crate::WALLPAPER_LABEL;

const WALLPAPER_PAGE: &str = "wallpaper.html";
const WALLPAPER_TITLE: &str = "Oleh Wallpapers Wallpaper";
const BLACK: Color = Color(0, 0, 0, 255);
const ATTACH_DELAYS_MS: [u64; 8] = [0, 250, 500, 1000, 2000, 2000, 4000, 8000];
static REOPEN: SingleFlight = SingleFlight::new();

pub fn start(app: &App) -> Result<(), UnderlayError> {
    let handle = app.handle().clone();
    open_wallpaper_window(&handle)?;
    let listener_handle = handle.clone();
    win32::listen_for_taskbar_created(move || schedule_attach(listener_handle.clone()))?;
    schedule_attach(handle);
    Ok(())
}

pub fn reopen_if_missing(app: &AppHandle) {
    if matches!(wallpaper_window(app), WallpaperWindow::Alive(_)) {
        return;
    }
    let app = app.clone();
    REOPEN.spawn(move || attach_with_retries(&app));
}

fn open_wallpaper_window(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    WebviewWindowBuilder::new(app, WALLPAPER_LABEL, WebviewUrl::App(WALLPAPER_PAGE.into()))
        .title(WALLPAPER_TITLE)
        .decorations(false)
        .resizable(false)
        .skip_taskbar(true)
        .shadow(false)
        .focused(false)
        .focusable(false)
        .visible(false)
        .background_color(BLACK)
        .build()
}

fn schedule_attach(app: AppHandle) {
    thread::spawn(move || attach_with_retries(&app));
}

fn attach_with_retries(app: &AppHandle) {
    for delay in ATTACH_DELAYS_MS {
        thread::sleep(Duration::from_millis(delay));
        match attach_on_main_thread(app) {
            Ok(()) | Err(UnderlayError::AppExiting) => return,
            Err(error) => eprintln!("[underlay] attach failed: {error}"),
        }
    }
    eprintln!("[underlay] gave up attaching the wallpaper window");
}

fn attach_on_main_thread(app: &AppHandle) -> Result<(), UnderlayError> {
    let (sender, receiver) = mpsc::channel();
    let handle = app.clone();
    app.run_on_main_thread(move || {
        let _ = sender.send(ensure_attached(&handle));
    })
    .map_err(|_| UnderlayError::AppExiting)?;
    receiver.recv().map_err(|_| UnderlayError::AppExiting)?
}

fn ensure_attached(app: &AppHandle) -> Result<(), UnderlayError> {
    win32::request_worker_w()?;
    let tree = win32::desktop_tree();
    let attachment = plan_attachment(&tree, primary_monitor(app)?, wallpaper_window(app))?;
    let window = match attachment.target {
        Target::Existing(window) => window,
        Target::Recreate => open_wallpaper_window(app)?,
    };
    win32::attach(window.hwnd()?, attachment.host, attachment.bounds)
}

fn primary_monitor(app: &AppHandle) -> Result<Rect, UnderlayError> {
    let monitor = app
        .primary_monitor()?
        .ok_or(UnderlayError::NoPrimaryMonitor)?;
    let (position, size) = (monitor.position(), monitor.size());
    Ok(Rect {
        x: position.x,
        y: position.y,
        width: i32::try_from(size.width).unwrap_or(i32::MAX),
        height: i32::try_from(size.height).unwrap_or(i32::MAX),
    })
}

fn wallpaper_window(app: &AppHandle) -> WallpaperWindow<WebviewWindow> {
    let Some(window) = app.get_webview_window(WALLPAPER_LABEL) else {
        return WallpaperWindow::Destroyed;
    };
    match window.hwnd() {
        Ok(hwnd) if win32::is_window(hwnd) => WallpaperWindow::Alive(window),
        _ => WallpaperWindow::Closing,
    }
}
