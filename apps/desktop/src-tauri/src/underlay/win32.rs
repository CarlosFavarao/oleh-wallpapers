use std::ffi::c_void;
use std::sync::OnceLock;

use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, RECT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, EnumWindows, FindWindowExW, FindWindowW, GW_CHILD,
    GW_HWNDNEXT, GWL_STYLE, GetClassNameW, GetWindow, GetWindowLongPtrW, GetWindowRect, IsWindow,
    RegisterClassW, RegisterWindowMessageW, SMTO_ABORTIFHUNG, SMTO_NORMAL, SW_SHOWNOACTIVATE,
    SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOZORDER, SendMessageTimeoutW, SetParent,
    SetWindowLongPtrW, SetWindowPos, ShowWindow, WINDOW_STYLE, WNDCLASSW, WS_CAPTION, WS_CHILD,
    WS_EX_TOOLWINDOW, WS_POPUP,
};
use windows::core::{BOOL, PCWSTR, w};

use super::error::UnderlayError;
use super::plan::{DesktopTree, Handle, Rect, TopLevelWindow, WindowInfo};

const SPAWN_WORKER_W: u32 = 0x052C;
const SPAWN_TIMEOUT_MS: u32 = 1000;
const CLASS_NAME_CAPACITY: usize = 256;

fn to_hwnd(handle: Handle) -> HWND {
    HWND(handle.0 as *mut c_void)
}

fn handle_of(hwnd: HWND) -> Handle {
    Handle(hwnd.0 as isize)
}

fn win32_error(call: &'static str, error: windows::core::Error) -> UnderlayError {
    UnderlayError::Win32 {
        call,
        message: error.message(),
    }
}

fn find_progman() -> Result<HWND, UnderlayError> {
    // FindWindowW returns NULL both when Progman is missing and when the call fails, and either way Explorer is not ready: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-findwindoww
    unsafe { FindWindowW(w!("Progman"), PCWSTR::null()) }.map_err(|_| UnderlayError::NoProgman)
}

pub fn request_worker_w() -> Result<(), UnderlayError> {
    let progman = find_progman()?;
    let mut reply = 0usize;
    // Progman answers the undocumented 0x052C by creating the WorkerW behind the icons, and the timeout and SMTO_ABORTIFHUNG keep a hung Explorer from blocking the main thread: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendmessagetimeoutw
    let sent = unsafe {
        SendMessageTimeoutW(
            progman,
            SPAWN_WORKER_W,
            WPARAM(0xD),
            LPARAM(0x1),
            SMTO_NORMAL | SMTO_ABORTIFHUNG,
            SPAWN_TIMEOUT_MS,
            Some(&mut reply),
        )
    };
    if sent.0 == 0 {
        return Err(win32_error(
            "SendMessageTimeoutW",
            windows::core::Error::from_thread(),
        ));
    }
    Ok(())
}

pub fn desktop_tree() -> DesktopTree {
    let progman_children = find_progman()
        .map(direct_children)
        .unwrap_or_default()
        .into_iter()
        .map(describe)
        .collect();
    let top_level = top_level_windows()
        .into_iter()
        .map(|hwnd| TopLevelWindow {
            window: describe(hwnd),
            hosts_def_view: hosts_def_view(hwnd),
        })
        .collect();
    DesktopTree {
        progman_children,
        top_level,
    }
}

fn direct_children(parent: HWND) -> Vec<HWND> {
    let mut children = Vec::new();
    // GW_CHILD and then GW_HWNDNEXT walk the direct children in z-order, top first: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindow
    let mut next = unsafe { GetWindow(parent, GW_CHILD) };
    while let Ok(child) = next {
        children.push(child);
        next = unsafe { GetWindow(child, GW_HWNDNEXT) };
    }
    children
}

unsafe extern "system" fn collect_top_level(hwnd: HWND, windows: LPARAM) -> BOOL {
    // EnumWindows passes back the LPARAM given to it, here a live &mut Vec<HWND>: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enumwindows
    let windows = unsafe { &mut *(windows.0 as *mut Vec<HWND>) };
    windows.push(hwnd);
    true.into()
}

fn top_level_windows() -> Vec<HWND> {
    let mut windows: Vec<HWND> = Vec::new();
    // EnumWindows visits every top-level window in z-order, top first, through a callback: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enumwindows
    let enumerated = unsafe {
        EnumWindows(
            Some(collect_top_level),
            LPARAM(&mut windows as *mut Vec<HWND> as isize),
        )
    };
    if enumerated.is_err() {
        windows.clear();
    }
    windows
}

fn hosts_def_view(hwnd: HWND) -> bool {
    // FindWindowExW reports a missing child and a failed call the same way, as NULL: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-findwindowexw
    unsafe { FindWindowExW(Some(hwnd), None, w!("SHELLDLL_DefView"), PCWSTR::null()) }.is_ok()
}

fn describe(hwnd: HWND) -> WindowInfo {
    WindowInfo {
        handle: handle_of(hwnd),
        class: class_name(hwnd),
        rect: window_rect(hwnd),
    }
}

fn class_name(hwnd: HWND) -> String {
    let mut buffer = [0u16; CLASS_NAME_CAPACITY];
    // GetClassNameW returns 0 on failure, which leaves an empty class that matches no window: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclassnamew
    let length = unsafe { GetClassNameW(hwnd, &mut buffer) };
    String::from_utf16_lossy(&buffer[..usize::try_from(length).unwrap_or(0)])
}

fn window_rect(hwnd: HWND) -> Rect {
    let mut rect = RECT::default();
    // GetWindowRect reports screen coordinates in the physical pixels of a per-monitor aware process: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowrect
    if unsafe { GetWindowRect(hwnd, &mut rect) }.is_err() {
        rect = RECT::default();
    }
    Rect {
        x: rect.left,
        y: rect.top,
        width: rect.right - rect.left,
        height: rect.bottom - rect.top,
    }
}

pub fn attach(window: HWND, host: Handle, bounds: Rect) -> Result<(), UnderlayError> {
    make_child(window);
    set_parent(window, to_hwnd(host))?;
    place(window, bounds)?;
    show_without_activating(window);
    Ok(())
}

fn make_child(window: HWND) {
    // SetParent wants WS_CHILD set and WS_POPUP cleared before a top-level window moves under another: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setparent#remarks
    unsafe {
        let style = WINDOW_STYLE(GetWindowLongPtrW(window, GWL_STYLE) as u32);
        let child = (style | WS_CHILD) & !(WS_POPUP | WS_CAPTION);
        SetWindowLongPtrW(window, GWL_STYLE, child.0 as isize);
    }
}

fn set_parent(window: HWND, host: HWND) -> Result<(), UnderlayError> {
    // SetParent returns NULL on failure and leaves the reason in GetLastError: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setparent
    unsafe { SetParent(window, Some(host)) }
        .map(|_| ())
        .map_err(|error| win32_error("SetParent", error))
}

fn place(window: HWND, bounds: Rect) -> Result<(), UnderlayError> {
    // A WS_CHILD window is positioned in the client coordinates of its parent: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowpos
    unsafe {
        SetWindowPos(
            window,
            None,
            bounds.x,
            bounds.y,
            bounds.width,
            bounds.height,
            SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
        )
    }
    .map_err(|error| win32_error("SetWindowPos", error))
}

fn show_without_activating(window: HWND) {
    // SW_SHOWNOACTIVATE shows the window without taking the foreground; its return value is the previous visibility, not an error: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-showwindow
    let _ = unsafe { ShowWindow(window, SW_SHOWNOACTIVATE) };
}

pub fn is_window(window: HWND) -> bool {
    // IsWindow tells whether the handle still names a window; Explorer can destroy it with the WorkerW: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iswindow
    unsafe { IsWindow(Some(window)) }.as_bool()
}

struct ShellListener {
    taskbar_created: u32,
    on_taskbar_created: Box<dyn Fn() + Send + Sync>,
}

static SHELL_LISTENER: OnceLock<ShellListener> = OnceLock::new();

pub fn listen_for_taskbar_created(
    on_taskbar_created: impl Fn() + Send + Sync + 'static,
) -> Result<(), UnderlayError> {
    let listener = ShellListener {
        taskbar_created: register_taskbar_created()?,
        on_taskbar_created: Box::new(on_taskbar_created),
    };
    SHELL_LISTENER
        .set(listener)
        .map_err(|_| UnderlayError::ShellListenerExists)?;
    create_listener_window()
}

fn register_taskbar_created() -> Result<u32, UnderlayError> {
    // Explorer broadcasts the registered message TaskbarCreated to top-level windows when it starts again: https://learn.microsoft.com/en-us/windows/win32/shell/taskbar#taskbar-creation-notification
    match unsafe { RegisterWindowMessageW(w!("TaskbarCreated")) } {
        0 => Err(win32_error(
            "RegisterWindowMessageW",
            windows::core::Error::from_thread(),
        )),
        message => Ok(message),
    }
}

unsafe extern "system" fn shell_listener_proc(
    window: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    if let Some(listener) = SHELL_LISTENER.get()
        && message == listener.taskbar_created
    {
        (listener.on_taskbar_created)();
        return LRESULT(0);
    }
    // A window procedure must hand every message it does not handle to DefWindowProcW: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-defwindowprocw
    unsafe { DefWindowProcW(window, message, wparam, lparam) }
}

fn create_listener_window() -> Result<(), UnderlayError> {
    let class_name = w!("OlehWallpapersShellListener");
    // Broadcasts reach hidden top-level windows but not message-only ones, so the listener is a hidden popup on the thread that pumps messages: https://learn.microsoft.com/en-us/windows/win32/winmsg/window-features#message-only-windows
    unsafe {
        let instance = GetModuleHandleW(PCWSTR::null())
            .map_err(|error| win32_error("GetModuleHandleW", error))?;
        let class = WNDCLASSW {
            lpfnWndProc: Some(shell_listener_proc),
            hInstance: instance.into(),
            lpszClassName: class_name,
            ..Default::default()
        };
        if RegisterClassW(&class) == 0 {
            return Err(win32_error(
                "RegisterClassW",
                windows::core::Error::from_thread(),
            ));
        }
        CreateWindowExW(
            WS_EX_TOOLWINDOW,
            class_name,
            w!("Oleh Wallpapers shell listener"),
            WS_POPUP,
            0,
            0,
            0,
            0,
            None,
            None,
            Some(instance.into()),
            None,
        )
        .map(|_| ())
        .map_err(|error| win32_error("CreateWindowExW", error))
    }
}
