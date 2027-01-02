# Akkhara Editor

## What this project is

- Desktop code editor for Akkhara (a Myanmar-first programming language), built with Tauri 2, TypeScript, and Vite.
- Frontend is in `src/`; Rust/Tauri backend is in `src-tauri/` (`src-tauri/src/lib.rs` has commands such as `pty_spawn`, `pty_write`, `pty_kill`, and `set_workspace`; `src-tauri/src/main.rs` starts the app).
- `index.html` is the app shell: title bar, mobile toolbar, activity bar, sidebar, editor tabs/breadcrumb/split, terminal, Problems panel, status bar.
- `src/main.ts` (~10k lines) is the main app logic: file tree, tabs, CodeMirror 6 editor setup, split editor, minimap, terminal, menus/context menus, search, Git panel, Settings, Problems, diagnostics, and window close handling.
- `src/styles.css` holds all styling, including the wavy error underline (`.cm-editor .cm-lintRange-error`, `.cm-lintRange-warning`).
- `src/themes.ts` holds color themes (`THEMES`, `applyTheme`); theme changes also re-apply caret/selection colors.
- Language highlighters: one file per language in `src/` (`akkhara-lang.ts`, `py-lang.ts`, `js-lang.ts`, `rs-lang.ts`, …). `akkhara-lang.ts` is a StreamLanguage tokenizer for colors only (no AST).
- Akkhara live syntax checker: `src/akkhara-lexer.ts` (tokens; Myanmar marks `၍`, `။` join words; `။`/`;` are terminator tokens, `eof` token at end), `src/akkhara-parser.ts` (rules), `src/akkhara-errors.ts` (Myanmar error messages), `src/akkhara-diag.ts` (adapter `checkAkkhara(text)` used by `main.ts`).
  - Implemented rules: E002 (missing terminator), E003 (unterminated string), E004 (bracket pairs), E006–E029, E035, E097–E099, Phase 4 forms (E068–E077, E084, E093–E095, E100–E102, E106, E109, E118, E137, E150–E158, E180).
  - Messages follow `Error.md`; E002 uses the editor wording `အဆုံးမသတ် '။' မရှိပါ။`.
  - Myanmar condition headers ending in `ဖြစ်ရင်`, `မဖြစ်ရင်`, `ဖြစ်နေရင်`, `မဖြစ်နေရင်` are valid block headers and need no terminator.
  - `npm run test:diag` runs the 100 fixtures in `scripts/test-akkhara-diag.mjs`.
- Internationalization: `src/i18n.ts` supports `en` and `my`, saves `appLanguage` in `localStorage`, uses `tr(text)` with exact English keys, and updates static HTML through `data-i18n`, `data-i18n-title`, and `data-i18n-placeholder`. Add a key to the `MY` dictionary when adding Myanmar text.
- Documentation: `Error.md` (error code reference), `plan.md` (syntax coverage plan), `release.md` (release notes format), `knowledge.md` (this file).

## Commands

- Install dependencies: `npm install`
- Frontend dev server: `npm run dev` (Vite on port 1420, strict port)
- Type check and build frontend: `npm run build` (`tsc && vite build`)
- Syntax-checker fixtures: `npm run test:diag` (`node scripts/test-akkhara-diag.mjs`; Node runs the `.ts` files directly)
- Preview frontend build: `npm run preview`
- Tauri CLI: `npm run tauri` — e.g. `npm run tauri dev`
- Rust backend build: `cd src-tauri && cargo build`
- Releases: update `release.md`, bump the version in `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, and `src-tauri/tauri.conf.json`, and keep them in sync when asked.

## Key features and code locations

- Editor: CodeMirror 6 main and split views, minimap, language extensions, completion, Akkhara diagnostics, color picker, IME-friendly Tab/Enter completion. Open files are stored in `openFiles` as `{ path, name, content, dirty }`; active paths use `activePath` and `splitPath`.
- Explorer: folder expansion is in `expandedDirs` and saved as `localStorage.explorerExpanded`. Selection uses `selectedPaths` and `selectionAnchorPath`.
  - Supports Ctrl/Cmd-click and Shift-click multi-select, keyboard navigation, inline rename (context menu or `F2`), Cut/Copy/Paste (keyboard and context menu), delete, drag selected items, drag to blank root, cut styling, and a drag count badge.
  - Explorer toolbar has Open, Search, + File, + Folder, Refresh, Collapse All, Reveal active, Run, and Build.
  - Recent folders are saved under `localStorage.recentFolders` (up to 10) and shown on the empty Explorer welcome screen.
- Search panel (`renderSearch`): searches file names and file content, limits results, drops stale async results, and clicking a result opens the file or jumps to the matched line.
- Terminal (`TermSession`, `terminals`, `activeTerminal`, `generation`): multiple PTY tabs, shell selector, control keys, Tab completion, shell-aware suggestions with custom suggestions in Settings, and `Ctrl+R` reverse history search. Closing the last terminal is blocked; closing another terminal switches to the nearest tab and kills its PTY.
- Unsaved file guard: closing a dirty tab, Close Others, Close All, or the window uses a Save / Don't Save / Cancel prompt (`promptUnsavedChanges`). Window close is intercepted with `appWindow.onCloseRequested` and confirmed closes call `destroy()`.
- Auto-save: `editorSettings.autoSave` with `editorSettings.autoSaveDelay` (200–10000 ms, default 1000). Edits schedule a per-file debounce through `scheduleAutoSave`; untitled files are skipped.
- Git Source Control panel (`renderGit`): runs `git` via `@tauri-apps/plugin-shell` `Command.create("git", ...)`, shows branch/remote, staged/unstaged lists, commit box (`Ctrl+Enter` commits), and Stage/Unstage/Refresh/Pull/Push/Log actions. Pushing with no remote asks for a URL and adds `origin`. `scheduleGitRefresh()` refreshes after saves and file changes.
- Problems and diagnostics: `Problem` entries are `{ code, line, col?, hint?, text, file? }`. `collectProblems` parses compiler output; `diagnosticsFor` merges live and compiler problems and deduplicates matching `code:line`. Live problems are kept for main and split views.
- Debug panel: shows active file, run/stop controls, status counts, Problems list with line jumps, and watch expressions saved in `localStorage.debugWatches`.
- File explorer icons: loaded with `import.meta.glob` from `src/assets/Files_icon/*.svg` and `src/assets/Folder_icon/*.svg`; `EXT_TO_ICON` maps extensions. Image icons that use `currentColor` are rewritten to a light color before display.
- Image viewer: png, apng, jpg/jpeg/jfif, gif, webp, bmp, ico, svg, avif, tif/tiff open read-only in `renderImageViewer` (zoom, Fit, 1:1, Ctrl+wheel, double-click). Image bytes use `readFile` and a Blob URL; saving is skipped for image tabs.
- Alerts: use `appAlert(message, title?)` (themed modal `showAppAlert`); do not use `window.alert`. Menus and context menus use the shared `showMenu(ev, items)` helper.

## Conventions and gotchas

- `npm run build` runs `tsc` first; the tsconfig is strict and only includes `src/` (`scripts/` is not type-checked).
- File paths use platform separators; helper functions `pathSep`, `joinPath`, and `sameFile` handle this. Path comparisons should be case-insensitive on Windows via `sameFile`/normalized paths.
- Open files, expanded folders, selected paths, and active/split paths must be remapped after rename or move operations.
- Global keyboard shortcuts live in the `window` keydown handler; tree and terminal shortcuts use their own focused handlers. Use `e.code` for letter shortcuts where Myanmar keyboard input may change `e.key`.
- Terminal sessions use `TermSession`, `terminals`, `activeTerminal`, and `generation` for multi-terminal support.
- Problems entries: `{ code, line, col?, hint?, text, file? }`. `collectProblems` parses compiler output (`E### လိုင်း N` lines, `line N| ...` code frame, `↑` caret column, hint line). `diagnosticsFor` merges live problems with compiler problems and drops a compiler entry when a live one has the same `code:line`.
- The `akk` compiler reports only the first error and stops; the editor linter must show all errors.
- The installed compiler `akk 3.1.15` rejects `x = 1။` (only `;`); the editor follows `Error.md` and accepts `။` too.
- Some error rows in `Error.md` give only English hints (e.g. E005, E021, E069); get the Myanmar wording before enabling those rules.
- Settings and UI state live in `localStorage`: `editorSettings`, `termSettings`, `akkPath` (compiler path, default `akk`), `lastRootPath`, `recentFolders`, `explorerExpanded`, `appLanguage`, `debugWatches`, and `theme`/font keys.
- Editor design extensions (cursor style, smooth caret, caret/selection color, minimap, bracket colorization, indent guides, breadcrumb, folding, inline diagnostics, split editor) are CodeMirror 6 extensions/decorations in `main.ts`.
- Minimap is a canvas with syntax colors, viewport drag/click, tooltip, cursor/error markers, and width/side settings.
- Mobile layout lives in `@media (max-width: 820px)`; the mobile toolbar/drawer only appears there, and desktop behavior must not change.
- Git panel uses `@tauri-apps/plugin-shell` `Command.create('git', ...)`. `src-tauri/capabilities/default.json` allows `shell:allow-execute` for `git` and window creation for "New Window".
- Accent color overrides `--accent` and is re-applied on theme change.
- CRLF/LF warnings on commit are expected in this repo (core.autocrlf=true on Windows).
- GitHub remote is `https://github.com/hanlinhtethanlinhtet926-ai/Akkhara_Editor.git` on branch `main`. Commit/push only when the user asks.
- Local live Tauri/Rust checks may fail on Windows with a GNU linker `cdylib` export ordinal error; frontend build and fixture tests still run. When live UI was not viewed, say so clearly.
- `test.sh` at the repo root is an unrelated leftover fragment; do not treat it as a test command.
