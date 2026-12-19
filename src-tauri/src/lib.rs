use reqwest::Client;
use tauri::{State, Manager};
use serde_json::Value;
use std::time::Duration;

struct AppState {
    client: Client,
}

async fn fetch_wiki(client: &Client, endpoint: &str) -> Result<Value, String> {
    let res = client
        .get(format!("https://prices.runescape.wiki/api/v1/osrs/{endpoint}"))
        .header("User-Agent", "osrs-afk-optimiser/1.0.0 (contact: github.com/matthewjdoyle)")
        .timeout(Duration::from_secs(15))
        .send()
        .await
        .and_then(|res| res.error_for_status())
        .map_err(|e| e.to_string())?;

    res.json::<Value>().await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn fetch_prices(state: State<'_, AppState>) -> Result<Value, String> {
    fetch_wiki(&state.client, "latest").await
}

#[tauri::command]
async fn fetch_mapping(state: State<'_, AppState>) -> Result<Value, String> {
    fetch_wiki(&state.client, "mapping").await
}

#[tauri::command]
async fn fetch_volumes(state: State<'_, AppState>) -> Result<Value, String> {
    fetch_wiki(&state.client, "24h").await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let client = Client::new();
    
    tauri::Builder::default()
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                if let Some(icon) = app.default_window_icon() {
                    let _ = window.set_icon(icon.clone());
                }
            }
            Ok(())
        })
        .manage(AppState { client })
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_log::Builder::new().build())
        .invoke_handler(tauri::generate_handler![fetch_prices, fetch_mapping, fetch_volumes])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
