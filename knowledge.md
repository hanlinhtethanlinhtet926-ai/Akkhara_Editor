# Akkhara Editor

## What this project is

- Desktop code editor for Akkhara (a Myanmar-first programming language), built with Tauri 2 + TypeScript + Vite.
- Frontend is in `src/`; Rust/Tauri backend is in `src-tauri/` (`src-tauri/src/lib.rs` has Tauri commands such as `pty_spawn`, `pty_write`, `set_workspace`; `src-tauri/src/main.rs` starts the app).
- `index.html` is the app shell: title bar, mobile toolbar, activity bar, sidebar, editor tabs/breadcrumb/split, terminal, Problems panel, status bar.
- `src/main.ts` (~5k lines) is the main app logic: file tree, tabs, CodeMirror 6 editor setup, split editor, minimap, terminal (xterm + DOM term), menus/context menus, search, Git panel, Settings, Problems, lint diagnostics.
- `src/styles.css` holds all styling, including the wavy error underline (`.cm-editor .cm-lintRange-error`, `.cm-lintRange-warning`).
- `src/themes.ts` holds color themes (`THEMES`, `applyTheme`); theme changes also re-apply caret/selection colors.
- Language highlighters: one file per language in `src/` (`akkhara-lang.ts`, `py-lang.ts`, `js-lang.ts`, `rs-lang.ts`, … 26 files). `akkhara-lang.ts` is a StreamLanguage tokenizer for colors only (no AST).
- Akkhara live syntax checker: `src/akkhara-lexer.ts` (tokens; Myanmar marks `၍`, `။` join words; `။`/`;` are terminator tokens, `eof` token at end), `src/akkhara-parser.ts` (rules), `src/akkhara-errors.ts` (Myanmar error messages), `src/akkhara-diag.ts` (adapter `checkAkkhara(text)` used by `main.ts`).
  - Implemented rules: E002 (missing terminator), E003 (unterminated string), E004 (bracket pairs), E006–E029, E097–E099, Phase 4 forms (E068–E077, E084, E093–E095, E100–E102, E106, E109, E118, E137, E150–E158, E180). `E006`/`E007`/`E010` check single-line forms.
  - Messages follow `Error.md`; E002 uses the editor wording `အဆုံးမသတ် '။' မရှိပါ။`.
  - `npm run test:diag` runs the 96 fixtures in `scripts/test-akkhara-diag.mjs`.
- Terminal header left side: `.term-header` has the title on the left and `.term-tools` (shell select + hide/show) on the right. `#term-tabs` is a tab strip below it with `.term-tab` buttons (status dot, label, close `×`), an accent top bar on the active tab, and a green dot when the session is running. The `+` button (`.term-new`) adds a terminal. Closing the last terminal is blocked; `closeTerminalSession` switches to the nearest tab and kills the PTY. Styles in `src/styles.css` (`#term-tabs .term-tab`).
- Debug panel (`renderDebug`, sidebar activity "Debug"): shows the active file name, Debug Run (save + run `akk run` in the terminal), Stop (sends Ctrl+C to the terminal), a status line with error and warning counts from the live checker and compiler problems, a Problems list that jumps to the line on click, and a Watch list. Watch expressions (`x + 1`, `x * 2 + y`) are evaluated against assignments (`x = 1;`) and typed declarations in the active document with `evalAkkharaExpr`; the list is saved in `localStorage.debugWatches`. Watches re-evaluate after edits, on run, and every debug refresh. Styles: `.debug-panel`, `.debug-watch`, `.debug-issue`, `.debug-add` in `src/styles.css`.
- App icon: `src/assets/App_Icon/akk.svg` (same as `public/favicon.svg`, orange square logo) is the title-bar logo (`#app-icon.app-icon` in `index.html`, 22px, in `.menu-area`) and the window favicon (`<link rel="icon">`).
- Alerts: `appAlert(message, title?)` in `src/main.ts` opens the themed modal `showAppAlert` (classes `.modal-backdrop.alert-backdrop`, `.modal-box.alert-box`, `.alert-icon`, `.alert-title`, `.alert-body`, `.alert-ok`; CSS in `src/styles.css`). Do not use `window.alert`; all call sites use `appAlert`. Enter, Escape, OK, or a click on the backdrop closes it.
- File icons: `import.meta.glob` loads every SVG in `src/assets/Files_icon/*.svg` (key = file name without `.svg`) and `src/assets/Folder_icon/*.svg`. `EXT_TO_ICON` maps an extension to an icon key; image extensions map to `image` (`Files_icon/image.svg`). That SVG uses `currentColor`, which shows black inside an `<img>`, so `renderTree` replaces `currentColor` with a light color before setting the icon.
- Source Control panel: `renderGit` (sidebar, activity "Source Control") runs `git` via `@tauri-apps/plugin-shell` `Command.create("git", ["-C", rootPath, ...])`. It shows the current branch, remote URL, staged and unstaged file lists with M/U/D/R badges, a commit message box (Ctrl+Enter commits), and buttons Stage All, Unstage All, Refresh, Pull, Push, Log. Click a file to open it; right-click to Stage/Unstage, Discard Changes, Copy Path, Reveal. Pushing with no remote asks for a URL and adds `origin`. `scheduleGitRefresh()` refreshes the panel after save/new file. Parse helper: `parseGitStatus` (`git status --porcelain=v1 -b`).
- Undefined variables: `checkUndefinedVariables` in `src/akkhara-parser.ts` reports `E035` (Myanmar message in `akkhara-errors.ts`) for an identifier read before it is defined. Scope is best-effort and file level: assignments, typed declarations (`x :int = 1;`), `let/const/var`, function/class names, Myanmar/English function params, class method params and loop names are declared. It skips members after `.`, call names, keywords, builtins and type names, and lines that already have an error, so one bad line does not cascade. A variable defined on a later line also counts as defined.
- Color picker: `colorSwatchPlugin` (CodeMirror widget plugin) shows a small swatch after `#rgb`/`#rgba`/`#rrggbb`/`#rrggbbaa`, `rgb()`, `rgba()`, `hsl()`, `hsla()` values in code files (CSS, HTML, JS/TS, JSON, Python, etc.; `.akk` excluded). Click a swatch to open `.color-plate`: 20 preset colors, native color input (keeps alpha), editable text value, Apply/Enter/Escape. Edits replace the color text and mark the file dirty.
- File explorer: folder expand/collapse state is kept in `expandedDirs` and saved to `localStorage.explorerExpanded`. Toolbar has Open, + File, + Folder, ↻ Refresh, ⇤ Collapse All, ⌖ Reveal active, Run, Build. The filter box filters visible tree rows (`filterTree`). Expanded folders load children recursively with indent guides; active file is marked `.tree-item.active`; keyboard: Up/Down/Home/End select, Enter opens, Left/Right collapses/expands folders. Context menu has New File/Folder, Collapse All, Rename, Delete, Copy Path, Reveal in Explorer.
- Image viewer: png, apng, jpg/jpeg/jfif, gif, webp, bmp, ico, svg, avif, tif/tiff open read-only in `renderImageViewer` (zoom −/+/Fit/1:1, Ctrl+wheel, double-click). Image bytes come from `readFile` (needs `fs:allow-read-file` in `src-tauri/capabilities/default.json`) and show through a Blob URL. Saving is skipped for image tabs. Split pane can show an image too.
- Compiler-backed checks (Phase 5): compiler output stays for E181–E184, runtime codes, and W warnings. `collectProblems` resolves a leading `.akk` path prefix (e.g. `.\b.akk: W001 ...`) or an `akk report` `--- file.akk ---` header, so library-file problems map to the right tab. Warnings use the amber underline (`.cm-lintRange-warning`). The status bar shows `✖` error and `⚠` warning counts (`#status-problems`). The optional setting `akkCheckOnSave` runs `akk <file>` after save (off by default).
- Docs: `Error.md` (Akkhara error code reference), `plan.md` (phased plan for covering all syntax errors), `README.md` (default Tauri template text).

## Commands

- Install dependencies: `npm install`
- Frontend dev server: `npm run dev` (Vite on port 1420, strict port)
- Type check and build frontend: `npm run build` (`tsc && vite build`)
- Syntax-checker fixtures: `npm run test:diag` (`node scripts/test-akkhara-diag.mjs`; Node runs the `.ts` files directly)
- Preview frontend build: `npm run preview`
- Tauri CLI: `npm run tauri` — e.g. `npm run tauri dev`
- Run the app with CDP for UI checks: `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS="--remote-debugging-port=9222" npm run tauri dev`, then read `http://127.0.0.1:9222/json`.
- Rust backend build: `cd src-tauri && cargo build`

## Conventions and gotchas

- `npm run build` runs `tsc` first; the tsconfig is strict and only includes `src/` (`scripts/` is not type-checked).
- File paths use platform separators; helper functions `pathSep` and `joinPath` handle this.
- Open files and the active path are remapped after rename or move operations.
- Context menus and top menus use the shared `showMenu(ev, items)` helper.
- Terminal sessions use `TermSession`, `terminals`, `activeTerminal`, and `generation` for multi-terminal support.
- Problems entries: `{ code, line, col?, hint?, text, file? }`. `collectProblems` parses compiler output (`E### လိုင်း N` lines, `line N| ...` code frame, `↑` caret column, hint line). `diagnosticsFor` merges live problems with compiler problems and drops a compiler entry when a live one has the same `code:line`. Live problems are kept for the main and split views.
- The `akk` compiler reports only the first error and stops; the editor linter must show all errors.
- The installed compiler `akk 3.1.15` rejects `x = 1။` (only `;`); the editor follows `Error.md` and accepts `။` too.
- Some error rows in `Error.md` give only English hints (e.g. E005, E021, E069); get the Myanmar wording before enabling those rules.
- Settings live in `localStorage`: `editorSettings`, `termSettings`, `akkPath` (compiler path, default `akk`), and `lastRootPath` (restored at startup).
- Editor design extensions (cursor style, smooth caret, caret/selection color, minimap, bracket colorization, indent guides, breadcrumb, folding, inline diagnostics, split editor) are CodeMirror 6 extensions/decorations in `main.ts`.
- Minimap is a canvas with syntax colors, viewport drag/click, tooltip, cursor/error markers, width/side settings.
- Mobile layout lives in `@media (max-width: 820px)`; the mobile toolbar/drawer only appears there, and desktop behavior must not change.
- Git panel uses `@tauri-apps/plugin-shell` `Command.create('git', ...)`. `src-tauri/capabilities/default.json` allows `shell:allow-execute` for `git` and window creation for "New Window".
- Accent color overrides `--accent` and is re-applied on theme change.
- CRLF/LF warnings on commit are expected in this repo (core.autocrlf=true on Windows).
- GitHub remote is `https://github.com/hanlinhtethanlinhtet926-ai/Akkhara_Editor.git` on branch `main`. Commit/push only when the user asks.
- `test.sh` at the repo root is an unrelated leftover fragment; do not treat it as a test command.
