#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
use portable_pty::{native_pty_system, CommandBuilder, PtySize};
#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
use serde::Serialize;
#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
use std::collections::HashMap;
#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
use std::io::{Read, Write};
#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
use std::sync::Arc;
use std::sync::Mutex;
#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
use tauri::{AppHandle, Emitter};
use tauri::State;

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
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .manage(WorkspaceHolder { path: Mutex::new(None) });

    #[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
    {
        builder = builder.manage(PtyHolder { sessions: Mutex::new(HashMap::new()), next_generation: Mutex::new(0) });
    }

    #[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
    {
        builder = builder.invoke_handler(tauri::generate_handler![set_workspace, get_workspace, pty_spawn, pty_write, pty_resize, pty_kill]);
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        builder = builder.invoke_handler(tauri::generate_handler![set_workspace, get_workspace]);
    }

    builder.run(tauri::generate_context!()).expect("error while running tauri application");
}
