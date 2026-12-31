const APP_COMMANDS: &[&str] = &[
    "library_list",
    "library_read",
    "library_write",
    "library_remove",
];

fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(APP_COMMANDS)),
    )
    .expect("failed to run tauri-build");
}
