mod library;
#[cfg(windows)]
mod underlay;

use tauri::{Builder, Manager, Runtime, WindowEvent};

const MAIN_LABEL: &str = "main";

fn with_commands<R: Runtime>(builder: Builder<R>) -> Builder<R> {
    builder.invoke_handler(tauri::generate_handler![
        library::commands::library_list,
        library::commands::library_read,
        library::commands::library_write,
        library::commands::library_remove,
    ])
}

pub fn run() {
    with_commands(Builder::default())
        .setup(|app| {
            #[cfg(windows)]
            if let Err(error) = underlay::start(app) {
                eprintln!("[underlay] running without a wallpaper: {error}");
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == MAIN_LABEL && matches!(event, WindowEvent::Destroyed) {
                window.app_handle().exit(0);
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(all(test, windows))]
mod tests {
    use tauri::ipc::{CallbackFn, InvokeBody};
    use tauri::test::{INVOKE_KEY, MockRuntime, get_ipc_response, mock_builder};
    use tauri::webview::InvokeRequest;
    use tauri::{App, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

    use super::{MAIN_LABEL, with_commands};
    use crate::underlay::WALLPAPER_LABEL;

    const LIBRARY_COMMANDS: [&str; 4] = [
        "library_list",
        "library_read",
        "library_write",
        "library_remove",
    ];

    fn app() -> App<MockRuntime> {
        with_commands(mock_builder())
            .build(tauri::generate_context!(test = true))
            .expect("mock app")
    }

    fn window(app: &App<MockRuntime>, label: &str) -> WebviewWindow<MockRuntime> {
        app.get_webview_window(label).unwrap_or_else(|| {
            WebviewWindowBuilder::new(app, label, WebviewUrl::default())
                .build()
                .expect("mock window")
        })
    }

    fn invoke(window: &WebviewWindow<MockRuntime>, command: &str) -> Result<(), String> {
        let request = InvokeRequest {
            cmd: command.into(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: "http://tauri.localhost".parse().expect("app url"),
            body: InvokeBody::Json(serde_json::json!({ "id": "../escape" })),
            headers: Default::default(),
            invoke_key: INVOKE_KEY.to_string(),
        };
        get_ipc_response(window, request)
            .map(|_| ())
            .map_err(|error| error.to_string())
    }

    #[test]
    fn wallpaper_window_is_denied_every_library_command() {
        let app = app();
        let wallpaper = window(&app, WALLPAPER_LABEL);
        for command in LIBRARY_COMMANDS {
            let error = invoke(&wallpaper, command).expect_err(command);
            assert!(error.contains("not allowed"), "{command}: {error}");
        }
    }

    #[test]
    fn main_window_reaches_the_library_commands() {
        let app = app();
        let main = window(&app, MAIN_LABEL);
        let error = invoke(&main, "library_read").expect_err("invalid id");
        assert!(error.contains("invalid wallpaper id"), "{error}");
    }
}
