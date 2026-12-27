# Akkhara Editor

## What this project is

- Desktop code editor built with Tauri 2 + TypeScript + Vite.
- Frontend code is in `src/`; Rust backend is in `src-tauri/`.
- `src/main.ts` is the main app logic: file tree, editor tabs, CodeMirror editor, terminal, menus, context menus, search, Git, Settings, Problems.
- `src/styles.css` holds all styling.
- Language highlighters are one file per language in `src/` (for example `akkhara-lang.ts`, `js-lang.ts`).
- `src-tauri/src/lib.rs` contains Tauri commands, including `pty_spawn` with optional shell selection.

## Commands

- Install dependencies: `npm install`
- Frontend dev server: `npm run dev`
- Type check and build frontend: `npm run build`
- Preview frontend build: `npm run preview`
- Tauri CLI: `npm run tauri` (for example `npm run tauri dev`)
- Rust backend build: `cd src-tauri && cargo build`

## Conventions and gotchas

- Frontend type-check runs as part of `npm run build` (`tsc && vite build`).
- File paths use platform separators; helper functions `pathSep` and `joinPath` handle this.
- Open files and the active path are remapped after rename or move operations.
- Context menus and top menus use the shared `showMenu(ev, items)` helper.
- Terminal sessions use `TermSession`, `terminals`, and `activeTerminal` for multi-terminal support.
- Problems entries can include an optional `file` path for click-to-open behavior.
- Git panel uses `@tauri-apps/plugin-shell` `Command.create('git', ...)`.
- Settings stores the akk compiler path in `localStorage`.
- Some files contain CRLF/LF warnings on commit; this is expected in the current setup.
- GitHub remote is `https://github.com/hanlinhtethanlinhtet926-ai/Akkhara_Editor.git` on branch `main`.
