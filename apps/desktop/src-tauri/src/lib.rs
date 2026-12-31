mod library;
pub mod underlay;

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            library::commands::library_list,
            library::commands::library_read,
            library::commands::library_write,
            library::commands::library_remove,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
