#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use serde::{Deserialize, Serialize};
#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
use std::collections::HashMap;
#[cfg(desktop)]
use std::io::{Read, Write};
#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
use std::sync::Arc;
use std::sync::Mutex;
#[cfg(desktop)]
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
#[cfg(desktop)]
use tauri::menu::{MenuBuilder, MenuItemBuilder, SubmenuBuilder};
#[cfg(desktop)]
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State};

#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
#[derive(Clone, Serialize)]
struct PtyOutput { id: String, data: String, generation: u64 }

#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
#[derive(Clone, Serialize)]
struct PtyExit { id: String, generation: u64 }

#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
#[derive(Clone, Serialize)]
struct PtySpawnInfo { generation: u64, shell: String, cwd: String }

#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
struct PtySession {
    writer: Box<dyn Write + Send>,
    master: Box<dyn portable_pty::MasterPty + Send>,
    child: Box<dyn portable_pty::Child + Send + Sync>,
}

#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
struct PtyHolder { sessions: Mutex<HashMap<String, Arc<Mutex<PtySession>>>>, next_generation: Mutex<u64> }

struct WorkspaceHolder { path: Mutex<Option<String>> }

#[derive(Clone, Serialize, Deserialize)]
struct OpenTarget {
    path: String,
    is_dir: bool,
}

struct SystemState {
    pending_open: Mutex<Vec<OpenTarget>>,
    recent: Mutex<Vec<String>>,
    tray_available: AtomicBool,
}

impl Default for SystemState {
    fn default() -> Self {
        Self {
            pending_open: Mutex::new(Vec::new()),
            recent: Mutex::new(Vec::new()),
            tray_available: AtomicBool::new(false),
        }
    }
}

#[cfg(desktop)]
const INSTANCE_ADDR: &str = "127.0.0.1:47832";
#[cfg(desktop)]
const INSTANCE_TAG: &str = "AKKHARA_INSTANCE_V1\n";

fn resolve_launch_target(raw: &str) -> Option<OpenTarget> {
    let trimmed = raw.trim().trim_matches('"');
    if trimmed.is_empty() || trimmed.starts_with('-') {
        return None;
    }
    let path = std::path::Path::new(trimmed);
    let abs = if path.is_absolute() {
        path.to_path_buf()
    } else {
        std::env::current_dir().ok()?.join(path)
    };
    if !abs.exists() {
        return None;
    }
    Some(OpenTarget {
        is_dir: abs.is_dir(),
        path: abs.to_string_lossy().to_string(),
    })
}

fn launch_targets_from_args() -> Vec<OpenTarget> {
    std::env::args()
        .skip(1)
        .filter_map(|arg| resolve_launch_target(&arg))
        .collect()
}

#[cfg(desktop)]
fn forward_to_running_instance() -> bool {
    let Ok(mut stream) = TcpStream::connect(INSTANCE_ADDR) else {
        return false;
    };
    let targets = launch_targets_from_args();
    if let Ok(json) = serde_json::to_string(&targets) {
        let _ = stream.write_all(INSTANCE_TAG.as_bytes());
        let _ = stream.write_all(json.as_bytes());
        let _ = stream.flush();
    }
    true
}

#[cfg(desktop)]
fn start_instance_listener(listener: TcpListener, app: AppHandle) {
    std::thread::spawn(move || {
        for incoming in listener.incoming() {
            let Ok(mut stream) = incoming else { continue; };
            let mut buf = String::new();
            let _ = stream.read_to_string(&mut buf);
            let Some(json) = buf.strip_prefix(INSTANCE_TAG) else { continue; };
            let Ok(targets) = serde_json::from_str::<Vec<OpenTarget>>(json) else { continue; };
            show_main_window(&app);
            let _ = app.emit("cli-open", targets);
        }
    });
}

#[cfg(desktop)]
fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        #[cfg(desktop)]
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg(desktop)]
fn build_tray_menu<R: tauri::Runtime, M: tauri::Manager<R>>(
    manager: &M,
    recent: &[String],
) -> tauri::Result<tauri::menu::Menu<R>> {
    let new_file = MenuItemBuilder::with_id("tray:new-file", "New File").build(manager)?;
    let open_folder = MenuItemBuilder::with_id("tray:open-folder", "Open Folder").build(manager)?;
    let show = MenuItemBuilder::with_id("tray:show", "Show Window").build(manager)?;
    let quit = MenuItemBuilder::with_id("tray:quit", "Quit").build(manager)?;
    let mut recent_builder = SubmenuBuilder::with_id(manager, "tray:recent", "Recent Folders");
    if recent.is_empty() {
        let empty = MenuItemBuilder::with_id("tray:recent-empty", "No recent folders")
            .enabled(false)
            .build(manager)?;
        recent_builder = recent_builder.item(&empty);
    } else {
        for (idx, path) in recent.iter().take(5).enumerate() {
            let label = path
                .replace('\\', "/")
                .trim_end_matches('/')
                .rsplit('/')
                .next()
                .filter(|s| !s.is_empty())
                .unwrap_or(path)
                .to_string();
            let item = MenuItemBuilder::with_id(format!("tray:recent:{idx}"), label).build(manager)?;
            recent_builder = recent_builder.item(&item);
        }
    }
    let recent_menu = recent_builder.build()?;
    MenuBuilder::new(manager)
        .item(&new_file)
        .item(&open_folder)
        .item(&recent_menu)
        .separator()
        .item(&show)
        .separator()
        .item(&quit)
        .build()
}

#[cfg(desktop)]
fn setup_tray(app: &mut tauri::App) -> tauri::Result<()> {
    let recent = app.state::<SystemState>().recent.lock().unwrap().clone();
    let menu = build_tray_menu(app, &recent)?;
    let mut builder = TrayIconBuilder::with_id("main-tray")
        .menu(&menu)
        .tooltip("Akkhara Editor")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            let id = event.id.as_ref();
            match id {
                "tray:new-file" => {
                    show_main_window(app);
                    let _ = app.emit("tray-new-file", ());
                }
                "tray:open-folder" => {
                    show_main_window(app);
                    let _ = app.emit("tray-open-folder", ());
                }
                "tray:show" => show_main_window(app),
                "tray:quit" => {
                    let _ = app.emit("tray-quit", ());
                }
                _ if id.starts_with("tray:recent:") => {
                    if let Ok(idx) = id.trim_start_matches("tray:recent:").parse::<usize>() {
                        let path = app
                            .state::<SystemState>()
                            .recent
                            .lock()
                            .unwrap()
                            .get(idx)
                            .cloned();
                        if let Some(path) = path {
                            show_main_window(app);
                            let _ = app.emit("tray-open-recent", path);
                        }
                    }
                }
                _ => {}
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }
    builder.build(app)?;
    Ok(())
}

#[tauri::command]
fn get_launch_targets(state: State<SystemState>) -> Vec<OpenTarget> {
    let mut pending = state.pending_open.lock().unwrap();
    std::mem::take(&mut *pending)
}

#[tauri::command]
fn has_tray(state: State<SystemState>) -> bool {
    state.tray_available.load(Ordering::Relaxed)
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn update_tray_recent(
    app: AppHandle,
    state: State<SystemState>,
    paths: Vec<String>,
) -> Result<(), String> {
    #[cfg(desktop)]
    {
        let recent: Vec<String> = paths.into_iter().take(5).collect();
        {
            *state.recent.lock().unwrap() = recent.clone();
        }
        let menu = build_tray_menu(&app, &recent).map_err(|e| e.to_string())?;
        if let Some(tray) = app.tray_by_id("main-tray") {
            tray.set_menu(Some(menu)).map_err(|e| e.to_string())?;
        }
    }
    #[cfg(not(desktop))]
    let _ = (app, state, paths);
    Ok(())
}

#[tauri::command]
fn set_workspace(state: State<WorkspaceHolder>, path: Option<String>) {
    *state.path.lock().unwrap() = path;
}

#[tauri::command]
fn get_workspace(state: State<WorkspaceHolder>) -> Option<String> {
    state.path.lock().unwrap().clone()
}

#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
#[tauri::command]
fn pty_spawn(app: AppHandle, pty_state: State<PtyHolder>, ws_state: State<WorkspaceHolder>, id: String, rows: u16, cols: u16, cwd: Option<String>, shell: Option<String>) -> Result<PtySpawnInfo, String> {
    {
        let mut sessions = pty_state.sessions.lock().unwrap();
        if let Some(s) = sessions.remove(&id) {
            let mut s = s.lock().unwrap();
            let _ = s.child.kill();
        }
    }
    let generation = {
        let mut g = pty_state.next_generation.lock().unwrap();
        *g += 1;
        *g
    };

    let pty_system = native_pty_system();
    let pair = pty_system.openpty(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 }).map_err(|e| e.to_string())?;

    let effective_cwd = cwd.filter(|s| !s.trim().is_empty())
        .or_else(|| ws_state.path.lock().unwrap().clone())
        .or_else(|| std::env::var("HOME").ok())
        .or_else(|| std::env::var("USERPROFILE").ok())
        .unwrap_or_else(|| ".".to_string());

    let candidates: Vec<(String, Vec<String>)> = if let Some(sh) = shell.filter(|s| !s.trim().is_empty()) {
        let args = if sh.to_lowercase().contains("pwsh") || sh.to_lowercase().contains("powershell") {
            vec!["-NoLogo".to_string()]
        } else if sh.to_lowercase().contains("cmd") {
            vec!["/K".to_string(), "chcp 65001 > nul".to_string()]
        } else {
            vec![]
        };
        vec![(sh, args)]
    } else {
        #[cfg(target_os = "windows")]
        { vec![
            ("pwsh".to_string(), vec!["-NoLogo".to_string()]),
            ("powershell".to_string(), vec!["-NoLogo".to_string()]),
            ("cmd.exe".to_string(), vec!["/K".to_string(), "chcp 65001 > nul".to_string()]),
        ] }
        #[cfg(not(target_os = "windows"))]
        { vec![(std::env::var("SHELL").unwrap_or_else(|_| "/bin/bash".to_string()), vec![])] }
    };

    let mut last_err = String::new();
    let mut child = None;
    let mut chosen_shell = String::new();
    for (prog, args) in &candidates {
        let mut cmd = CommandBuilder::new(prog);
        cmd.args(args);
        cmd.cwd(&effective_cwd);
        #[cfg(not(target_os = "windows"))]
        cmd.env("LANG", "en_US.UTF-8");
        match pair.slave.spawn_command(cmd) {
            Ok(c) => { chosen_shell = prog.clone(); child = Some(c); break; }
            Err(e) => { last_err = e.to_string(); }
        }
    }
    let child = child.ok_or(last_err)?;
    let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;
    let master = pair.master;
    let session = Arc::new(Mutex::new(PtySession { writer, master, child }));
    pty_state.sessions.lock().unwrap().insert(id.clone(), session.clone());

    let app2 = app.clone();
    let id2 = id.clone();
    std::thread::spawn(move || {
        let mut buf = [0u8; 4096];
        loop {
            match reader.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => {
                    let data = String::from_utf8_lossy(&buf[..n]).to_string();
                    let _ = app2.emit("pty-output", PtyOutput { id: id2.clone(), data, generation });
                }
                Err(_) => break,
            }
        }
        let _ = app2.emit("pty-exit", PtyExit { id: id2.clone(), generation });
    });
    Ok(PtySpawnInfo { generation, shell: chosen_shell, cwd: effective_cwd })
}

#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
#[tauri::command]
fn pty_write(state: State<PtyHolder>, id: String, data: String) -> Result<(), String> {
    let sessions = state.sessions.lock().unwrap();
    if let Some(s) = sessions.get(&id) {
        let mut s = s.lock().unwrap();
        s.writer.write_all(data.as_bytes()).map_err(|e| e.to_string())?;
        s.writer.flush().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
#[tauri::command]
fn pty_resize(state: State<PtyHolder>, id: String, rows: u16, cols: u16) -> Result<(), String> {
    let sessions = state.sessions.lock().unwrap();
    if let Some(s) = sessions.get(&id) {
        let s = s.lock().unwrap();
        s.master.resize(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 }).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
#[tauri::command]
fn pty_kill(state: State<PtyHolder>, id: String) -> Result<(), String> {
    let mut sessions = state.sessions.lock().unwrap();
    if let Some(s) = sessions.remove(&id) {
        let mut s = s.lock().unwrap();
        let _ = s.child.kill();
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(desktop)]
    let instance_listener = match TcpListener::bind(INSTANCE_ADDR) {
        Ok(listener) => Some(listener),
        Err(_) => {
            if forward_to_running_instance() {
                std::process::exit(0);
            }
            None
        }
    };
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .manage(SystemState::default())
        .manage(WorkspaceHolder { path: Mutex::new(None) })
        .setup(move |app| {
            {
                let state = app.state::<SystemState>();
                let initial = launch_targets_from_args();
                if !initial.is_empty() {
                    state.pending_open.lock().unwrap().extend(initial);
                }
            }
            #[cfg(desktop)]
            {
                let tray_ok = match setup_tray(app) {
                    Ok(()) => true,
                    Err(e) => {
                        eprintln!("tray setup failed: {e}");
                        false
                    }
                };
                app.state::<SystemState>().tray_available.store(tray_ok, Ordering::Relaxed);
                if let Some(listener) = instance_listener {
                    start_instance_listener(listener, app.handle().clone());
                }
            }
            Ok(())
        });

    #[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
    {
        builder = builder.manage(PtyHolder { sessions: Mutex::new(HashMap::new()), next_generation: Mutex::new(0) });
    }

    #[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
    {
        builder = builder.invoke_handler(tauri::generate_handler![
            set_workspace,
            get_workspace,
            get_launch_targets,
            has_tray,
            quit_app,
            update_tray_recent,
            pty_spawn,
            pty_write,
            pty_resize,
            pty_kill
        ]);
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        builder = builder.invoke_handler(tauri::generate_handler![
            set_workspace,
            get_workspace,
            get_launch_targets,
            has_tray,
            quit_app,
            update_tray_recent
        ]);
    }

    builder.run(tauri::generate_context!()).expect("error while running tauri application");
}
