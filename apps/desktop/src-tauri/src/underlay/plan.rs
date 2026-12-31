use super::error::UnderlayError;

pub const WORKER_W_CLASS: &str = "WorkerW";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Handle(pub isize);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WindowInfo {
    pub handle: Handle,
    pub class: String,
    pub rect: Rect,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TopLevelWindow {
    pub window: WindowInfo,
    pub hosts_def_view: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct DesktopTree {
    pub progman_children: Vec<WindowInfo>,
    pub top_level: Vec<TopLevelWindow>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum WallpaperWindow<W> {
    Alive(W),
    Closing,
    Destroyed,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Target<W> {
    Existing(W),
    Recreate,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Attachment<W> {
    pub target: Target<W>,
    pub host: Handle,
    pub bounds: Rect,
}

fn is_worker_w(window: &WindowInfo) -> bool {
    window.class == WORKER_W_CLASS
}

pub fn find_worker_w(tree: &DesktopTree) -> Option<&WindowInfo> {
    let inside_progman = tree
        .progman_children
        .iter()
        .find(|child| is_worker_w(child));
    inside_progman.or_else(|| {
        let def_view_host = tree.top_level.iter().position(|top| top.hosts_def_view)?;
        tree.top_level[def_view_host + 1..]
            .iter()
            .map(|top| &top.window)
            .find(|window| is_worker_w(window))
    })
}

pub fn bounds_within(host: Rect, monitor: Rect) -> Rect {
    Rect {
        x: monitor.x - host.x,
        y: monitor.y - host.y,
        width: monitor.width,
        height: monitor.height,
    }
}

pub fn plan_attachment<W>(
    tree: &DesktopTree,
    monitor: Rect,
    wallpaper: WallpaperWindow<W>,
) -> Result<Attachment<W>, UnderlayError> {
    let host = find_worker_w(tree).ok_or(UnderlayError::NoWorkerW)?;
    let target = match wallpaper {
        WallpaperWindow::Alive(window) => Target::Existing(window),
        WallpaperWindow::Destroyed => Target::Recreate,
        WallpaperWindow::Closing => return Err(UnderlayError::WallpaperClosing),
    };
    Ok(Attachment {
        target,
        host: host.handle,
        bounds: bounds_within(host.rect, monitor),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const VIRTUAL_SCREEN: Rect = Rect {
        x: 0,
        y: 0,
        width: 3840,
        height: 1080,
    };
    const PRIMARY: Rect = Rect {
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
    };

    fn window(handle: isize, class: &str) -> WindowInfo {
        WindowInfo {
            handle: Handle(handle),
            class: class.to_string(),
            rect: VIRTUAL_SCREEN,
        }
    }

    fn top(handle: isize, class: &str, hosts_def_view: bool) -> TopLevelWindow {
        TopLevelWindow {
            window: window(handle, class),
            hosts_def_view,
        }
    }

    fn layout_24h2() -> DesktopTree {
        DesktopTree {
            progman_children: vec![window(0x104, "SHELLDLL_DefView"), window(0x50e, "WorkerW")],
            top_level: vec![
                top(0x200, "Chrome_WidgetWin_1", false),
                top(0x300, "WorkerW", false),
                top(0x100, "Progman", true),
            ],
        }
    }

    fn layout_before_24h2() -> DesktopTree {
        DesktopTree {
            progman_children: vec![],
            top_level: vec![
                top(0x200, "Chrome_WidgetWin_1", false),
                top(0x300, "WorkerW", false),
                top(0x400, "WorkerW", true),
                top(0x500, "WorkerW", false),
                top(0x100, "Progman", false),
            ],
        }
    }

    #[test]
    fn finds_the_worker_w_inside_progman_on_24h2() {
        let tree = layout_24h2();
        let host = find_worker_w(&tree).expect("WorkerW");
        assert_eq!(host.handle, Handle(0x50e));
    }

    #[test]
    fn finds_the_worker_w_after_the_icons_host_before_24h2() {
        let tree = layout_before_24h2();
        let host = find_worker_w(&tree).expect("WorkerW");
        assert_eq!(host.handle, Handle(0x500));
    }

    #[test]
    fn reports_no_worker_w_when_progman_has_not_split() {
        let tree = DesktopTree {
            progman_children: vec![window(0x104, "SHELLDLL_DefView")],
            top_level: vec![top(0x300, "WorkerW", false), top(0x100, "Progman", true)],
        };
        assert_eq!(find_worker_w(&tree), None);
        assert_eq!(
            plan_attachment(&tree, PRIMARY, WallpaperWindow::Alive(())),
            Err(UnderlayError::NoWorkerW)
        );
    }

    #[test]
    fn reports_no_worker_w_on_an_empty_desktop() {
        assert_eq!(
            plan_attachment(
                &DesktopTree::default(),
                PRIMARY,
                WallpaperWindow::<()>::Destroyed
            ),
            Err(UnderlayError::NoWorkerW)
        );
    }

    #[test]
    fn converts_the_monitor_to_worker_w_coordinates() {
        let host = Rect {
            x: -1920,
            y: -200,
            width: 3840,
            height: 1280,
        };
        assert_eq!(
            bounds_within(host, PRIMARY),
            Rect {
                x: 1920,
                y: 200,
                width: 1920,
                height: 1080,
            }
        );
    }

    #[test]
    fn reattaches_a_living_window_after_taskbar_created() {
        let mut tree = layout_24h2();
        tree.progman_children[1].rect = Rect {
            x: -1920,
            y: -200,
            width: 3840,
            height: 1280,
        };
        let attachment = plan_attachment(&tree, PRIMARY, WallpaperWindow::Alive("wallpaper"))
            .expect("attachment");
        assert_eq!(
            attachment,
            Attachment {
                target: Target::Existing("wallpaper"),
                host: Handle(0x50e),
                bounds: Rect {
                    x: 1920,
                    y: 200,
                    width: 1920,
                    height: 1080,
                },
            }
        );
    }

    #[test]
    fn recreates_a_destroyed_window_after_taskbar_created() {
        let attachment = plan_attachment(
            &layout_before_24h2(),
            PRIMARY,
            WallpaperWindow::<()>::Destroyed,
        )
        .expect("attachment");
        assert_eq!(attachment.target, Target::Recreate);
        assert_eq!(attachment.host, Handle(0x500));
    }

    #[test]
    fn waits_while_the_old_window_is_closing() {
        assert_eq!(
            plan_attachment(&layout_24h2(), PRIMARY, WallpaperWindow::<()>::Closing),
            Err(UnderlayError::WallpaperClosing)
        );
    }
}
