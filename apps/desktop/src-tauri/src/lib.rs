mod library;
mod settings;
#[cfg(windows)]
mod underlay;

use tauri::{Builder, Manager, Runtime, WindowEvent};

const MAIN_LABEL: &str = "main";
const WALLPAPER_LABEL: &str = "wallpaper-primary";

fn configure<R: Runtime>(builder: Builder<R>) -> Builder<R> {
    builder
        .plugin(tauri_plugin_store::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            library::commands::library_list,
            library::commands::library_read,
            library::commands::library_write,
            library::commands::library_remove,
            settings::commands::set_active_wallpaper,
            settings::commands::clear_active_wallpaper,
            settings::commands::get_active_wallpaper,
            settings::commands::read_active_package,
            settings::commands::report_wallpaper_stopped,
        ])
}

pub fn run() {
    configure(Builder::default())
        .setup(|app| {
            #[cfg(windows)]
            {
                if let Err(error) = underlay::start(app) {
                    eprintln!("[underlay] running without a wallpaper: {error}");
                }
                let handle = app.handle().clone();
                app.manage(settings::commands::WallpaperWindowOpener(Box::new(
                    move || underlay::reopen_if_missing(&handle),
                )));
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

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::sync::mpsc::{Receiver, channel};
    use std::time::Duration;

    use serde_json::{Value, json};
    use tauri::http::{HeaderMap, HeaderValue};
    use tauri::ipc::{CallbackFn, InvokeBody, InvokeResponse, InvokeResponseBody};
    use tauri::test::{INVOKE_KEY, MockRuntime, get_ipc_response, mock_builder};
    use tauri::webview::InvokeRequest;
    use tauri::{App, Listener, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

    use super::{MAIN_LABEL, WALLPAPER_LABEL, configure};
    use crate::settings::CHANGED_EVENT;
    use crate::settings::commands::STOPPED_EVENT;

    const PLASMA: &[u8] = include_bytes!("../tests/fixtures/plasma.oleh");
    const UUID: &str = "0b9f3c1e-4d2a-4e8b-9c7d-1a2b3c4d5e6f";
    const OTHER_UUID: &str = "1c8e2d0f-5e3b-4f9c-8d6e-2b3c4d5e6f70";
    const MAIN_ONLY: [&str; 6] = [
        "library_list",
        "library_read",
        "library_write",
        "library_remove",
        "set_active_wallpaper",
        "clear_active_wallpaper",
    ];
    const WALLPAPER_ONLY: [&str; 3] = [
        "get_active_wallpaper",
        "read_active_package",
        "report_wallpaper_stopped",
    ];
    static NEXT_APP: AtomicU64 = AtomicU64::new(0);

    struct TestApp {
        app: App<MockRuntime>,
        data: PathBuf,
    }

    impl TestApp {
        fn new() -> Self {
            let mut context = tauri::generate_context!(test = true);
            context.config_mut().identifier = format!(
                "io.github.carlosfavarao.oleh-wallpapers.test-{}-{}",
                std::process::id(),
                NEXT_APP.fetch_add(1, Ordering::Relaxed)
            );
            let app = configure(mock_builder()).build(context).expect("mock app");
            let data = app.path().app_data_dir().expect("app data dir");
            Self { app, data }
        }

        fn with_settings(contents: &str) -> Self {
            let test = Self::new();
            fs::create_dir_all(&test.data).expect("app data dir");
            fs::write(test.data.join("settings.json"), contents).expect("settings file");
            test
        }

        fn window(&self, label: &str) -> WebviewWindow<MockRuntime> {
            self.app.get_webview_window(label).unwrap_or_else(|| {
                WebviewWindowBuilder::new(&self.app, label, WebviewUrl::default())
                    .build()
                    .expect("mock window")
            })
        }

        fn main(&self) -> WebviewWindow<MockRuntime> {
            self.window(MAIN_LABEL)
        }

        fn wallpaper(&self) -> WebviewWindow<MockRuntime> {
            self.window(WALLPAPER_LABEL)
        }

        fn store_package(&self, id: &str, updated_at: u64) {
            let mut headers = HeaderMap::new();
            for (name, value) in [
                ("x-wallpaper-id", id.to_owned()),
                ("x-origin", "user".to_owned()),
                ("x-updated-at", updated_at.to_string()),
            ] {
                headers.insert(name, HeaderValue::from_str(&value).expect("header"));
            }
            send(
                &self.main(),
                "library_write",
                InvokeBody::Raw(PLASMA.to_vec()),
                headers,
            )
            .expect("library_write");
        }

        fn activate(&self, id: &str, params: Value) -> Result<InvokeResponseBody, String> {
            invoke(
                &self.main(),
                "set_active_wallpaper",
                json!({ "id": id, "params": params }),
            )
        }

        fn active(&self) -> Value {
            match invoke(&self.wallpaper(), "get_active_wallpaper", json!({})) {
                Ok(InvokeResponseBody::Json(json)) => serde_json::from_str(&json).expect("json"),
                other => panic!("unexpected get_active_wallpaper response: {other:?}"),
            }
        }
    }

    impl Drop for TestApp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.data);
        }
    }

    fn request(command: &str, body: InvokeBody, headers: HeaderMap) -> InvokeRequest {
        InvokeRequest {
            cmd: command.into(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: "http://tauri.localhost".parse().expect("app url"),
            body,
            headers,
            invoke_key: INVOKE_KEY.to_string(),
        }
    }

    fn send(
        window: &WebviewWindow<MockRuntime>,
        command: &str,
        body: InvokeBody,
        headers: HeaderMap,
    ) -> Result<InvokeResponseBody, String> {
        get_ipc_response(window, request(command, body, headers)).map_err(|error| error.to_string())
    }

    fn invoke(
        window: &WebviewWindow<MockRuntime>,
        command: &str,
        args: Value,
    ) -> Result<InvokeResponseBody, String> {
        send(window, command, InvokeBody::Json(args), HeaderMap::new())
    }

    fn changes(window: &WebviewWindow<MockRuntime>) -> Receiver<Value> {
        let (sender, receiver) = channel();
        window.listen(CHANGED_EVENT, move |event| {
            let _ = sender.send(serde_json::from_str(event.payload()).expect("payload"));
        });
        receiver
    }

    fn assert_denied(result: Result<InvokeResponseBody, String>, command: &str) {
        let error = result.expect_err(command);
        assert!(error.contains("not allowed"), "{command}: {error}");
    }

    #[test]
    fn wallpaper_window_is_denied_the_main_window_commands() {
        let test = TestApp::new();
        let wallpaper = test.wallpaper();
        for command in MAIN_ONLY {
            assert_denied(
                invoke(&wallpaper, command, json!({ "id": "../escape" })),
                command,
            );
        }
    }

    #[test]
    fn main_window_is_denied_the_wallpaper_window_commands() {
        let test = TestApp::new();
        let main = test.main();
        for command in WALLPAPER_ONLY {
            assert_denied(invoke(&main, command, json!({})), command);
        }
    }

    #[test]
    fn no_window_reaches_the_store_plugin() {
        let test = TestApp::new();
        for window in [test.main(), test.wallpaper()] {
            let args = json!({ "path": "settings.json" });
            assert_denied(
                invoke(&window, "plugin:store|load", args),
                "plugin:store|load",
            );
        }
    }

    #[test]
    fn wallpaper_window_listens_but_cannot_emit_events() {
        let test = TestApp::new();
        let wallpaper = test.wallpaper();
        let listen = json!({ "event": CHANGED_EVENT, "target": { "kind": "Any" }, "handler": 0 });
        invoke(&wallpaper, "plugin:event|listen", listen).expect("listen");
        let close = json!({ "event": "tauri://close-requested", "payload": {} });
        let mut to_main = close.clone();
        to_main["target"] = json!({ "kind": "WebviewWindow", "label": MAIN_LABEL });
        assert_denied(
            invoke(&wallpaper, "plugin:event|emit_to", to_main),
            "plugin:event|emit_to",
        );
        assert_denied(
            invoke(&wallpaper, "plugin:event|emit", close),
            "plugin:event|emit",
        );
    }

    fn stops(window: &WebviewWindow<MockRuntime>) -> Receiver<Value> {
        let (sender, receiver) = channel();
        window.listen(STOPPED_EVENT, move |event| {
            let _ = sender.send(serde_json::from_str(event.payload()).expect("payload"));
        });
        receiver
    }

    #[test]
    fn a_reported_stop_reaches_the_main_window_only() {
        let test = TestApp::new();
        let to_main = stops(&test.main());
        let to_wallpaper = stops(&test.wallpaper());
        let long = "é".repeat(2000);

        invoke(
            &test.wallpaper(),
            "report_wallpaper_stopped",
            json!({ "id": UUID, "message": long }),
        )
        .expect("report");

        let payload = to_main
            .recv_timeout(Duration::from_secs(1))
            .expect("stopped event");
        assert_eq!(payload, json!({ "id": UUID, "message": "é".repeat(1024) }));
        assert!(to_wallpaper.try_recv().is_err());
    }

    #[test]
    fn a_stop_report_takes_a_valid_id_and_a_text_or_null_message() {
        let test = TestApp::new();
        let wallpaper = test.wallpaper();
        let to_main = stops(&test.main());

        invoke(
            &wallpaper,
            "report_wallpaper_stopped",
            json!({ "id": "example-plasma", "message": null }),
        )
        .expect("null message");
        assert_eq!(
            to_main.recv_timeout(Duration::from_secs(1)).expect("event"),
            json!({ "id": "example-plasma", "message": null })
        );

        for args in [
            json!({ "id": "../escape", "message": "x" }),
            json!({ "id": UUID, "message": 7 }),
            json!({ "id": UUID, "message": { "text": "x" } }),
        ] {
            assert!(
                invoke(&wallpaper, "report_wallpaper_stopped", args.clone()).is_err(),
                "{args}"
            );
        }
        assert!(to_main.try_recv().is_err());
    }

    #[test]
    fn main_window_reaches_its_commands() {
        let test = TestApp::new();
        let main = test.main();
        let error = invoke(&main, "library_read", json!({ "id": "../escape" })).unwrap_err();
        assert!(error.contains("invalid wallpaper id"), "{error}");
        let error = test.activate("../escape", json!({})).unwrap_err();
        assert!(error.contains("invalid wallpaper id"), "{error}");
        invoke(&main, "clear_active_wallpaper", json!({})).expect("clear");
    }

    #[test]
    fn nothing_is_active_at_first() {
        let test = TestApp::new();
        assert_eq!(test.active(), Value::Null);
        let error = invoke(&test.wallpaper(), "read_active_package", json!({})).unwrap_err();
        assert!(error.contains("no active wallpaper"), "{error}");
    }

    #[test]
    fn activating_a_wallpaper_announces_it_to_the_wallpaper_window_only() {
        let test = TestApp::new();
        test.store_package(UUID, 17);
        let to_wallpaper = changes(&test.wallpaper());
        let to_main = changes(&test.main());

        test.activate(UUID, json!({ "speed": 2, "palette": "fire" }))
            .expect("activate");

        let payload = to_wallpaper
            .recv_timeout(Duration::from_secs(1))
            .expect("changed event");
        assert!(payload["revision"].is_u64(), "{payload}");
        assert!(to_main.try_recv().is_err());
        assert_eq!(
            test.active(),
            json!({ "id": UUID, "params": { "speed": 2, "palette": "fire" }, "updatedAt": 17 })
        );
        match invoke(&test.wallpaper(), "read_active_package", json!({})) {
            Ok(InvokeResponseBody::Raw(bytes)) => assert_eq!(bytes, PLASMA),
            other => panic!("unexpected read_active_package response: {other:?}"),
        }
    }

    #[test]
    fn changing_only_the_params_keeps_the_package_version() {
        let test = TestApp::new();
        test.store_package(UUID, 17);
        test.activate(UUID, json!({ "speed": 2 }))
            .expect("activate");
        let changed = changes(&test.wallpaper());
        test.activate(UUID, json!({ "speed": 3 }))
            .expect("activate");
        assert!(changed.recv_timeout(Duration::from_secs(1)).is_ok());
        assert_eq!(
            test.active(),
            json!({ "id": UUID, "params": { "speed": 3 }, "updatedAt": 17 })
        );
    }

    #[test]
    fn the_last_of_many_quick_activations_wins() {
        const ACTIVATIONS: u64 = 40;
        let test = TestApp::new();
        test.store_package(UUID, 1);
        let main = test.main();
        let (sender, receiver) = channel();
        for n in 0..ACTIVATIONS {
            let sender = sender.clone();
            let args = json!({ "id": UUID, "params": { "n": n } });
            main.as_ref().clone().on_message(
                request(
                    "set_active_wallpaper",
                    InvokeBody::Json(args),
                    HeaderMap::new(),
                ),
                Box::new(move |_, _, response, _, _| {
                    let _ = sender.send(matches!(response, InvokeResponse::Ok(_)));
                }),
            );
        }
        for _ in 0..ACTIVATIONS {
            let succeeded = receiver
                .recv_timeout(Duration::from_secs(5))
                .expect("response");
            assert!(succeeded);
        }
        assert_eq!(test.active()["params"]["n"], ACTIVATIONS - 1);
    }

    #[test]
    fn refuses_to_activate_a_wallpaper_missing_from_the_library() {
        let test = TestApp::new();
        let error = test.activate(UUID, json!({})).unwrap_err();
        assert!(error.contains("no wallpaper with this id"), "{error}");
        assert_eq!(test.active(), Value::Null);
    }

    #[test]
    fn refuses_nested_or_oversized_params() {
        let test = TestApp::new();
        test.store_package(UUID, 1);
        let error = test
            .activate(UUID, json!({ "deep": { "x": 1 } }))
            .unwrap_err();
        assert!(error.contains("\\\"deep\\\""), "{error}");
        let huge = json!({ "text": "a".repeat(64 * 1024) });
        let error = test.activate(UUID, huge).unwrap_err();
        assert!(error.contains("at most 65536 bytes"), "{error}");
        assert_eq!(test.active(), Value::Null);
    }

    #[test]
    fn clearing_announces_that_nothing_is_active() {
        let test = TestApp::new();
        test.store_package(UUID, 1);
        test.activate(UUID, json!({})).expect("activate");
        let changed = changes(&test.wallpaper());
        invoke(&test.main(), "clear_active_wallpaper", json!({})).expect("clear");
        assert!(changed.recv_timeout(Duration::from_secs(1)).is_ok());
        assert_eq!(test.active(), Value::Null);
    }

    #[test]
    fn rewriting_the_active_package_announces_the_new_version() {
        let test = TestApp::new();
        test.store_package(UUID, 1);
        test.store_package(OTHER_UUID, 1);
        test.activate(UUID, json!({})).expect("activate");
        let changed = changes(&test.wallpaper());

        test.store_package(OTHER_UUID, 2);
        assert!(changed.try_recv().is_err());

        test.store_package(UUID, 5);
        assert!(changed.recv_timeout(Duration::from_secs(1)).is_ok());
        assert_eq!(test.active()["updatedAt"], 5);
    }

    #[test]
    fn removing_the_active_wallpaper_clears_it() {
        let test = TestApp::new();
        test.store_package(UUID, 1);
        test.store_package(OTHER_UUID, 1);
        test.activate(UUID, json!({})).expect("activate");
        let changed = changes(&test.wallpaper());
        let main = test.main();

        invoke(&main, "library_remove", json!({ "id": OTHER_UUID })).expect("remove");
        assert!(changed.try_recv().is_err());
        assert_eq!(test.active()["id"], UUID);

        invoke(&main, "library_remove", json!({ "id": UUID })).expect("remove");
        assert!(changed.recv_timeout(Duration::from_secs(1)).is_ok());
        assert_eq!(test.active(), Value::Null);
        let stored: Value =
            serde_json::from_slice(&fs::read(test.data.join("settings.json")).expect("settings"))
                .expect("settings json");
        assert_eq!(stored, json!({ "active": { "primary": null } }));
    }

    #[cfg(windows)]
    #[test]
    fn a_removal_that_fails_still_leaves_nothing_active() {
        use std::os::windows::fs::OpenOptionsExt;

        let test = TestApp::new();
        test.store_package(UUID, 1);
        test.activate(UUID, json!({})).expect("activate");
        let changed = changes(&test.wallpaper());
        let package = test.data.join("wallpapers").join(UUID).join("package.oleh");
        let held = fs::OpenOptions::new()
            .read(true)
            .share_mode(0)
            .open(&package)
            .expect("hold the package");

        invoke(&test.main(), "library_remove", json!({ "id": UUID })).unwrap_err();

        assert!(changed.recv_timeout(Duration::from_secs(1)).is_ok());
        assert_eq!(test.active(), Value::Null);
        drop(held);
    }

    #[test]
    fn garbage_in_the_settings_file_means_nothing_is_active() {
        let garbage = [
            "not json at all".to_owned(),
            json!({ "active": "example-plasma" }).to_string(),
            json!({ "active": { "primary": { "id": "../escape", "params": {} } } }).to_string(),
            json!({ "active": { "primary": { "id": UUID, "params": { "deep": [1] } } } })
                .to_string(),
        ];
        for contents in garbage {
            let test = TestApp::with_settings(&contents);
            test.store_package(UUID, 1);
            assert_eq!(test.active(), Value::Null, "{contents}");
        }
    }

    #[test]
    fn a_stored_active_wallpaper_is_read_back() {
        let contents = json!({ "active": { "primary": { "id": UUID, "params": { "speed": 4 } } } });
        let test = TestApp::with_settings(&contents.to_string());
        test.store_package(UUID, 9);
        assert_eq!(
            test.active(),
            json!({ "id": UUID, "params": { "speed": 4 }, "updatedAt": 9 })
        );
    }
}
