use std::sync::Mutex;
use tauri::Manager;
use tauri_plugin_shell::process::CommandChild;
use tauri_plugin_shell::ShellExt;

fn spawn_sidecar(app: &tauri::AppHandle) -> Option<CommandChild> {
    #[cfg(debug_assertions)]
    {
        let _ = app;
        return None;
    }

    #[cfg(not(debug_assertions))]
    {
        let resources = app.path().resource_dir().ok()?;
        let runtime = resources.join("runtime");
        let server = runtime.join("server.cjs");
        if !server.exists() {
            eprintln!("Muta: falta server.cjs en {}", runtime.display());
            return None;
        }
        let (_, child) = app
            .shell()
            .sidecar("muta-server")
            .ok()?
            .args([server.to_string_lossy().to_string()])
            .env("MUTA_ROOT", runtime.to_string_lossy().to_string())
            .env("PORT", "4400")
            .env("MUTA_PARENT_PID", std::process::id().to_string())
            .spawn()
            .ok()?;
        std::thread::sleep(std::time::Duration::from_millis(900));
        Some(child)
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let child = spawn_sidecar(app.handle());
            app.manage(Mutex::new(child));
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Muta");

    app.run(|handle, event| {
        if let tauri::RunEvent::Exit = event {
            if let Some(state) = handle.try_state::<Mutex<Option<CommandChild>>>() {
                if let Ok(mut child) = state.lock() {
                    if let Some(process) = child.take() {
                        let _ = process.kill();
                    }
                }
            }
        }
    });
}
