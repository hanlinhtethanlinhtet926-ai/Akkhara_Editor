import { getCurrentWindow } from "@tauri-apps/api/window";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import {
  open as openDialog,
  save as saveDialog,
  confirm as confirmDialog,
} from "@tauri-apps/plugin-dialog";
import {
  readFile,
  readTextFile,
  writeTextFile,
  readDir,
  mkdir,
  remove,
  rename,
  writeFile,
  exists,
  watch,
} from "@tauri-apps/plugin-fs";
import { open as openPath } from "@tauri-apps/plugin-shell";
import { Command } from "@tauri-apps/plugin-shell";
import { EditorView } from "codemirror";
import {
  highlightActiveLine,
  lineNumbers,
  keymap,
  ViewPlugin,
  Decoration,
  WidgetType,
  highlightWhitespace,
} from "@codemirror/view";
import {
  EditorState,
  EditorSelection,
  RangeSetBuilder,
} from "@codemirror/state";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { akkharaLanguage, akkharaHighlighting } from "./akkhara-lang";
import { applyStaticLanguage, getLanguage, setLanguage, tr } from "./i18n";
import { checkAkkhara } from "./akkhara-diag";
import { htmlLanguage, htmlHighlighting } from "./html-lang";
import { pyLanguage, pyHighlighting } from "./py-lang";
import { jsLanguage, jsHighlighting } from "./js-lang";
import { cssLanguage, cssHighlighting } from "./css-lang";
import { rsLanguage, rsHighlighting } from "./rs-lang";
import { javaLanguage, javaHighlighting } from "./java-lang";
import { phpLanguage, phpHighlighting } from "./php-lang";
import { cppLanguage, cppHighlighting } from "./cpp-lang";
import { csharpLanguage, csharpHighlighting } from "./csharp-lang";
import { shLanguage, shHighlighting } from "./sh-lang";
import { ps1Language, ps1Highlighting } from "./ps1-lang";
import { batLanguage, batHighlighting } from "./bat-lang";
import { dartLanguage, dartHighlighting } from "./dart-lang";
import { fsharpLanguage, fsharpHighlighting } from "./fsharp-lang";
import { goLanguage, goHighlighting } from "./go-lang";
import { gitLanguage, gitHighlighting } from "./git-lang";
import { fortranLanguage, fortranHighlighting } from "./fortran-lang";
import { kotlinLanguage, kotlinHighlighting } from "./kotlin-lang";
import { juleLanguage, juleHighlighting } from "./jule-lang";
import { nimLanguage, nimHighlighting } from "./nim-lang";
import { luaLanguage, luaHighlighting } from "./lua-lang";
import { luauLanguage, luauHighlighting } from "./luau-lang";
import { jsonLanguage, jsonHighlighting } from "./json-lang";
import { juliaLanguage, juliaHighlighting } from "./julia-lang";
import { perlLanguage, perlHighlighting } from "./perl-lang";
import { ocamlLanguage, ocamlHighlighting } from "./ocaml-lang";
import { THEMES, applyTheme } from "./themes";
import {
  indentWithTab,
  insertNewlineAndIndent,
  undo,
  redo,
  history,
  historyKeymap,
  selectAll,
  addCursorAbove,
  addCursorBelow,
  selectLine,
  selectParentSyntax,
  selectMatchingBracket,
  cursorDocStart,
  cursorDocEnd,
  cursorMatchingBracket,
} from "@codemirror/commands";
import {
  indentUnit,
  bracketMatching,
  codeFolding,
  foldGutter,
  foldKeymap,
  syntaxTree,
} from "@codemirror/language";
import { highlightTree, tags, type Tag } from "@lezer/highlight";
import { setDiagnostics, type Diagnostic } from "@codemirror/lint";
import {
  openSearchPanel,
  selectNextOccurrence,
  selectSelectionMatches,
  search,
  searchKeymap,
} from "@codemirror/search";
import fileIconUrl from "./assets/file.svg";

import {
  autocompletion,
  acceptCompletion,
  completionKeymap,
  closeBrackets,
  closeBracketsKeymap,
} from "@codemirror/autocomplete";

const fileIconModules = import.meta.glob("./assets/Files_icon/*.svg", {
  eager: true,
  import: "default",
}) as Record<string, string>;
const folderIconModules = import.meta.glob("./assets/Folder_icon/*.svg", {
  eager: true,
  import: "default",
}) as Record<string, string>;

const fileIconByBase: Record<string, string> = {};
for (const [p, url] of Object.entries(fileIconModules)) {
  const base = p
    .split("/")
    .pop()!
    .replace(/\.svg$/i, "")
    .toLowerCase();
  fileIconByBase[base] = url;
}
const folderIconByBase: Record<string, string> = {};
for (const [p, url] of Object.entries(folderIconModules)) {
  const base = p
    .split("/")
    .pop()!
    .replace(/\.svg$/i, "")
    .toLowerCase();
  folderIconByBase[base] = url;
}

const EXT_TO_ICON: Record<string, string> = {
  js: "js",
  jsx: "js",
  ts: "typescript",
  tsx: "typescript",
  json: "json",
  md: "markdown",
  py: "python",
  rs: "rust",
  html: "html",
  htm: "html",
  css: "css",
  go: "go",
  java: "java",
  c: "c",
  h: "c",
  cpp: "cplusplus",
  cc: "cplusplus",
  cxx: "cplusplus",
  hpp: "cplusplus",
  cs: "csharp",
  php: "php",
  rb: "ruby",
  swift: "swift",
  kt: "kotlin",
  kts: "kotlin",
  lua: "lua",
  sh: "bash",
  bash: "bash",
  bat: "batchfile",
  cmd: "batchfile",
  ps1: "powershell",
  akk: "akk",
  doc: "doc",
  docx: "doc",
  png: "image",
  apng: "image",
  jpg: "image",
  jpeg: "image",
  jfif: "image",
  gif: "image",
  webp: "image",
  bmp: "image",
  ico: "image",
  svg: "image",
  avif: "image",
  tif: "image",
  tiff: "image",
};

function pathSep(p: string) {
  return p.indexOf("\\") >= 0 ? "\\" : "/";
}
function joinPath(dir: string, name: string) {
  return dir.replace(/[\\/]+$/, "") + pathSep(dir) + name;
}

// Compare two paths ignoring slash direction and case (Windows paths).
function sameFile(a: string, b: string): boolean {
  if (!a || !b) return false;
  const n = (p: string) =>
    p.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  return n(a) === n(b);
}

// Resolve a compiler-reported path (for example ".\\lib\\b.akk") against the
// active file or the workspace root.
function resolveCompilerPath(raw: string, baseFile?: string): string {
  let p = raw.trim().replace(/^["']|["']$/g, "");
  const abs =
    /^[A-Za-z]:[\\/]/.test(p) || p.startsWith("/") || p.startsWith("\\\\");
  if (!abs) {
    const baseDir = baseFile
      ? baseFile.replace(/[\\/][^\\/]*$/, "")
      : rootPath || "";
    if (baseDir) p = joinPath(baseDir, p.replace(/^\.[\\/]+/, ""));
  }
  const sep = pathSep(p);
  const prefix = /^[A-Za-z]:[\\/]/.test(p)
    ? p.slice(0, 3)
    : p.startsWith("/")
      ? "/"
      : "";
  const out: string[] = [];
  for (const seg of p.slice(prefix.length).split(/[\\/]+/)) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      if (out.length) out.pop();
      continue;
    }
    out.push(seg);
  }
  return prefix + out.join(sep);
}

function iconForEntry(name: string, isDir: boolean): string {
  if (isDir) return "emoji:📁";
  const lower = name.toLowerCase();
  // git-related files use the uploaded git icon
  if (
    lower.startsWith(".git") ||
    lower === "gitignore" ||
    lower === "gitattributes" ||
    lower === "gitmodules"
  ) {
    if (fileIconByBase["git"]) return fileIconByBase["git"];
  }
  const ext = (name.split(".").pop() || "").toLowerCase();
  // toml files use the settings emoji
  if (ext === "toml") return "emoji:⚙️";
  const baseName = EXT_TO_ICON[ext];
  if (baseName && fileIconByBase[baseName]) return fileIconByBase[baseName];
  if (fileIconByBase[ext]) return fileIconByBase[ext];
  return fileIconUrl;
}

const APP_VERSION = "1.3.4";
const WINDOW_LAYOUT_KEY = "windowLayout";
type SavedWindowLayout = {
  width?: number;
  height?: number;
  maximized?: boolean;
  sidebarWidth?: number;
  terminalHeight?: number;
  openTabs?: string[];
  activeTab?: string;
};
type LaunchTarget = { path: string; is_dir: boolean };
let layoutReady = false;
let layoutSaveTimer: number | null = null;
let appWindow: ReturnType<typeof getCurrentWindow> | null = null;
try {
  appWindow = getCurrentWindow();
} catch {}

// Apply the saved theme before the first paint
try {
  applyTheme(localStorage.getItem("theme") || "lacquer");
} catch {
  applyTheme("lacquer");
}
try {
  const fs = localStorage.getItem("editorFontSize");
  if (fs)
    document.documentElement.style.setProperty("--editor-font-size", fs + "px");
} catch {}
try {
  const ef = localStorage.getItem("editorFontFamily");
  if (ef)
    document.documentElement.style.setProperty("--editor-font-family", ef);
} catch {}
try {
  const elh = localStorage.getItem("editorLineHeight");
  if (elh)
    document.documentElement.style.setProperty("--editor-line-height", elh);
} catch {}
try {
  const els = localStorage.getItem("editorLetterSpacing");
  if (els)
    document.documentElement.style.setProperty(
      "--editor-letter-spacing",
      els + "px",
    );
} catch {}
try {
  const ts = localStorage.getItem("termFontSize");
  if (ts)
    document.documentElement.style.setProperty("--term-font-size", ts + "px");
} catch {}
try {
  applyTermSettings();
} catch {}

document
  .getElementById("btn-min")
  ?.addEventListener("click", () => appWindow?.minimize());
document
  .getElementById("btn-max")
  ?.addEventListener("click", () => appWindow?.toggleMaximize());
document
  .getElementById("btn-close")
  ?.addEventListener("click", () => appWindow?.close());
document
  .getElementById("btn-split")
  ?.addEventListener("click", () => toggleSplitEditor());

// Mobile toolbar
function toggleMobileSidebar(open?: boolean) {
  const app = document.getElementById("app");
  if (!app) return;
  const next = open ?? !app.classList.contains("mobile-sidebar-open");
  app.classList.toggle("mobile-sidebar-open", next);
  const filesBtn = document.getElementById("mob-files");
  filesBtn?.classList.toggle("active", next);
  filesBtn?.setAttribute("aria-expanded", String(next));
}
document
  .getElementById("mob-files")
  ?.addEventListener("click", () => toggleMobileSidebar());
document.getElementById("mob-open")?.addEventListener("click", () => {
  toggleMobileSidebar(false);
  openFolder();
});
document.getElementById("mob-save")?.addEventListener("click", () => {
  saveActive();
});
document.getElementById("mob-split")?.addEventListener("click", () => {
  toggleSplitEditor();
});
document.getElementById("sidebar-content")?.addEventListener("click", (e) => {
  const t = e.target as HTMLElement | null;
  if (t && t.closest(".tree-item") && !t.closest(".tree-folder"))
    toggleMobileSidebar(false);
});

// Activity bar switching
const activityTitles: Record<string, string> = {
  explorer: "Explorer",
  search: "Search",
  git: "Source Control",
  debug: "Debug",
  terminal: "Terminal",
  settings: "Settings",
};
document.querySelectorAll(".act-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document
      .querySelectorAll(".act-btn")
      .forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const act = (btn as HTMLElement).dataset.act || "explorer";
    const title = document.getElementById("sidebar-title");
    if (title) title.textContent = tr(activityTitles[act] || act);
    renderSidebar(act);
    if (window.matchMedia("(max-width: 820px)").matches)
      toggleMobileSidebar(true);
  });
});

const sidebarActOrder = [
  "explorer",
  "search",
  "git",
  "debug",
  "terminal",
  "settings",
];
let sidebarCurrentAct = "";
function renderSidebar(act: string) {
  const c = document.getElementById("sidebar-content");
  if (!c) return;
  const changed = sidebarCurrentAct !== act;
  const prevIdx = sidebarActOrder.indexOf(sidebarCurrentAct);
  const nextIdx = sidebarActOrder.indexOf(act);
  const dir =
    changed && prevIdx >= 0 && nextIdx >= 0 && nextIdx !== prevIdx
      ? nextIdx > prevIdx
        ? "from-right"
        : "from-left"
      : "";
  sidebarCurrentAct = act;
  c.classList.remove("debug-panel");
  c.innerHTML = "";
  if (act === "explorer") renderExplorer(c);
  else if (act === "search") renderSearch(c);
  else if (act === "git") renderGit(c);
  else if (act === "debug") renderDebug(c);
  else if (act === "settings") renderSettings(c);
  else c.textContent = act;
  if (changed) {
    c.classList.remove("sidebar-panel-enter", "from-left", "from-right");
    void c.offsetWidth;
    c.classList.add("sidebar-panel-enter");
    if (dir) c.classList.add(dir);
  }
}

function refreshAppLanguageUI() {
  applyStaticLanguage();
  const active = document.querySelector(".act-btn.active") as HTMLElement | null;
  const act = active?.dataset.act || "explorer";
  const title = document.getElementById("sidebar-title");
  if (title) title.textContent = tr(activityTitles[act] || act);
  renderSidebar(act);
  renderProblemsPanel();
  for (const sess of terminals) {
    sess.input.placeholder = tr("Type a command and press Enter");
  }
  const toggle = document.getElementById("term-toggle");
  if (toggle) toggle.textContent = tr(terminalVisible ? "hide" : "show");
  updateStatusBar();
}

// Resizers (sidebar width, terminal height, problems width)
const resizer = document.getElementById("resizer-vs");
const sidebar = document.getElementById("sidebar");
const activitybar = document.getElementById("activitybar");
const editorColumn = document.getElementById("editor-column");
const mainEl = document.getElementById("main");
const bottomRow = document.getElementById("bottom-row");
const problemsPanel = document.getElementById("problems-panel");
const resizerH = document.getElementById("resizer-h");
const resizerHP = document.getElementById("resizer-hp");

type DragKind = "sidebar" | "terminal" | "problems" | null;
let dragKind: DragKind = null;
let dragStartX = 0;
let dragStartY = 0;
let dragStartSize = 0;
let dragMax = 0;
let dragRaf = 0;
let dragTargetX = 0;
let dragTargetY = 0;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}
function sidebarMaxWidth() {
  const mainW = mainEl ? mainEl.clientWidth : window.innerWidth;
  const actW = activitybar ? activitybar.getBoundingClientRect().width : 115;
  return Math.max(180, mainW - actW - 400);
}
function terminalMaxHeight() {
  return Math.max(110, (editorColumn ? editorColumn.clientHeight : 620) - 220);
}
function problemsMaxWidth() {
  return Math.max(130, (bottomRow ? bottomRow.clientWidth : 600) - 248);
}
function applySidebarWidth(w: number) {
  if (!sidebar) return;
  sidebar.style.width = clamp(w, 180, sidebarMaxWidth()) + "px";
}
function applyTerminalHeight(h: number) {
  if (!bottomRow || !editorColumn) return;
  bottomRow.style.height = clamp(h, 110, terminalMaxHeight()) + "px";
}
function fitTerminalCanvas() {
  if (!bottomRow || !termOutput) return;
  const lineCount = Math.max(1, termState.lines.length);
  const lineH = 27;
  const headerH = 34;
  const tabsH = 30;
  const inputH = 34;
  const padding = 16;
  const desired = headerH + tabsH + inputH + padding + lineCount * lineH;
  const max = Math.max(
    110,
    (editorColumn ? editorColumn.clientHeight : 400) - 220,
  );
  applyTerminalHeight(clamp(desired, 110, max));
}
function applyProblemsWidth(w: number) {
  if (!problemsPanel || !bottomRow) return;
  problemsPanel.style.width = clamp(w, 130, problemsMaxWidth()) + "px";
}

function applyDrag() {
  if (!dragKind) return;
  if (dragKind === "sidebar" && sidebar) {
    sidebar.style.width =
      clamp(dragStartSize + (dragTargetX - dragStartX), 180, dragMax) + "px";
  } else if (dragKind === "terminal" && bottomRow) {
    bottomRow.style.height =
      clamp(dragStartSize - (dragTargetY - dragStartY), 110, dragMax) + "px";
  } else if (dragKind === "problems" && problemsPanel) {
    problemsPanel.style.width =
      clamp(dragStartSize - (dragTargetX - dragStartX), 130, dragMax) + "px";
  }
}

function scheduleDragApply() {
  if (dragRaf) return;
  dragRaf = requestAnimationFrame(() => {
    dragRaf = 0;
    applyDrag();
  });
}

function startDrag(kind: DragKind, e: MouseEvent) {
  if (dragRaf) {
    cancelAnimationFrame(dragRaf);
    dragRaf = 0;
  }
  dragKind = kind;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  dragTargetX = e.clientX;
  dragTargetY = e.clientY;
  // Measure the limits once so mousemove does not force layout every time.
  if (kind === "sidebar" && sidebar) {
    dragStartSize = sidebar.getBoundingClientRect().width;
    dragMax = sidebarMaxWidth();
  } else if (kind === "terminal" && bottomRow) {
    dragStartSize = bottomRow.getBoundingClientRect().height;
    dragMax = terminalMaxHeight();
  } else if (kind === "problems" && problemsPanel) {
    dragStartSize = problemsPanel.getBoundingClientRect().width;
    dragMax = problemsMaxWidth();
  }
  document.body.style.cursor =
    kind === "terminal" ? "row-resize" : "col-resize";
  document.body.style.userSelect = "none";
  document.body.classList.add("resizing");
  e.preventDefault();
}

resizer?.addEventListener("mousedown", (e) => startDrag("sidebar", e));
resizerH?.addEventListener("mousedown", (e) => startDrag("terminal", e));
resizerHP?.addEventListener("mousedown", (e) => startDrag("problems", e));

window.addEventListener("mousemove", (e) => {
  if (!dragKind) return;
  // Only remember the pointer; apply the size at most once per frame.
  dragTargetX = e.clientX;
  dragTargetY = e.clientY;
  scheduleDragApply();
});
window.addEventListener("mouseup", () => {
  if (!dragKind) return;
  if (dragRaf) {
    cancelAnimationFrame(dragRaf);
    dragRaf = 0;
  }
  applyDrag();
  dragKind = null;
  document.body.style.cursor = "";
  document.body.style.userSelect = "";
  document.body.classList.remove("resizing");
  scheduleMinimapDraw();
  scheduleWindowLayoutSave();
});

// Keep manually resized panels inside the window when the window is resized
window.addEventListener("resize", () => {
  if (sidebar && sidebar.style.width)
    applySidebarWidth(parseFloat(sidebar.style.width));
  if (bottomRow && bottomRow.style.height)
    applyTerminalHeight(parseFloat(bottomRow.style.height));
  if (problemsPanel && problemsPanel.style.width)
    applyProblemsWidth(parseFloat(problemsPanel.style.width));
  scheduleWindowLayoutSave();
});

function loadWindowLayout(): SavedWindowLayout {
  try {
    const raw = JSON.parse(localStorage.getItem(WINDOW_LAYOUT_KEY) || "{}");
    return raw && typeof raw === "object" ? (raw as SavedWindowLayout) : {};
  } catch {
    return {};
  }
}

function baseNameOfPath(p: string) {
  return p.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || p;
}

function parentDirOfPath(p: string) {
  const norm = p.replace(/[\\/]+$/, "");
  const idx = Math.max(norm.lastIndexOf("/"), norm.lastIndexOf("\\"));
  if (idx < 0) return "";
  if (idx === 0) return norm.slice(0, 1);
  const parent = norm.slice(0, idx);
  if (/^[A-Za-z]:$/.test(parent)) return parent + norm[idx];
  return parent;
}

async function persistWindowLayout() {
  if (!layoutReady) return;
  const data = loadWindowLayout();
  if (sidebar) {
    const w = parseFloat(sidebar.style.width);
    if (Number.isFinite(w) && w > 0) data.sidebarWidth = w;
  }
  if (bottomRow) {
    const h = parseFloat(bottomRow.style.height);
    if (Number.isFinite(h) && h > 0) data.terminalHeight = h;
  }
  data.openTabs = [...openFiles.keys()].filter((p) => !p.startsWith("untitled:"));
  if (activePath && !activePath.startsWith("untitled:") && openFiles.has(activePath)) {
    data.activeTab = activePath;
  } else {
    delete data.activeTab;
  }
  if (appWindow) {
    try {
      const maximized = await appWindow.isMaximized();
      data.maximized = maximized;
      if (!maximized) {
        const size = await appWindow.innerSize();
        const scale = await appWindow.scaleFactor();
        data.width = Math.round(size.width / scale);
        data.height = Math.round(size.height / scale);
      }
    } catch {}
  }
  try {
    localStorage.setItem(WINDOW_LAYOUT_KEY, JSON.stringify(data));
  } catch {}
}

function scheduleWindowLayoutSave() {
  if (!layoutReady) return;
  if (layoutSaveTimer !== null) window.clearTimeout(layoutSaveTimer);
  layoutSaveTimer = window.setTimeout(() => {
    layoutSaveTimer = null;
    void persistWindowLayout();
  }, 300);
}

async function restoreWindowLayout() {
  const data = loadWindowLayout();
  if (typeof data.sidebarWidth === "number")
    applySidebarWidth(data.sidebarWidth);
  if (typeof data.terminalHeight === "number")
    applyTerminalHeight(data.terminalHeight);
  if (!appWindow) return;
  try {
    if (
      data.maximized === false &&
      typeof data.width === "number" &&
      typeof data.height === "number"
    ) {
      await appWindow.setSize(
        new LogicalSize(
          Math.max(800, Math.round(data.width)),
          Math.max(560, Math.round(data.height)),
        ),
      );
      await appWindow.center();
    } else {
      await appWindow.maximize();
    }
  } catch {}
}

// ---- State ----
let rootPath: string | null = null;
let unwatchFolder: (() => void) | null = null;
let refreshTimer: number | null = null;

function scheduleRefreshTree() {
  if (refreshTimer !== null) return;
  refreshTimer = window.setTimeout(async () => {
    refreshTimer = null;
    const tree = document.getElementById("file-tree");
    if (tree && rootPath) await renderTree(tree, rootPath);
  }, 400);
}

async function startWatchingFolder(path: string) {
  if (unwatchFolder) {
    try {
      unwatchFolder();
    } catch {}
    unwatchFolder = null;
  }
  if (!path) return;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      unwatchFolder = await watch(path, () => scheduleRefreshTree(), {
        recursive: true,
        delayMs: 300,
      });
      return;
    } catch (e) {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 300));
        continue;
      }
      console.warn("watch failed:", e);
    }
  }
}

// Restore the last opened folder at startup. Retry once, then clear a stale path.
async function restoreSavedFolder() {
  const saved = localStorage.getItem("lastRootPath");
  if (!saved) return;
  let ok = false;
  for (let attempt = 0; attempt < 2 && !ok; attempt++) {
    try {
      await readDir(saved);
      ok = true;
    } catch (e) {
      console.warn("saved folder is not readable:", e);
      if (attempt === 0) await new Promise((r) => setTimeout(r, 300));
    }
  }
  if (!ok) {
    try {
      localStorage.removeItem("lastRootPath");
    } catch {}
    removeRecentFolder(saved);
    rootPath = null;
    try {
      await invoke("set_workspace", { path: null });
    } catch {}
    return;
  }
  rootPath = saved;
  addRecentFolder(saved);
  try {
    await invoke("set_workspace", { path: saved });
  } catch {}
  await startWatchingFolder(saved);
}

const RECENT_FOLDERS_KEY = "recentFolders";

function loadRecentFolders(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_FOLDERS_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((p: unknown): p is string => typeof p === "string" && p.length > 0);
  } catch {
    return [];
  }
}

function saveRecentFolders(paths: string[]) {
  try {
    localStorage.setItem(RECENT_FOLDERS_KEY, JSON.stringify(paths.slice(0, 10)));
  } catch {}
  void syncTrayRecent();
}

async function syncTrayRecent() {
  try {
    await invoke("update_tray_recent", {
      paths: loadRecentFolders().slice(0, 5),
    });
  } catch {}
}

function addRecentFolder(path: string) {
  const clean = path.replace(/[\\/]+$/, "") || path;
  const next = [clean, ...loadRecentFolders().filter((p) => !sameFile(p, clean))];
  saveRecentFolders(next);
}

function removeRecentFolder(path: string) {
  saveRecentFolders(
    loadRecentFolders().filter((p) => !sameFile(p, path)),
  );
}

export async function stopWatchingFolder() {
  if (unwatchFolder) {
    try {
      unwatchFolder();
    } catch {}
    unwatchFolder = null;
  }
  if (refreshTimer !== null) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
}
interface OpenFile {
  path: string;
  name: string;
  content: string;
  dirty: boolean;
}
const openFiles = new Map<string, OpenFile>();
let renderedTabPaths = new Set<string>();
let activePath: string | null = null;
const selectedPaths = new Set<string>();
let selectionAnchorPath: string | null = null;
let draggedPaths: string[] = [];
let explorerClipboard: { mode: "copy" | "cut"; paths: string[] } | null =
  null;
type InlineRenameState = {
  path: string;
  isDir: boolean;
  oldName: string;
  item: HTMLElement;
  input: HTMLInputElement;
  nameEl: HTMLElement;
  done: boolean;
};
let activeRename: InlineRenameState | null = null;
let editorView: EditorView | null = null;
let minimapCanvas: HTMLCanvasElement | null = null;
let minimapObserver: ResizeObserver | null = null;
let minimapRaf = 0;
let splitView: EditorView | null = null;
let splitEnabled = false;
let splitPath: string | null = null;
let focusedPane: "main" | "split" = "main";
updateSplitButton();

// ---- Explorer ----
const expandedDirs = new Set<string>();
let explorerFilter = "";
try {
  const savedExp = JSON.parse(localStorage.getItem("explorerExpanded") || "[]");
  if (Array.isArray(savedExp)) {
    for (const d of savedExp) if (typeof d === "string") expandedDirs.add(d);
  }
} catch {}
function saveExpandedDirs() {
  try {
    localStorage.setItem(
      "explorerExpanded",
      JSON.stringify([...expandedDirs].slice(-300)),
    );
  } catch {}
}

// Hide tree rows that do not match the filter. Keep folders with matching children.
function filterTree(container: HTMLElement, q: string): boolean {
  let any = false;
  const kids = Array.from(container.children) as HTMLElement[];
  for (let i = 0; i < kids.length; i++) {
    const el = kids[i];
    if (!el.classList.contains("tree-item")) continue;
    const name = (el.dataset.name || "").toLowerCase();
    const selfMatch = !q || name.includes(q);
    const next = kids[i + 1];
    if (next && next.classList.contains("tree-children")) {
      const childMatch = filterTree(next, q);
      const show = selfMatch || childMatch;
      el.style.display = show ? "" : "none";
      next.style.display = childMatch ? "" : "none";
      any = any || show;
    } else {
      el.style.display = selfMatch ? "" : "none";
      any = any || selfMatch;
    }
  }
  return any;
}

async function refreshExplorer() {
  const tree = document.getElementById("file-tree");
  if (!tree || !rootPath) return;
  await renderTree(tree, rootPath);
  highlightActiveTreeItem();
}

function highlightActiveTreeItem() {
  const tree = document.getElementById("file-tree");
  if (!tree) return;
  tree
    .querySelectorAll(".tree-item.active")
    .forEach((el) => el.classList.remove("active"));
  if (!activePath) return;
  const items = Array.from(
    tree.querySelectorAll(".tree-item"),
  ) as HTMLElement[];
  const el = items.find((it) => it.dataset.path === activePath);
  if (el) el.classList.add("active");
}

function expandAncestors(path: string) {
  if (!rootPath) return;
  const root = rootPath.replace(/[\\/]+$/, "");
  if (!path.startsWith(root)) return;
  const rest = path.slice(root.length).replace(/^[\\/]+/, "");
  const parts = rest.split(/[\\/]/);
  const sep = pathSep(rootPath);
  let cur = root;
  for (let i = 0; i < parts.length - 1; i++) {
    cur = cur + sep + parts[i];
    expandedDirs.add(cur);
  }
  saveExpandedDirs();
}

function revealActiveInExplorer() {
  if (!activePath) return;
  expandAncestors(activePath);
  void refreshExplorer().then(() => {
    const tree = document.getElementById("file-tree");
    const el = tree?.querySelector(".tree-item.active") as HTMLElement | null;
    el?.scrollIntoView({ block: "center" });
  });
}

function selectTreeItem(el: HTMLElement) {
  selectedPaths.clear();
  document
    .querySelectorAll(".tree-item.selected")
    .forEach((x) => x.classList.remove("selected"));
  const p = el.dataset.path;
  if (p) {
    selectedPaths.add(p);
    el.classList.add("selected");
    selectionAnchorPath = p;
  }
  el.scrollIntoView({ block: "nearest" });
}

function clearExplorerDragState() {
  draggedPaths = [];
  document.getElementById("explorer-drag-badge")?.remove();
  document
    .querySelectorAll(".tree-item.dragging")
    .forEach((el) => el.classList.remove("dragging"));
  document
    .querySelectorAll(".tree-item.drag-over")
    .forEach((el) => el.classList.remove("drag-over"));
  document.getElementById("file-tree")?.classList.remove("drop-root");
}

function showExplorerDragBadge(x: number, y: number) {
  if (draggedPaths.length === 0) return;
  let badge = document.getElementById("explorer-drag-badge");
  if (!badge) {
    badge = document.createElement("div");
    badge.id = "explorer-drag-badge";
    badge.className = "explorer-drag-badge";
    document.body.appendChild(badge);
  }
  badge.textContent =
    draggedPaths.length === 1
      ? tr("1 item")
      : draggedPaths.length + " " + tr("items");
  const left = Math.max(4, Math.min(window.innerWidth - 100, x + 12));
  const top = Math.max(4, Math.min(window.innerHeight - 32, y + 12));
  badge.style.left = left + "px";
  badge.style.top = top + "px";
}

window.addEventListener(
  "dragover",
  (ev) => {
    if (draggedPaths.length) showExplorerDragBadge(ev.clientX, ev.clientY);
  },
  true,
);

async function renderExplorer(c: HTMLElement) {
  c.innerHTML = "";
  if (!rootPath) {
    const empty = document.createElement("div");
    empty.className = "explorer-empty";
    const title = document.createElement("div");
    title.className = "explorer-empty-title";
    title.textContent = tr("Welcome to Akkhara Editor");
    const msg = document.createElement("div");
    msg.className = "explorer-empty-text";
    msg.textContent = tr("No folder opened.");
    const btn = document.createElement("button");
    btn.className = "tool-btn";
    btn.textContent = tr("Open Folder");
    btn.addEventListener("click", openFolder);
    empty.append(title, msg, btn);
    const recents = loadRecentFolders();
    if (recents.length) {
      const heading = document.createElement("div");
      heading.className = "recent-folders-title";
      heading.textContent = tr("Recent Folders");
      empty.appendChild(heading);
      const list = document.createElement("div");
      list.className = "recent-folders";
      for (const p of recents) {
        const row = document.createElement("button");
        row.type = "button";
        row.className = "recent-folder";
        row.title = p;
        const name = document.createElement("span");
        name.className = "recent-folder-name";
        name.textContent = p.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || p;
        const pathEl = document.createElement("span");
        pathEl.className = "recent-folder-path";
        pathEl.textContent = p;
        row.append(name, pathEl);
        row.addEventListener("click", () => void openRecentFolder(p));
        list.appendChild(row);
      }
      empty.appendChild(list);
    }
    c.appendChild(empty);
    return;
  }
  const pathEl = document.createElement("div");
  pathEl.className = "sidebar-path";
  pathEl.textContent = rootPath;
  pathEl.title = rootPath;
  c.appendChild(pathEl);

  const toolbar = document.createElement("div");
  toolbar.className = "explorer-toolbar";
  const addTool = (label: string, title: string, fn: () => void) => {
    const b = document.createElement("button");
    b.textContent = label;
    b.title = title;
    b.className = "tool-btn";
    b.addEventListener("click", fn);
    toolbar.appendChild(b);
  };
  addTool(tr("Open"), tr("Open another folder"), openFolder);
  addTool("⌕", tr("Search files"), () => {
    (
      document.querySelector('.act-btn[data-act="search"]') as HTMLElement | null
    )?.click();
  });
  addTool(tr("+ File"), tr("New file in root folder"), newFile);
  addTool(tr("+ Folder"), tr("New folder in root folder"), newFolder);
  addTool("↻", tr("Refresh explorer"), () => void refreshExplorer());
  addTool("⇤", tr("Collapse all folders"), () => {
    expandedDirs.clear();
    saveExpandedDirs();
    void refreshExplorer();
  });
  addTool("⌖", tr("Reveal active file"), revealActiveInExplorer);
  addTool(tr("▶ Run"), tr("Run active file"), runFile);
  addTool(tr("Build"), tr("Build active file"), buildFile);
  c.appendChild(toolbar);

  const filter = document.createElement("input");
  filter.type = "text";
  filter.className = "explorer-filter";
  filter.placeholder = tr("Filter files…");
  filter.value = explorerFilter;
  filter.spellcheck = false;
  filter.addEventListener("input", () => {
    explorerFilter = filter.value;
    const t = document.getElementById("file-tree");
    if (t) filterTree(t, explorerFilter.trim().toLowerCase());
  });
  c.appendChild(filter);

  const tree = document.createElement("div");
  tree.id = "file-tree";
  tree.tabIndex = 0;
  tree.addEventListener("dragover", (ev) => {
    ev.preventDefault();
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
    const target = (ev.target as HTMLElement)?.closest?.(
      ".tree-item",
    ) as HTMLElement | null;
    document
      .querySelectorAll(".tree-item.drag-over")
      .forEach((el) => el.classList.remove("drag-over"));
    if (target && target.classList.contains("tree-folder"))
      target.classList.add("drag-over");
  });
  tree.addEventListener("dragleave", (ev) => {
    if (ev.target === tree)
      document
        .querySelectorAll(".tree-item.drag-over")
        .forEach((el) => el.classList.remove("drag-over"));
  });
  tree.addEventListener("drop", async (ev) => {
    ev.preventDefault();
    document
      .querySelectorAll(".tree-item.drag-over")
      .forEach((el) => el.classList.remove("drag-over"));
    const target = (ev.target as HTMLElement)?.closest?.(
      ".tree-item",
    ) as HTMLElement | null;
    if (!target || !target.classList.contains("tree-folder")) return;
    const dest = target.dataset.path;
    if (!dest) return;
    await dropPathsIntoFolder(dest, ev.dataTransfer?.getData("text/plain"));
  });
  // Keyboard: arrows select, Enter opens, Left/Right collapse/expand folders.
  tree.addEventListener("keydown", (ev) => {
    if (ev.key === "F2") {
      const anchor =
        selectionAnchorPath && selectedPaths.has(selectionAnchorPath)
          ? selectionAnchorPath
          : selectedPaths.size
            ? [...selectedPaths][selectedPaths.size - 1]
            : null;
      if (anchor) {
        const el = (
          Array.from(tree.querySelectorAll(".tree-item")) as HTMLElement[]
        ).find((it) => it.dataset.path === anchor);
        if (el?.dataset.path) {
          ev.preventDefault();
          startInlineRename(
            el.dataset.path,
            el.classList.contains("tree-folder"),
          );
          return;
        }
      }
    }
    if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey) {
      const k = ev.key.toLowerCase();
      if (k === "c" && selectedPaths.size) {
        ev.preventDefault();
        ev.stopPropagation();
        void copySelectedPaths();
        return;
      }
      if (k === "x" && selectedPaths.size) {
        ev.preventDefault();
        ev.stopPropagation();
        void cutSelectedPaths();
        return;
      }
      if (k === "v" && explorerClipboard) {
        ev.preventDefault();
        ev.stopPropagation();
        void pasteExplorerClipboard();
        return;
      }
    }
    const keys = [
      "ArrowDown",
      "ArrowUp",
      "ArrowLeft",
      "ArrowRight",
      "Home",
      "End",
      "Enter",
    ];
    if (!keys.includes(ev.key)) return;
    const items = Array.from(tree.querySelectorAll(".tree-item")).filter(
      (el) => (el as HTMLElement).style.display !== "none",
    ) as HTMLElement[];
    if (!items.length) return;
    let idx = items.findIndex(
      (el) =>
        el.classList.contains("selected") || el.classList.contains("active"),
    );
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      idx = idx < 0 ? 0 : Math.min(items.length - 1, idx + 1);
      selectTreeItem(items[idx]);
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      idx = idx < 0 ? 0 : Math.max(0, idx - 1);
      selectTreeItem(items[idx]);
    } else if (ev.key === "Home") {
      ev.preventDefault();
      selectTreeItem(items[0]);
    } else if (ev.key === "End") {
      ev.preventDefault();
      selectTreeItem(items[items.length - 1]);
    } else if (ev.key === "Enter") {
      if (idx >= 0) {
        ev.preventDefault();
        items[idx].click();
      }
    } else if (ev.key === "ArrowRight") {
      const el = idx >= 0 ? items[idx] : null;
      if (
        el &&
        el.classList.contains("tree-folder") &&
        el.dataset.expanded !== "1"
      ) {
        ev.preventDefault();
        el.click();
      }
    } else if (ev.key === "ArrowLeft") {
      const el = idx >= 0 ? items[idx] : null;
      if (!el) return;
      if (el.classList.contains("tree-folder") && el.dataset.expanded === "1") {
        ev.preventDefault();
        el.click();
      } else {
        const wrap = el.parentElement;
        if (wrap && wrap.classList.contains("tree-children")) {
          const parent = wrap.previousElementSibling as HTMLElement | null;
          if (parent && parent.classList.contains("tree-item")) {
            ev.preventDefault();
            selectTreeItem(parent);
          }
        }
      }
    }
  });
  c.appendChild(tree);
  await renderTree(tree, rootPath);
  highlightActiveTreeItem();
}

async function openFolderPath(newPath: string) {
  const oldPath = rootPath;
  rootPath = newPath;
  try {
    localStorage.setItem("lastRootPath", newPath);
  } catch {}
  addRecentFolder(newPath);
  try {
    await invoke("set_workspace", { path: newPath });
  } catch {}
  const sc = document.getElementById("sidebar-content");
  const activeAct =
    (document.querySelector(".act-btn.active") as HTMLElement | null)?.dataset
      .act || "explorer";
  if (sc && activeAct === "explorer") await renderExplorer(sc);
  else await refreshExplorer();
  await startWatchingFolder(newPath);
  void refreshStatusBarBranch();
  if (oldPath !== newPath) {
    if (activeTerminal) await restartTerminalSession(activeTerminal, newPath);
  }
}

async function openFolder() {
  const sel = await openDialog({
    directory: true,
    multiple: false,
    recursive: true,
  });
  if (!sel || Array.isArray(sel)) return;
  await openFolderPath(sel as string);
}

async function openRecentFolder(path: string) {
  try {
    await readDir(path);
  } catch (e) {
    appAlert("Folder is not available: " + e, "Open failed");
    removeRecentFolder(path);
    const sc = document.getElementById("sidebar-content");
    const activeAct =
      (document.querySelector(".act-btn.active") as HTMLElement | null)?.dataset
        .act || "explorer";
    if (sc && activeAct === "explorer") await renderExplorer(sc);
    return;
  }
  await openFolderPath(path);
}

async function renderTree(container: HTMLElement, dir: string, depth = 0) {
  if (depth === 0 && activeRename) cancelInlineRename();
  container.innerHTML = "";
  let entries: any[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      entries = await readDir(dir);
      break;
    } catch (e) {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 200));
        continue;
      }
      container.textContent = String(e);
      return;
    }
  }
  entries.sort(
    (a, b) =>
      (a.isDirectory ? 0 : 1) - (b.isDirectory ? 0 : 1) ||
      a.name.localeCompare(b.name, undefined, {
        numeric: true,
        sensitivity: "base",
      }),
  );
  if (!entries.length && depth > 0) {
    const none = document.createElement("div");
    none.className = "tree-empty";
    none.textContent = "(empty)";
    container.appendChild(none);
    return;
  }
  for (const e of entries) {
    const sep = dir.indexOf("\\") >= 0 ? "\\" : "/";
    const full = dir.replace(/[\\/]+$/, "") + sep + e.name;
    const isExpanded = e.isDirectory && expandedDirs.has(full);
    const item = document.createElement("div");
    item.className =
      "tree-item" +
      (e.isDirectory ? " tree-folder" : "") +
      (isExpanded ? " expanded" : "") +
      (selectedPaths.has(full) ? " selected" : "") +
      (isCutExplorerPath(full) ? " cut" : "") +
      (activePath === full ? " active" : "");
    item.dataset.path = full;
    item.dataset.name = e.name;
    if (e.isDirectory) item.dataset.expanded = isExpanded ? "1" : "0";
    item.textContent = "";
    const chev = document.createElement("span");
    chev.className = "tree-chevron";
    chev.textContent = e.isDirectory ? "▸" : "";
    item.appendChild(chev);
    const iconVal = iconForEntry(e.name, !!e.isDirectory);
    // Image icons use currentColor inside an SVG <img>, so they show black.
    // Put a light color in place of currentColor.
    if (iconVal.includes("file-image-glass-g")) {
      const icon = document.createElement("img");
      icon.src = iconVal.replace(/currentColor/g, "%23e3e3e3");
      icon.style.width = "16px";
      icon.style.height = "16px";
      icon.style.verticalAlign = "middle";
      item.appendChild(icon);
    } else if (iconVal.startsWith("emoji:")) {
      const span = document.createElement("span");
      span.className = "tree-icon-emoji";
      span.textContent = iconVal.slice(6);
      item.appendChild(span);
    } else {
      const icon = document.createElement("img");
      icon.src = iconVal;
      icon.style.width = "16px";
      icon.style.height = "16px";
      icon.style.verticalAlign = "middle";
      item.appendChild(icon);
    }
    const nameSpan = document.createElement("span");
    nameSpan.className = "tree-name";
    nameSpan.textContent = e.name;
    item.appendChild(nameSpan);
    item.addEventListener("click", async (ev) => {
      document
        .getElementById("file-tree")
        ?.focus({ preventScroll: true });
      const allItems = Array.from(
        document.querySelectorAll(".tree-item"),
      ) as HTMLElement[];
      const idx = allItems.indexOf(item);
      if (ev.ctrlKey || ev.metaKey) {
        if (selectedPaths.has(full)) selectedPaths.delete(full);
        else selectedPaths.add(full);
        item.classList.toggle("selected", selectedPaths.has(full));
        selectionAnchorPath = full;
        return;
      }
      if (ev.shiftKey) {
        let anchorIdx = selectionAnchorPath
          ? allItems.findIndex((it) => it.dataset.path === selectionAnchorPath)
          : -1;
        if (anchorIdx < 0) anchorIdx = idx;
        const start = Math.min(anchorIdx, idx);
        const end = Math.max(anchorIdx, idx);
        selectedPaths.clear();
        document
          .querySelectorAll(".tree-item.selected")
          .forEach((el) => el.classList.remove("selected"));
        for (let i = start; i <= end; i++) {
          const it = allItems[i];
          const p = it?.dataset?.path;
          if (p) {
            selectedPaths.add(p);
            it.classList.add("selected");
          }
        }
        return;
      }
      selectedPaths.clear();
      document
        .querySelectorAll(".tree-item.selected")
        .forEach((el) => el.classList.remove("selected"));
      selectedPaths.add(full);
      item.classList.add("selected");
      selectionAnchorPath = full;
      if (e.isDirectory) {
        const child = item.nextElementSibling as HTMLElement | null;
        if (expandedDirs.has(full)) {
          expandedDirs.delete(full);
          if (child && child.classList.contains("tree-children"))
            child.remove();
          item.dataset.expanded = "0";
          item.classList.remove("expanded");
          chev.textContent = "▸";
        } else {
          expandedDirs.add(full);
          item.dataset.expanded = "1";
          item.classList.add("expanded");
          chev.textContent = "▸";
          if (child && child.classList.contains("tree-children"))
            child.remove();
          const ch = document.createElement("div");
          ch.className = "tree-children tree-children-enter";
          item.after(ch);
          await renderTree(ch, full, depth + 1);
          if (explorerFilter) {
            const rootTree = document.getElementById("file-tree");
            if (rootTree)
              filterTree(rootTree, explorerFilter.trim().toLowerCase());
          }
        }
        saveExpandedDirs();
      } else {
        await openFile(full, e.name);
      }
    });
    // context menu via right click
    item.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      if (!selectedPaths.has(full)) selectTreeItem(item);
      showContextMenu(ev as MouseEvent, full, !!e.isDirectory);
    });
    // drag and drop
    item.draggable = true;
    item.addEventListener("dragstart", (ev) => {
      draggedPaths =
        selectedPaths.has(full) && selectedPaths.size > 1
          ? topLevelPaths([...selectedPaths])
          : [full];
      document
        .querySelectorAll(".tree-item.dragging")
        .forEach((el) => el.classList.remove("dragging"));
      document.querySelectorAll(".tree-item").forEach((el) => {
        const p = (el as HTMLElement).dataset.path;
        if (p && draggedPaths.some((dp) => sameFile(dp, p)))
          el.classList.add("dragging");
      });
      showExplorerDragBadge(ev.clientX, ev.clientY);
      try {
        ev.dataTransfer?.setData("text/plain", full);
      } catch {}
      if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "move";
    });
    item.addEventListener("dragover", (ev) => {
      if (!e.isDirectory) return;
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
      item.classList.add("drag-over");
    });
    item.addEventListener("dragleave", () =>
      item.classList.remove("drag-over"),
    );
    item.addEventListener("drop", async (ev) => {
      if (!e.isDirectory) return;
      ev.preventDefault();
      ev.stopPropagation();
      item.classList.remove("drag-over");
      await dropPathsIntoFolder(full, ev.dataTransfer?.getData("text/plain"));
    });
    item.addEventListener("dragend", () => clearExplorerDragState());
    container.appendChild(item);
    if (e.isDirectory && expandedDirs.has(full)) {
      const ch = document.createElement("div");
      ch.className = "tree-children";
      container.appendChild(ch);
      await renderTree(ch, full, depth + 1);
    }
  }
  if (explorerFilter)
    filterTree(container, explorerFilter.trim().toLowerCase());
}

const IMAGE_MIME: Record<string, string> = {
  png: "image/png",
  apng: "image/apng",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  jfif: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  ico: "image/x-icon",
  svg: "image/svg+xml",
  avif: "image/avif",
  tif: "image/tiff",
  tiff: "image/tiff",
};
function imageMimeFor(p: string | null | undefined): string | null {
  if (!p) return null;
  const ext = p.split(".")[1] ? (p.split(".").pop() || "").toLowerCase() : "";
  return IMAGE_MIME[ext] || null;
}
function isImageFile(p: string | null | undefined): boolean {
  return imageMimeFor(p) !== null;
}
const imageViewerUrls: string[] = [];
function revokeImageViewerUrls() {
  while (imageViewerUrls.length) {
    const u = imageViewerUrls.pop();
    if (u) URL.revokeObjectURL(u);
  }
}

async function renderImageViewer(
  parent: HTMLElement,
  path: string,
  name: string,
) {
  const mime = imageMimeFor(name) || imageMimeFor(path);
  if (!mime) return;
  const wrap = document.createElement("div");
  wrap.className = "image-viewer";
  const bar = document.createElement("div");
  bar.className = "image-toolbar";
  const info = document.createElement("span");
  info.className = "image-info";
  info.textContent = name;
  const controls = document.createElement("div");
  controls.className = "image-controls";
  const mkBtn = (label: string, title: string, fn: () => void) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tool-btn";
    b.textContent = label;
    b.title = title;
    b.addEventListener("click", fn);
    return b;
  };
  const zoomLabel = document.createElement("span");
  zoomLabel.className = "image-zoom";
  const stage = document.createElement("div");
  stage.className = "image-stage";
  const img = document.createElement("img");
  img.className = "image-content fit";
  img.alt = name;
  img.draggable = false;
  stage.appendChild(img);
  let zoom: number | null = null; // null = fit to view
  let natW = 0;
  let natH = 0;
  const applyZoom = () => {
    if (zoom == null) {
      img.classList.add("fit");
      img.style.width = "";
      img.style.height = "";
      zoomLabel.textContent = "Fit";
    } else {
      img.classList.remove("fit");
      img.style.width = Math.max(1, Math.round(natW * zoom)) + "px";
      img.style.height = Math.max(1, Math.round(natH * zoom)) + "px";
      zoomLabel.textContent = Math.round(zoom * 100) + "%";
    }
  };
  const setZoom = (z: number | null) => {
    zoom = z == null ? null : Math.max(0.05, Math.min(20, z));
    applyZoom();
  };
  const currentZoom = () => {
    if (zoom != null) return zoom;
    if (!natW || !natH) return 1;
    const sw = stage.clientWidth || natW;
    const sh = stage.clientHeight || natH;
    return Math.min(1, sw / natW, sh / natH);
  };
  controls.append(
    mkBtn("−", "Zoom out", () => setZoom(currentZoom() - 0.25)),
    zoomLabel,
    mkBtn("+", "Zoom in", () => setZoom(currentZoom() + 0.25)),
    mkBtn("Fit", "Fit to view (double-click image)", () => setZoom(null)),
    mkBtn("1:1", "Actual size", () => setZoom(1)),
  );
  bar.append(info, controls);
  wrap.append(bar, stage);
  parent.appendChild(wrap);
  applyZoom();
  img.addEventListener("load", () => {
    natW = img.naturalWidth;
    natH = img.naturalHeight;
    info.textContent = `${name} — ${natW} × ${natH} px`;
    applyZoom();
  });
  img.addEventListener("error", () => {
    stage.textContent = "Cannot show image: " + name;
  });
  stage.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setZoom(currentZoom() + (e.deltaY < 0 ? 0.1 : -0.1));
    },
    { passive: false },
  );
  img.addEventListener("dblclick", () => setZoom(zoom == null ? 1 : null));
  try {
    const bytes = await readFile(path);
    const blob = new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);
    imageViewerUrls.push(url);
    img.src = url;
  } catch (e) {
    stage.textContent = "Cannot read image: " + e;
  }
}

async function openFile(path: string, name: string) {
  if (openFiles.has(path)) {
    activateTab(path);
    return;
  }
  let content = "";
  if (!isImageFile(name) && !isImageFile(path)) {
    try {
      content = await readTextFile(path);
    } catch (e) {
      appAlert("Cannot read: " + e);
      return;
    }
  }
  openFiles.set(path, { path, name, content, dirty: false });
  activateTab(path);
  renderTabs();
  scheduleGitRefresh();
  if (rootPath && path.startsWith(rootPath.replace(/[\\/]+$/, ""))) {
    expandAncestors(path);
    await refreshExplorer();
  }
}

function activateTab(path: string) {
  activePath = path;
  renderTabs();
  renderEditor();
  highlightActiveTreeItem();
}

function reorderOpenFiles(from: string, to: string) {
  if (from === to || !openFiles.has(from) || !openFiles.has(to)) return;
  const entries = [...openFiles.entries()];
  const fromIdx = entries.findIndex(([k]) => k === from);
  const toIdx = entries.findIndex(([k]) => k === to);
  if (fromIdx < 0 || toIdx < 0) return;
  const moved = entries.splice(fromIdx, 1)[0];
  entries.splice(toIdx, 0, moved);
  openFiles.clear();
  for (const [k, v] of entries) openFiles.set(k, v);
}

// Tabs are reordered with pointer events. HTML5 drag and drop is not reliable
// inside desktop webviews.
function startTabDrag(down: PointerEvent, from: string) {
  if (down.button !== 0) return;
  if ((down.target as HTMLElement).dataset.close !== undefined) return;
  let dragging = false;
  let target: HTMLElement | null = null;
  const tabs = () => [
    ...document.querySelectorAll<HTMLElement>("#editor-tabs .tab[data-path]"),
  ];
  const clearMarks = () => {
    for (const el of tabs()) {
      el.classList.remove("dragging");
      el.style.boxShadow = "";
    }
  };
  const move = (e: PointerEvent) => {
    if (!dragging && Math.abs(e.clientX - down.clientX) < 5) return;
    dragging = true;
    document.body.style.userSelect = "none";
    clearMarks();
    const all = tabs();
    const fromIdx = all.findIndex((el) => el.dataset.path === from);
    all[fromIdx]?.classList.add("dragging");
    const over = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>("#editor-tabs .tab[data-path]");
    target = over && over.dataset.path !== from ? over : null;
    if (target) {
      // Mark the side of the target where the tab will land.
      const side = all.indexOf(target) > fromIdx ? -2 : 2;
      target.style.boxShadow = `inset ${side}px 0 0 var(--accent)`;
    }
  };
  const end = (e: PointerEvent) => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    if (!dragging) return;
    document.body.style.userSelect = "";
    clearMarks();
    // Releasing a drag must not also count as a click on the tab.
    const swallow = (c: Event) => c.stopPropagation();
    window.addEventListener("click", swallow, true);
    setTimeout(() => window.removeEventListener("click", swallow, true), 0);
    const to = target?.dataset.path;
    if (e.type === "pointerup" && to) {
      reorderOpenFiles(from, to);
      renderTabs();
    }
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
}

function renderTabs() {
  const host = document.getElementById("editor-tabs");
  if (!host) return;
  const existing = new Map<string, HTMLElement>();
  host.querySelectorAll<HTMLElement>(".tab[data-path]").forEach((el) => {
    if (el.dataset.path) existing.set(el.dataset.path, el);
  });
  const nextPaths = new Set(openFiles.keys());
  for (const p of renderedTabPaths) {
    if (nextPaths.has(p)) continue;
    const el = existing.get(p);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    const ghost = el.cloneNode(true) as HTMLElement;
    ghost.classList.remove("active", "dragging", "drag-over-tab", "tab-enter");
    ghost.classList.add("tab-ghost");
    ghost.removeAttribute("data-path");
    ghost.style.left = rect.left + "px";
    ghost.style.top = rect.top + "px";
    ghost.style.width = rect.width + "px";
    ghost.style.height = rect.height + "px";
    document.body.appendChild(ghost);
    window.setTimeout(() => ghost.remove(), 180);
  }
  host.innerHTML = "";
  for (const [p, f] of openFiles) {
    const tab = document.createElement("div");
    tab.className =
      "tab" +
      (p === activePath ? " active" : "") +
      (!renderedTabPaths.has(p) ? " tab-enter" : "");
    tab.dataset.path = p;
    tab.innerHTML = `${f.name}${f.dirty ? '<span class="unsaved">●</span>' : ""}<span style="margin-left:8px;cursor:pointer" data-close>✕</span>`;
    tab.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).dataset.close !== undefined) {
        closeFile(p);
        return;
      }
      activateTab(p);
    });
    tab.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      showTabContextMenu(e as MouseEvent, p);
    });
    tab.addEventListener("pointerdown", (e) => startTabDrag(e, p));
    host.appendChild(tab);
  }
  renderedTabPaths = nextPaths;
  scheduleWindowLayoutSave();
}

type UnsavedAction = "save" | "discard" | "cancel";

function promptUnsavedChanges(
  label: string,
  count: number,
): Promise<UnsavedAction> {
  return new Promise((resolve) => {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop alert-backdrop";
    const box = document.createElement("div");
    box.className = "modal-box alert-box";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    const head = document.createElement("div");
    head.className = "alert-head";
    const icon = document.createElement("div");
    icon.className = "alert-icon";
    icon.textContent = "!";
    const titleEl = document.createElement("div");
    titleEl.className = "alert-title";
    titleEl.textContent = tr("Unsaved changes");
    head.append(icon, titleEl);
    const body = document.createElement("div");
    body.className = "alert-body";
    body.textContent =
      count > 1
        ? count + " " + tr("files have unsaved changes. Save before closing?")
        : '"' + label + '" ' + tr("has unsaved changes. Save before closing?");
    const actions = document.createElement("div");
    actions.className = "modal-actions alert-actions";
    let finished = false;
    let onKey: (e: KeyboardEvent) => void = () => {};
    const done = (action: UnsavedAction) => {
      if (finished) return;
      finished = true;
      document.removeEventListener("keydown", onKey, true);
      backdrop.remove();
      resolve(action);
    };
    const mkButton = (
      text: string,
      action: UnsavedAction,
      primary = false,
    ) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = tr(text);
      if (primary) b.className = "alert-ok";
      b.addEventListener("click", () => done(action));
      return b;
    };
    const cancel = mkButton("Cancel", "cancel");
    const discard = mkButton("Don't Save", "discard");
    const save = mkButton("Save", "save", true);
    actions.append(cancel, discard, save);
    box.append(head, body, actions);
    backdrop.appendChild(box);
    document.body.appendChild(backdrop);
    onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        done("cancel");
      } else if (e.key === "Enter") {
        e.preventDefault();
        done("save");
      }
    };
    document.addEventListener("keydown", onKey, true);
    save.focus();
  });
}

async function confirmDirtyFileForClose(f: OpenFile): Promise<boolean> {
  if (!f.dirty) return true;
  const action = await promptUnsavedChanges(f.name, 1);
  if (action === "cancel") return false;
  if (action === "discard") return true;
  return f.path.startsWith("untitled:")
    ? await saveUntitledFile(f.path)
    : await saveFile(f.path);
}

async function confirmCloseDirtyFiles(): Promise<boolean> {
  const dirty = [...openFiles.values()].filter((f) => f.dirty);
  if (dirty.length === 0) return true;
  const action = await promptUnsavedChanges(dirty[0].name, dirty.length);
  if (action === "cancel") return false;
  if (action === "discard") return true;
  for (const f of dirty) {
    const ok = f.path.startsWith("untitled:")
      ? await saveUntitledFile(f.path)
      : await saveFile(f.path);
    if (!ok) return false;
  }
  return true;
}

async function closeFile(path: string) {
  const f = openFiles.get(path);
  if (!f) return;
  const ok = await confirmDirtyFileForClose(f);
  if (!ok) return;
  const closePath = f.path;
  openFiles.delete(closePath);
  if (activePath === closePath || activePath === path) {
    activePath = openFiles.size ? [...openFiles.keys()][0] : null;
  }
  renderTabs();
  renderEditor();
}

async function saveFile(p: string, silent = false): Promise<boolean> {
  if (p.startsWith("untitled:")) {
    return await saveUntitledFile(p);
  }
  const f = openFiles.get(p);
  if (!f) return true;
  // Images are shown read-only; never write text over them.
  if (isImageFile(f.name) || isImageFile(p)) return true;
  let content =
    p === activePath && editorView
      ? editorView.state.doc.toString()
      : f.content;
  const original = content;
  content = formatContent(content);
  if (p === activePath && editorView && content !== original) {
    editorView.dispatch({
      changes: { from: 0, to: editorView.state.doc.length, insert: content },
    });
  }
  try {
    await writeTextFile(p, content);
    f.content = content;
    f.dirty = false;
    renderTabs();
    scheduleGitRefresh();
    if (!silent) showToast(tr("Saved") + " " + f.name);
    return true;
  } catch (e) {
    appAlert("Save failed: " + e);
    return false;
  }
}

async function closeOthers(keep: string) {
  for (const p of [...openFiles.keys()]) {
    if (p === keep) continue;
    const f = openFiles.get(p);
    if (!f) continue;
    const ok = await confirmDirtyFileForClose(f);
    if (!ok) continue;
    const closePath = f.path;
    if (closePath === keep) continue;
    openFiles.delete(closePath);
  }
  if (!openFiles.has(activePath || ""))
    activePath = openFiles.has(keep)
      ? keep
      : openFiles.size
        ? [...openFiles.keys()][0]
        : null;
  renderTabs();
  renderEditor();
}

async function closeAllFiles() {
  for (const p of [...openFiles.keys()]) {
    const f = openFiles.get(p);
    if (!f) continue;
    const ok = await confirmDirtyFileForClose(f);
    if (!ok) continue;
    openFiles.delete(f.path);
  }
  activePath = openFiles.size ? [...openFiles.keys()][0] : null;
  renderTabs();
  renderEditor();
}

let allowWindowClose = false;
let trayAvailable = false;
if (appWindow) {
  void appWindow
    .onCloseRequested(async (event) => {
      if (allowWindowClose) return;
      event.preventDefault();
      if ([...openFiles.values()].some((f) => f.dirty)) {
        const ok = await confirmCloseDirtyFiles();
        if (!ok) return;
      }
      await persistWindowLayout();
      if (trayAvailable) {
        try {
          await appWindow?.hide();
        } catch {}
      } else {
        allowWindowClose = true;
        try {
          await appWindow?.destroy();
        } catch {}
      }
    })
    .catch(() => {});
}

async function requestQuitFromTray() {
  if ([...openFiles.values()].some((f) => f.dirty)) {
    const ok = await confirmCloseDirtyFiles();
    if (!ok) return;
  }
  await persistWindowLayout();
  allowWindowClose = true;
  try {
    await invoke("quit_app");
  } catch {
    try {
      await appWindow?.destroy();
    } catch {}
  }
}

const keywordList = [
  "ကို",
  "က",
  "အဖြစ်",
  "ပုံသေ",
  "လုပ်ငန်း",
  "နည်းလမ်း",
  "ပြီး",
  "တစ်ခုစီ",
  "အလုပ်",
  "နည်း",
  "နည်းပညာများ",
  "မဟုတ်လျှင်",
  "ဖြစ်ရင်",
  "မဖြစ်ရင်",
  "ဖြစ်နေရင်",
  "မဖြစ်နေရင်",
  "သည်",
  "(သို့)",
  "သို့",
  "၏",
  "ဖြင့်",
  "အတွက်",
  "ထဲမှ",
  "လုပ်ပါ",
  "လုပ်ရန်",
  "ဖော်ပြပါ",
  "ပြပါ",
  "ပေးပါ",
  "မေးပါ",
  "ပြောင်းပါ",
  "သုံးပါ",
  "အရေအတွက်",
  "ခွဲ",
  "ထည့်",
  "ပေါင်းစပ်",
  "ထုတ်",
  "အစားထိုး",
  "ဖယ်",
  "ရှာ",
  "စဉ်",
  "ပါဝင်",
  "ပြောင်းပြန်",
  "ဘေးရှင်း",
  "စုစုပေါင်း",
  "အကြီးစာလုံး",
  "အငယ်ဆုံး",
  "အကြီးဆုံး",
  "အသေးစာလုံး",
  "fn",
  "if",
  "else",
];

function collectNames(doc: string) {
  const vars: string[] = [],
    fns: string[] = [],
    cls: string[] = [];
  for (const line of doc.split("\n")) {
    const t = line.trim();
    let m = t.match(/^(\S+)\s+(ကို|သည်|က|အဖြစ်)(?=\s|$)/);
    if (m) vars.push(m[1].normalize("NFC"));
    m = t.match(/^ပုံသေ\s+(\S+)\s+က(?=\s|$)/);
    if (m) vars.push(m[1].normalize("NFC"));
    m = t.match(/^လုပ်ငန်း\s+(\S+)/);
    if (m) fns.push(m[1].normalize("NFC"));
    m = t.match(/^နည်းလမ်း\s+(\S+)/);
    if (m) cls.push(m[1].normalize("NFC"));
  }
  return { vars, fns, cls };
}

// While a Myanmar keyboard is composing a syllable, CodeMirror ignores Tab and
// Enter, and the keyboard can insert the syllable twice. Catch the key first,
// end the composition, then rewrite the line with the suggestion exactly once.
const imeAccept = ViewPlugin.define((view) => {
  const onKey = (e: KeyboardEvent) => {
    const key = e.code === "NumpadEnter" ? "Enter" : e.code || e.key;
    if ((key !== "Tab" && key !== "Enter") || e.shiftKey || e.ctrlKey) return;
    const label = view.dom.querySelector(
      ".cm-tooltip-autocomplete li[aria-selected] .cm-completionLabel",
    )?.textContent;
    if (!label) return;
    const head = view.state.selection.main.head;
    const line = view.state.doc.lineAt(head);
    const before = line.text
      .slice(0, head - line.from)
      .replace(/[\p{L}\p{N}\p{M}_(\u200B-\u200D]+$/u, "");
    const after = line.text.slice(head - line.from);
    e.preventDefault();
    e.stopImmediatePropagation();
    view.contentDOM.blur(); // ends the composition
    setTimeout(() => {
      const now = view.state.doc.line(line.number);
      view.dispatch({
        changes: { from: now.from, to: now.to, insert: before + label + after },
        selection: { anchor: now.from + before.length + label.length },
        userEvent: "input.complete",
      });
      view.focus();
    }, 80);
  };
  view.dom.addEventListener("keydown", onKey, true);
  return {
    destroy: () => view.dom.removeEventListener("keydown", onKey, true),
  };
});

function akkharaCompletion(context: any) {
  if (!editorSettings.codeSuggestions) return null;
  const word = context.matchBefore(/[\p{L}\p{N}\p{M}_(]+/u);
  if (!word || word.from === word.to) return null;
  const typed = word.text.normalize("NFC");
  const doc = context.state.doc.toString();
  const { vars, fns, cls } = collectNames(doc);
  const names = [...vars, ...fns, ...cls];
  const opts: any[] = [];
  const seen = new Set<string>();
  const add = (label: string, boost = 0) => {
    const normalized = label.normalize("NFC");
    if (normalized === typed || seen.has(normalized)) return;
    seen.add(normalized);
    opts.push({ label: normalized, boost });
  };
  // The user's own words from Settings, ranked above the rest.
  for (const line of editorSettings.customSuggestions.split("\n")) {
    const own = line.trim().normalize("NFC");
    if (own && own.startsWith(typed)) add(own, 10);
  }
  // ကို first
  if ("ကို".startsWith(typed) && typed !== "ကို") add("ကို");
  // names from file
  for (const n of names) {
    if (n.startsWith(typed)) add(n);
  }
  // other keywords in list order
  for (const k of keywordList) {
    if (k === "ကို") continue;
    // (သို့) is offered only after typing '(' and at least 'သ'
    if (k === "(သို့)" && !(typed.startsWith("(") && typed.length >= 2))
      continue;
    if (k.startsWith(typed)) add(k);
  }
  if (opts.length === 0) return null;
  return { from: word.from, options: opts };
}

interface MiniPalette {
  comment: string;
  string: string;
  number: string;
  keyword: string;
  operator: string;
  name: string;
  type: string;
  property: string;
}
type MiniSpan = [number, number, string];
let miniCacheDoc: unknown = null;
let miniCacheKey = "";
let miniCacheLines: MiniSpan[][] = [];

function minimapPalette(
  root: CSSStyleDeclaration,
  path: string | null,
): MiniPalette {
  if (/\.akk$/i.test(path || "")) {
    const v = (name: string, fb: string) =>
      root.getPropertyValue(name).trim() || fb;
    return {
      comment: v("--tok-comment", "#808080"),
      string: v("--tok-string", "#00E5FF"),
      number: v("--tok-number", "#5CE65C"),
      keyword: v("--tok-keyword", "#FF5555"),
      operator: v("--tok-operator", "#FF9E3D"),
      name: v("--tok-label", "#4FA3FF"),
      type: v("--tok-type", "#FF9E3D"),
      property: v("--tok-property", "#AEEA00"),
    };
  }
  return {
    comment: "#6A9955",
    string: "#CE9178",
    number: "#B5CEA8",
    keyword: "#569CD6",
    operator: "#D4D4D4",
    name: "#DCDCAA",
    type: "#4EC9B0",
    property: "#9CDCFE",
  };
}

function minimapTagColor(ts: readonly Tag[], p: MiniPalette): string | null {
  const has = (t: Tag) => ts.includes(t);
  if (
    has(tags.comment) ||
    has(tags.lineComment) ||
    has(tags.blockComment) ||
    has(tags.docComment)
  )
    return p.comment;
  if (
    has(tags.string) ||
    has(tags.special(tags.string)) ||
    has(tags.regexp) ||
    has(tags.character)
  )
    return p.string;
  if (
    has(tags.number) ||
    has(tags.integer) ||
    has(tags.float) ||
    has(tags.bool) ||
    has(tags.null)
  )
    return p.number;
  if (
    has(tags.keyword) ||
    has(tags.controlKeyword) ||
    has(tags.definitionKeyword) ||
    has(tags.moduleKeyword) ||
    has(tags.operatorKeyword) ||
    has(tags.self) ||
    has(tags.atom)
  )
    return p.keyword;
  if (has(tags.operator) || has(tags.punctuation) || has(tags.bracket))
    return p.operator;
  if (has(tags.typeName) || has(tags.className) || has(tags.namespace))
    return p.type;
  if (has(tags.propertyName) || has(tags.attributeName)) return p.property;
  if (
    has(tags.variableName) ||
    has(tags.labelName) ||
    has(tags.function(tags.variableName)) ||
    has(tags.definition(tags.variableName))
  )
    return p.name;
  return null;
}

function buildMinimapTokens(
  view: EditorView,
  palette: MiniPalette,
): MiniSpan[][] {
  const doc = view.state.doc;
  const total = Math.min(doc.lines, 20000);
  const lines: MiniSpan[][] = new Array(total);
  const highlighter = {
    style: (ts: readonly Tag[]) => minimapTagColor(ts, palette),
  };
  const add = (pos: number, len: number, color: string) => {
    if (pos < 0 || pos >= doc.length + 1) return;
    const line = doc.lineAt(Math.min(pos, doc.length));
    if (line.number > total) return;
    const from = pos - line.from;
    const to = Math.min(line.length, from + len);
    if (to <= from) return;
    (lines[line.number - 1] ||= []).push([from, to, color]);
  };
  try {
    const tree = syntaxTree(view.state);
    highlightTree(tree, highlighter as any, (from, to, color) => {
      if (color) add(from, to - from, color);
    });
  } catch {}
  return lines;
}

function attachMinimap(wrapper: HTMLElement) {
  const view = editorView;
  if (!view) return;
  wrapper.classList.toggle(
    "minimap-left",
    editorSettings.minimapSide === "left",
  );
  const wrap = document.createElement("div");
  wrap.className = "minimap";
  wrap.title = "Minimap: drag the view box or click to scroll";
  wrap.style.width =
    Math.max(40, Math.min(200, editorSettings.minimapWidth || 74)) + "px";
  const canvas = document.createElement("canvas");
  wrap.appendChild(canvas);
  const tip = document.createElement("div");
  tip.className = "minimap-tip";
  wrap.appendChild(tip);
  wrapper.appendChild(wrap);
  minimapCanvas = canvas;
  const scroller = view.scrollDOM;
  const geometry = () => {
    const doc = view.state.doc;
    const total = Math.max(1, doc.lines);
    const cssH = canvas.clientHeight || 200;
    const lineH = Math.max(1, Math.min(3, cssH / total));
    const contentH = Math.min(cssH, total * lineH);
    const sh = Math.max(1, scroller.scrollHeight);
    const maxScroll = Math.max(
      1,
      scroller.scrollHeight - scroller.clientHeight,
    );
    const h = Math.max(
      6,
      Math.min(contentH, (scroller.clientHeight / sh) * contentH),
    );
    const ratio =
      scroller.scrollHeight <= scroller.clientHeight
        ? 0
        : Math.max(0, Math.min(1, scroller.scrollTop / maxScroll));
    const top = ratio * Math.max(0, contentH - h);
    return { total, lineH, contentH, top, h };
  };
  const scrollToRatio = (ratio: number) => {
    const maxScroll = Math.max(
      0,
      scroller.scrollHeight - scroller.clientHeight,
    );
    scroller.scrollTop = Math.max(0, Math.min(1, ratio)) * maxScroll;
  };
  let dragging = false;
  let dragMode: "box" | "jump" = "jump";
  let dragStartY = 0;
  let dragStartScroll = 0;
  const hideTip = () => {
    tip.style.display = "none";
  };
  wrap.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const rect = wrap.getBoundingClientRect();
    const g = geometry();
    const y = e.clientY - rect.top;
    dragging = true;
    wrap.classList.add("dragging");
    try {
      wrap.setPointerCapture(e.pointerId);
    } catch {}
    hideTip();
    if (y >= g.top && y <= g.top + g.h) {
      dragMode = "box";
      dragStartY = e.clientY;
      dragStartScroll = scroller.scrollTop;
    } else {
      dragMode = "jump";
      scrollToRatio(
        (Math.max(0, Math.min(g.contentH, y)) - g.h / 2) /
          Math.max(1, g.contentH - g.h),
      );
    }
  });
  wrap.addEventListener("pointermove", (e) => {
    const rect = wrap.getBoundingClientRect();
    const g = geometry();
    if (dragging) {
      if (dragMode === "box") {
        const maxScroll = Math.max(
          0,
          scroller.scrollHeight - scroller.clientHeight,
        );
        const density = maxScroll / Math.max(1, g.contentH - g.h);
        scroller.scrollTop = Math.max(
          0,
          Math.min(
            maxScroll,
            dragStartScroll + (e.clientY - dragStartY) * density,
          ),
        );
      } else {
        const y = Math.max(0, Math.min(g.contentH, e.clientY - rect.top));
        scrollToRatio((y - g.h / 2) / Math.max(1, g.contentH - g.h));
      }
      return;
    }
    const y = e.clientY - rect.top;
    if (y < 0 || y > g.contentH) {
      hideTip();
      return;
    }
    const line = Math.min(g.total, Math.max(1, Math.round(y / g.lineH)));
    tip.textContent = "Ln " + line;
    tip.style.display = "block";
    tip.style.top = Math.max(0, Math.min(rect.height - 24, y + 8)) + "px";
  });
  const endDrag = (e?: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    wrap.classList.remove("dragging");
    try {
      if (e) wrap.releasePointerCapture(e.pointerId);
    } catch {}
  };
  wrap.addEventListener("pointerup", endDrag);
  wrap.addEventListener("pointercancel", endDrag);
  wrap.addEventListener("pointerleave", () => {
    if (!dragging) hideTip();
  });
  wrap.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 30 : 1;
      scroller.scrollTop += e.deltaY * unit;
      scheduleMinimapDraw();
    },
    { passive: false },
  );
  scroller.addEventListener("scroll", () => scheduleMinimapDraw(), {
    passive: true,
  });
  if (typeof ResizeObserver !== "undefined") {
    minimapObserver = new ResizeObserver(() => scheduleMinimapDraw());
    minimapObserver.observe(wrap);
  }
  scheduleMinimapDraw();
}

function scheduleMinimapDraw() {
  if (!minimapCanvas) return;
  // Do not redraw the whole minimap on every frame while resizing a panel.
  if (dragKind) return;
  if (minimapRaf) return;
  minimapRaf = requestAnimationFrame(() => {
    minimapRaf = 0;
    drawMinimap();
  });
}

function drawMinimap() {
  const view = editorView;
  const canvas = minimapCanvas;
  if (!view || !canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const scroller = view.scrollDOM;
  const cssW = canvas.clientWidth || 72;
  const cssH = canvas.clientHeight || 200;
  if (cssW <= 0 || cssH <= 0) return;
  const dpr = window.devicePixelRatio || 1;
  const pw = Math.round(cssW * dpr);
  const ph = Math.round(cssH * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  const doc = view.state.doc;
  const total = Math.max(1, doc.lines);
  const lineH = Math.max(1, Math.min(3, cssH / total));
  const contentH = Math.min(cssH, total * lineH);
  const fs = Math.max(2, lineH * 1.7);
  ctx.font = fs + "px monospace";
  ctx.textBaseline = "top";
  const style = getComputedStyle(document.documentElement);
  const textColor = style.getPropertyValue("--text-dim").trim() || "#888888";
  const accent = style.getPropertyValue("--accent").trim() || "#4fa3ff";
  const palette = minimapPalette(style, activePath);
  const cacheKey =
    (activePath || "") +
    "|" +
    palette.comment +
    palette.string +
    palette.number +
    palette.keyword +
    palette.operator +
    palette.name +
    palette.type +
    palette.property;
  const maxChars = Math.max(4, Math.floor((cssW - 6) / Math.max(1, fs * 0.58)));
  const maxLines = Math.min(doc.lines, 20000);
  const ensureTokens = (): MiniSpan[][] => {
    if (miniCacheDoc !== view.state.doc || miniCacheKey !== cacheKey) {
      miniCacheLines = buildMinimapTokens(view, palette);
      miniCacheDoc = view.state.doc;
      miniCacheKey = cacheKey;
    }
    return miniCacheLines;
  };
  const tokens = ensureTokens();
  const charW = fs * 0.58;
  const expandTabs = (s: string) => s.replace(/\t/g, "  ");
  const colAt = (raw: string, idx: number) => {
    let c = idx;
    for (let k = 0; k < idx && k < raw.length; k++) if (raw[k] === "\t") c++;
    return c;
  };
  ctx.globalAlpha = 0.75;
  for (let i = 1; i <= maxLines; i++) {
    const y = (i - 1) * lineH;
    if (y > contentH) break;
    const raw = doc.line(i).text;
    if (!raw.trim()) continue;
    const text = expandTabs(raw).trimEnd();
    const spans = tokens[i - 1];
    if (!spans || spans.length === 0) {
      ctx.fillStyle = /^\s*(\/\/|#|\/\*|\*)/.test(text)
        ? palette.comment
        : textColor;
      ctx.fillText(text.slice(0, maxChars), 4, y);
      continue;
    }
    let cursor = 0;
    for (const [sFrom, sTo, color] of spans) {
      const cFrom = colAt(raw, sFrom);
      const cTo = Math.min(maxChars, colAt(raw, sTo));
      if (cFrom >= maxChars) break;
      if (cFrom > cursor) {
        ctx.fillStyle = textColor;
        ctx.fillText(
          text.slice(cursor, Math.min(cFrom, maxChars)),
          4 + cursor * charW,
          y,
        );
      }
      if (cTo > cFrom) {
        ctx.fillStyle = color;
        ctx.fillText(text.slice(cFrom, cTo), 4 + cFrom * charW, y);
      }
      cursor = Math.max(cursor, cTo);
    }
    if (cursor < maxChars && cursor < text.length) {
      ctx.fillStyle = textColor;
      ctx.fillText(text.slice(cursor, maxChars), 4 + cursor * charW, y);
    }
  }
  ctx.globalAlpha = 1;
  // Viewport box
  const sh = Math.max(1, scroller.scrollHeight);
  const maxScroll = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
  const h = Math.max(
    6,
    Math.min(contentH, (scroller.clientHeight / sh) * contentH),
  );
  const ratio =
    scroller.scrollHeight <= scroller.clientHeight
      ? 0
      : Math.max(0, Math.min(1, scroller.scrollTop / maxScroll));
  const top = ratio * Math.max(0, contentH - h);
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.16;
  ctx.fillRect(0, top, cssW, h);
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, top + 0.5, cssW - 1, Math.max(1, h - 1));
  ctx.globalAlpha = 1;
  // Diagnostic markers for the active file
  for (const p of problems) {
    if (p.file && p.file !== activePath) continue;
    if (p.line < 1 || p.line > total) continue;
    const y = (p.line - 1) * lineH;
    if (y > contentH) continue;
    ctx.fillStyle = p.code.startsWith("W") ? "#ffb347" : "#ff5555";
    ctx.fillRect(cssW - 3, y, 3, Math.max(2, lineH));
  }
  // Current cursor line marker
  try {
    const curLine = doc.lineAt(view.state.selection.main.head).number;
    const cy = (curLine - 1) * lineH;
    if (cy <= contentH) {
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.9;
      ctx.fillRect(0, cy, 2, Math.max(2, lineH));
      ctx.globalAlpha = 1;
    }
  } catch {}
}

let breadcrumbSymbol = "";

function updateBreadcrumb() {
  breadcrumbSymbol = "";
  const bar = document.getElementById("editor-breadcrumb");
  const el = document.getElementById("breadcrumb-text");
  if (!el) return;
  if (!activePath) {
    el.textContent = "";
    if (bar) bar.style.display = "none";
    return;
  }
  if (bar) bar.style.display = "";
  const parts = activePath
    .replace(/^untitled:/, "")
    .split(/[\\/]/)
    .filter(Boolean);
  const shown = parts.length > 4 ? ["…", ...parts.slice(-4)] : parts;
  let text = shown.join("  ›  ");
  if (editorView) {
    const pos = editorView.state.selection.main.head;
    const doc = editorView.state.doc;
    const lineNo = doc.lineAt(pos).number;
    let symbol = "";
    for (let i = lineNo; i >= 1; i--) {
      const t = doc.line(i).text;
      const m =
        t.match(
          /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|def|fn|func|class|interface|struct|impl|enum|type)\s+([A-Za-z_][\w]*)/,
        ) ||
        t.match(
          /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_]\w*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_]\w*)\s*=>/,
        );
      if (m) {
        symbol = m[1];
        break;
      }
    }
    if (symbol) {
      breadcrumbSymbol = symbol;
      text += "  ›  " + symbol;
    }
  }
  el.textContent = text;
}

// Right click on the breadcrumb (nav bar): file actions and path segments.
function showBreadcrumbMenu(ev: MouseEvent) {
  const items: { label: string; fn: () => void }[] = [];
  const p = activePath;
  const push = (label: string, fn: () => void) => items.push({ label, fn });
  if (p) {
    const id = breadcrumbSymbol || "";
    if (id) {
      push("Go to " + id, () => {
        if (!editorView) return;
        const doc = editorView.state.doc;
        const re = new RegExp(
          "^\\s*(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?(?:function|def|fn|func|class|interface|struct|impl|enum|type|const|let|var)\\s+" +
            id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
            "\\b",
        );
        for (let i = 1; i <= doc.lines; i++) {
          if (re.test(doc.line(i).text)) {
            jumpToLine(i);
            return;
          }
        }
      });
    }
    push("Copy Path", () => {
      void navigator.clipboard.writeText(p).catch(() => {});
    });
    push("Copy Relative Path", () => {
      const rel =
        rootPath && p.startsWith(rootPath.replace(/[\\\\/]+$/, ""))
          ? p
              .slice(rootPath.replace(/[\\\\/]+$/, "").length)
              .replace(/^[\\\\/]+/, "")
              .replace(/\\\\/g, "/")
          : p.split(/[\\\\/]/).pop() || p;
      void navigator.clipboard.writeText(rel).catch(() => {});
    });
    push("Copy File Name", () => {
      void navigator.clipboard
        .writeText(p.split(/[\\\\/]/).pop() || p)
        .catch(() => {});
    });
    push("Reveal in Explorer", () => {
      const idx = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
      const parent = idx >= 0 ? p.substring(0, idx) : ".";
      void openPath(parent || ".").catch((e) =>
        appAlert("Reveal failed: " + e),
      );
    });
    push("Open Containing Folder", () => {
      const idx = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
      const parent = idx >= 0 ? p.substring(0, idx) : ".";
      void openFolderAt(parent || ".");
    });
    if (openFiles.has(p)) {
      push("Save", () => {
        void saveFile(p);
      });
      push("Close", () => {
        void closeFile(p);
      });
      push("Rename", () => {
        void renameActiveFromBreadcrumb(p);
      });
    }
    // Path segment jump: each folder segment in the nav bar.
    push("Copy Folder Path", () => {
      const idx = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
      const parent = idx >= 0 ? p.substring(0, idx) : p;
      void navigator.clipboard.writeText(parent).catch(() => {});
    });
  } else {
    push("Open Folder", () => {
      void openFolder();
    });
  }
  showMenu(ev, items);
}

async function renameActiveFromBreadcrumb(p: string) {
  const name = await askInput("New name:", p.split(/[\\\\\\/]/).pop() || "");
  if (!name) return;
  const idx = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
  const parent = idx >= 0 ? p.substring(0, idx) : ".";
  const newPath = joinPath(parent, name);
  if (newPath === p) return;
  try {
    await rename(p, newPath);
  } catch (e) {
    appAlert("Rename failed: " + e);
    return;
  }
  const f = openFiles.get(p);
  if (f) {
    openFiles.delete(p);
    f.path = newPath;
    f.name = name;
    openFiles.set(newPath, f);
    if (activePath === p) activePath = newPath;
  }
  renderTabs();
  renderEditor();
  if (rootPath) await refreshExplorer();
}

{
  const breadcrumb = document.getElementById("editor-breadcrumb");
  breadcrumb?.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    showBreadcrumbMenu(e as MouseEvent);
  });
}

// Right click on toolbar buttons, activity bar, title bar and terminal buttons.
function attachMenu(
  el: Element | null,
  items: { label: string; fn: () => void }[],
) {
  el?.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    e.stopPropagation();
    showMenu(e as MouseEvent, items);
  });
}

function toolbarMenuItems(): { label: string; fn: () => void }[] {
  return [
    { label: "Save File (Ctrl+S)", fn: () => void saveActive() },
    { label: "Save All Files (Ctrl+K)", fn: () => void saveAllFiles() },
    { label: "Open Folder", fn: () => void openFolder() },
    { label: "New Text File (Ctrl+N)", fn: () => void newUntitledFile() },
    { label: "Toggle Split Editor", fn: () => toggleSplitEditor() },
    { label: "Toggle Explorer", fn: () => toggleMobileSidebar() },
  ];
}

function activityMenuItems(act: string): { label: string; fn: () => void }[] {
  const items: { label: string; fn: () => void }[] = [];
  const show = (name: string) => {
    document
      .querySelectorAll(".act-btn")
      .forEach((b) =>
        b.classList.toggle("active", (b as HTMLElement).dataset.act === name),
      );
    const title = document.getElementById("sidebar-title");
    if (title) title.textContent = tr(activityTitles[name] || name);
    renderSidebar(name);
  };
  if (act === "terminal") {
    items.push(
      {
        label: "New Terminal",
        fn: () => {
          const sess = createTerminalSession();
          if (!sess) return;
          switchTerminal(sess);
          void setTerminalVisible(true).then(() =>
            restartTerminalSession(
              sess,
              rootPath || undefined,
              selectedShell || undefined,
            ),
          );
        },
      },
      {
        label: "Clear Terminal",
        fn: () => {
          if (!activeTerminal) return;
          activeTerminal.state.lines = [[]];
          activeTerminal.state.cursor = { row: 0, col: 0 };
          termState = activeTerminal.state;
          renderTerminal();
        },
      },
      {
        label: "Toggle Terminal",
        fn: () => void setTerminalVisible(!terminalVisible),
      },
    );
  } else {
    const id = act || "explorer";
    items.push({
      label: "Open " + (activityTitles[id] || id),
      fn: () => show(id),
    });
    if (id !== "explorer")
      items.push({ label: "Open Explorer", fn: () => show("explorer") });
    if (id === "explorer")
      items.push({
        label: "Refresh Explorer",
        fn: () => {
          if (rootPath) void refreshExplorer();
        },
      });
  }
  for (const key of Object.keys(activityTitles)) {
    if (key === act) continue;
    items.push({ label: "Show " + activityTitles[key], fn: () => show(key) });
  }
  return items;
}

function headerMenuItems(): { label: string; fn: () => void }[] {
  return [
    { label: "Save File (Ctrl+S)", fn: () => void saveActive() },
    { label: "Save All Files (Ctrl+K)", fn: () => void saveAllFiles() },
    { label: "New Text File (Ctrl+N)", fn: () => void newFile() },
  ];
}

document
  .querySelectorAll("#mobile-toolbar .mob-btn, #btn-split, #sidebar-menu")
  .forEach((b) => attachMenu(b, toolbarMenuItems()));
document.querySelectorAll(".act-btn").forEach((b) => {
  const act = (b as HTMLElement).dataset.act || "explorer";
  attachMenu(b, activityMenuItems(act));
});
document.querySelectorAll("#titlebar .menu-btn").forEach((b) => {
  attachMenu(b, headerMenuItems());
});
document
  .querySelectorAll(".menus")
  .forEach((el) => attachMenu(el, headerMenuItems()));
attachMenu(document.querySelector(".window-controls"), [
  { label: "Minimize", fn: () => appWindow?.minimize() },
  { label: "Maximize", fn: () => appWindow?.toggleMaximize() },
  { label: "Close", fn: () => appWindow?.close() },
]);
document
  .querySelectorAll(".term-header, .panel-header")
  .forEach((el) => attachMenu(el, toolbarMenuItems()));
attachMenu(document.getElementById("term-toggle"), [
  {
    label: "Toggle Terminal",
    fn: () => void setTerminalVisible(!terminalVisible),
  },
  {
    label: "Clear Terminal",
    fn: () => {
      if (!activeTerminal) return;
      activeTerminal.state.lines = [[]];
      activeTerminal.state.cursor = { row: 0, col: 0 };
      termState = activeTerminal.state;
      renderTerminal();
    },
  },
  {
    label: "Close Terminal",
    fn: () => {
      if (activeTerminal) closeTerminalSession(activeTerminal);
    },
  },
]);
attachMenu(document.getElementById("term-shell"), [
  {
    label: "Restart Terminal",
    fn: () => {
      if (activeTerminal) {
        void restartTerminalSession(
          activeTerminal,
          rootPath || undefined,
          selectedShell || undefined,
        );
      }
    },
  },
  {
    label: "Toggle Terminal",
    fn: () => void setTerminalVisible(!terminalVisible),
  },
]);
attachMenu(document.getElementById("term-tabs"), [
  {
    label: "New Terminal",
    fn: () => {
      const sess = createTerminalSession();
      if (!sess) return;
      switchTerminal(sess);
      void setTerminalVisible(true).then(() =>
        restartTerminalSession(
          sess,
          rootPath || undefined,
          selectedShell || undefined,
        ),
      );
    },
  },
  {
    label: "Toggle Terminal",
    fn: () => void setTerminalVisible(!terminalVisible),
  },
]);
attachMenu(document.getElementById("term-new"), [
  {
    label: "New Terminal",
    fn: () => {
      const sess = createTerminalSession();
      if (!sess) return;
      switchTerminal(sess);
      void setTerminalVisible(true).then(() =>
        restartTerminalSession(
          sess,
          rootPath || undefined,
          selectedShell || undefined,
        ),
      );
    },
  },
  {
    label: "Close Active Terminal",
    fn: () => {
      if (activeTerminal) closeTerminalSession(activeTerminal);
    },
  },
]);

async function openFolderAt(dir: string) {
  try {
    if (rootPath) await refreshExplorer();
  } catch {}
  try {
    await openPath(dir);
  } catch (e) {
    appAlert("Open folder failed: " + e);
  }
}

const bracketColorPlugin = ViewPlugin.fromClass(
  class {
    decorations: any;
    constructor(view: EditorView) {
      this.decorations = this.build(view);
    }
    update(update: any) {
      if (update.docChanged || update.viewportChanged)
        this.decorations = this.build(update.view);
    }
    build(view: EditorView) {
      const builder = new RangeSetBuilder<Decoration>();
      const text = view.state.doc.toString();
      const depthAt = new Array(text.length).fill(-1);
      let depth = 0;
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === "(" || ch === "{" || ch === "[") {
          depthAt[i] = depth % 3;
          depth++;
        } else if (ch === ")" || ch === "}" || ch === "]") {
          depth = Math.max(0, depth - 1);
          depthAt[i] = depth % 3;
        }
      }
      for (const { from, to } of view.visibleRanges) {
        for (let i = from; i < to; i++) {
          const d = depthAt[i];
          if (d >= 0) {
            builder.add(
              i,
              i + 1,
              Decoration.mark({ class: "bracket-depth-" + d }),
            );
          }
        }
      }
      return builder.finish();
    }
  },
  { decorations: (v: any) => v.decorations },
);

// ---- Color picker for code files (CSS, HTML, JS, etc.) ----
const COLOR_CODE_EXTS = new Set([
  "css",
  "scss",
  "sass",
  "less",
  "html",
  "htm",
  "vue",
  "svelte",
  "js",
  "jsx",
  "mjs",
  "cjs",
  "ts",
  "tsx",
  "json",
  "jsonc",
  "xml",
  "svg",
  "py",
  "rs",
  "java",
  "cs",
  "cpp",
  "cc",
  "cxx",
  "h",
  "hpp",
  "c",
  "go",
  "php",
  "rb",
  "swift",
  "kt",
  "kts",
  "dart",
  "lua",
  "sh",
  "bash",
  "yml",
  "yaml",
]);
function supportsColorPicking(path: string | null | undefined): boolean {
  if (!path) return false;
  const ext = (path.split(".").pop() || "").toLowerCase();
  return COLOR_CODE_EXTS.has(ext);
}

interface ColorTarget {
  view: EditorView;
  from: number;
  to: number;
  close: () => void;
  set: (value: string) => void;
}
let colorPickerTarget: ColorTarget | null = null;

function cssColorToHex6(color: string): string {
  const el = document.createElement("span");
  el.style.color = color;
  el.style.display = "none";
  document.body.appendChild(el);
  const rgb = getComputedStyle(el).color;
  el.remove();
  const m = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return "#000000";
  const hex = (n: string) =>
    Math.max(0, Math.min(255, parseInt(n, 10)))
      .toString(16)
      .padStart(2, "0");
  return "#" + hex(m[1]) + hex(m[2]) + hex(m[3]);
}

function colorAlpha(color: string): number {
  const c = color.trim();
  let m = c.match(/^#([0-9a-fA-F]{8})$/);
  if (m) return parseInt(m[1].slice(6, 8), 16) / 255;
  m = c.match(/^#([0-9a-fA-F]{4})$/);
  if (m) {
    const a = parseInt(m[1][3], 16);
    return (a * 17) / 255;
  }
  m = c.match(/rgba\([^)]*[,\/]\s*([\d.]+)\s*\)$/);
  if (m) return Math.max(0, Math.min(1, parseFloat(m[1])));
  return 1;
}

function colorWithAlpha(hex6: string, alpha: number): string {
  if (alpha >= 0.999) return hex6;
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, "0");
  return hex6 + a;
}

const COLOR_PALETTE = [
  "#000000",
  "#ffffff",
  "#7f7f7f",
  "#c0c0c0",
  "#ff0000",
  "#ff7f00",
  "#ffff00",
  "#00ff00",
  "#00ffff",
  "#0000ff",
  "#7f00ff",
  "#ff00ff",
  "#8b0000",
  "#ffb6c1",
  "#ffe4b5",
  "#90ee90",
  "#87ceeb",
  "#4b0082",
  "#2e8b57",
  "#1e1e1e",
];

function openColorPicker(
  view: EditorView,
  from: number,
  to: number,
  color: string,
  anchor: HTMLElement,
) {
  colorPickerTarget?.close();
  const plate = document.createElement("div");
  plate.className = "color-plate";
  const rect = anchor.getBoundingClientRect();

  const head = document.createElement("div");
  head.className = "color-plate-head";
  const preview = document.createElement("span");
  preview.className = "color-plate-preview";
  preview.style.background = color;
  const title = document.createElement("span");
  title.textContent = "Color";
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "color-plate-close";
  closeBtn.textContent = "✕";
  closeBtn.title = "Close";
  head.append(preview, title, closeBtn);

  const grid = document.createElement("div");
  grid.className = "color-plate-grid";

  const row = document.createElement("div");
  row.className = "color-plate-row";
  const native = document.createElement("input");
  native.type = "color";
  native.className = "color-plate-native";
  native.value = cssColorToHex6(color);
  native.title = "Pick a color";
  const text = document.createElement("input");
  text.type = "text";
  text.className = "color-plate-text";
  text.spellcheck = false;
  text.value = color;
  text.title = "Type a hex, rgb() or hsl() color";
  const applyBtn = document.createElement("button");
  applyBtn.type = "button";
  applyBtn.className = "tool-btn";
  applyBtn.textContent = "Apply";
  row.append(native, text, applyBtn);
  plate.append(head, grid, row);

  const target: ColorTarget = {
    view,
    from,
    to,
    close: () => {
      document.removeEventListener("mousedown", onOutside, true);
      document.removeEventListener("keydown", onKey, true);
      plate.remove();
      if (colorPickerTarget === target) colorPickerTarget = null;
    },
    set: (value: string) => {
      const v = value.trim();
      if (!v || !CSS.supports("color", v)) {
        text.classList.add("invalid");
        return;
      }
      text.classList.remove("invalid");
      preview.style.background = v;
      if (document.activeElement !== text) text.value = v;
      const oldFrom = target.from;
      const oldTo = target.to;
      view.dispatch({
        changes: { from: oldFrom, to: oldTo, insert: v },
        selection: { anchor: oldFrom + v.length },
      });
      target.to = oldFrom + v.length;
      window.setTimeout(() => {
        const old = cssColorToHex6(v);
        if (document.activeElement !== native) native.value = old;
      }, 0);
    },
  };
  colorPickerTarget = target;

  for (const c of COLOR_PALETTE) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "color-plate-cell";
    b.style.background = c;
    b.title = c;
    b.addEventListener("click", () => {
      target.set(c);
      target.close();
      view.focus();
    });
    grid.appendChild(b);
  }
  const alpha = colorAlpha(color);
  native.addEventListener("input", () => {
    target.set(colorWithAlpha(native.value, alpha));
  });
  native.addEventListener("change", () => {
    target.set(colorWithAlpha(native.value, alpha));
  });
  text.addEventListener("input", () => {
    if (CSS.supports("color", text.value.trim())) {
      target.set(text.value);
    } else {
      text.classList.add("invalid");
    }
  });
  text.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      target.set(text.value);
      if (CSS.supports("color", text.value.trim())) {
        target.close();
        view.focus();
      }
    } else if (e.key === "Escape") {
      target.close();
      view.focus();
    }
  });
  applyBtn.addEventListener("click", () => {
    target.set(text.value);
    if (CSS.supports("color", text.value.trim())) {
      target.close();
      view.focus();
    }
  });
  closeBtn.addEventListener("click", () => {
    target.close();
    view.focus();
  });
  const onOutside = (e: MouseEvent) => {
    if (!plate.contains(e.target as Node)) target.close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      target.close();
      view.focus();
    }
  };
  document.addEventListener("mousedown", onOutside, true);
  document.addEventListener("keydown", onKey, true);

  document.body.appendChild(plate);
  const pw = plate.offsetWidth || 220;
  const ph = plate.offsetHeight || 160;
  let left = rect.left;
  let top = rect.bottom + 6;
  if (left + pw > window.innerWidth - 8) left = window.innerWidth - pw - 8;
  if (top + ph > window.innerHeight - 8) top = Math.max(8, rect.top - ph - 6);
  plate.style.left = Math.max(8, left) + "px";
  plate.style.top = Math.max(8, top) + "px";
}

class ColorSwatchWidget extends WidgetType {
  constructor(
    readonly color: string,
    readonly from: number,
    readonly to: number,
  ) {
    super();
  }
  eq(other: WidgetType) {
    return (
      other instanceof ColorSwatchWidget &&
      other.color === this.color &&
      other.from === this.from &&
      other.to === this.to
    );
  }
  toDOM(view: EditorView) {
    const sw = document.createElement("span");
    sw.className = "cm-color-swatch";
    sw.style.background = this.color;
    sw.title = this.color + " — click to pick a color";
    sw.setAttribute("aria-label", "Pick color " + this.color);
    sw.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openColorPicker(view, this.from, this.to, this.color, sw);
    });
    return sw;
  }
  ignoreEvent() {
    return true;
  }
}

const colorSwatchPlugin = ViewPlugin.fromClass(
  class {
    decorations: any;
    constructor(view: EditorView) {
      this.decorations = this.build(view);
    }
    update(update: any) {
      if (update.docChanged || update.viewportChanged)
        this.decorations = this.build(update.view);
    }
    build(view: EditorView) {
      const builder = new RangeSetBuilder<Decoration>();
      const re =
        /#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3,4}\b|\b(?:rgba?|hsla?)\([^()\n]{1,120}\)/g;
      for (const { from, to } of view.visibleRanges) {
        const text = view.state.doc.sliceString(from, to);
        re.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = re.exec(text))) {
          const value = m[0];
          const start = from + m.index;
          const end = start + value.length;
          const before =
            start > 0 ? view.state.doc.sliceString(start - 1, start) : "";
          if (value.startsWith("#")) {
            if (/[\w&]/.test(before)) continue;
            if (/[\w]/.test(text[m.index + value.length] || "")) continue;
          }
          const lineStart = text.lastIndexOf("\n", m.index) + 1;
          const linePrefix = text.slice(lineStart, m.index);
          if (/\/\//.test(linePrefix)) continue;
          if (!CSS.supports("color", value)) continue;
          builder.add(
            end,
            end,
            Decoration.widget({
              widget: new ColorSwatchWidget(value, start, end),
              side: 1,
            }),
          );
        }
      }
      return builder.finish();
    }
  },
  { decorations: (v: any) => v.decorations },
);

const indentGuidePlugin = ViewPlugin.fromClass(
  class {
    decorations: any;
    constructor(view: EditorView) {
      this.decorations = this.build(view);
    }
    update(update: any) {
      if (update.docChanged || update.viewportChanged)
        this.decorations = this.build(update.view);
    }
    build(view: EditorView) {
      const builder = new RangeSetBuilder<Decoration>();
      const tab = Math.max(1, editorSettings.tabSize);
      const doc = view.state.doc;
      for (const { from, to } of view.visibleRanges) {
        let pos = from;
        while (pos <= to) {
          const line = doc.lineAt(pos);
          const ws = (line.text.match(/^[ \t]*/) || [""])[0];
          let cols = 0;
          for (const ch of ws) cols += ch === "\t" ? tab - (cols % tab) : 1;
          const levels = Math.min(12, Math.floor(cols / tab));
          if (levels > 0)
            builder.add(
              line.from,
              line.from,
              Decoration.line({ class: "cm-indent-line cm-indent-" + levels }),
            );
          pos = line.to + 1;
        }
      }
      return builder.finish();
    }
  },
  { decorations: (v: any) => v.decorations },
);

const linkPattern = /(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;

function stripLinkTail(url: string): string {
  return url.replace(/[.,;:!?\])}]+$/, "");
}

function linkAtPos(doc: any, pos: number): string | null {
  const line = doc.lineAt(pos);
  const text = line.text;
  linkPattern.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = linkPattern.exec(text))) {
    const url = stripLinkTail(m[0]);
    const from = line.from + m.index;
    if (url && pos >= from && pos <= from + url.length) return url;
  }
  return null;
}

const linkHighlightPlugin = ViewPlugin.fromClass(
  class {
    decorations: any;
    constructor(view: EditorView) {
      this.decorations = this.build(view);
    }
    update(update: any) {
      if (update.docChanged || update.viewportChanged)
        this.decorations = this.build(update.view);
    }
    build(view: EditorView) {
      const builder = new RangeSetBuilder<Decoration>();
      const doc = view.state.doc;
      const seen = new Set<number>();
      for (const { from, to } of view.visibleRanges) {
        let pos = from;
        while (pos <= to) {
          const line = doc.lineAt(pos);
          if (!seen.has(line.number)) {
            seen.add(line.number);
            const text = line.text;
            linkPattern.lastIndex = 0;
            let m: RegExpExecArray | null;
            while ((m = linkPattern.exec(text))) {
              const url = stripLinkTail(m[0]);
              if (!url) continue;
              const start = line.from + m.index;
              builder.add(
                start,
                start + url.length,
                Decoration.mark({ class: "cm-link" }),
              );
            }
          }
          pos = line.to + 1;
        }
      }
      return builder.finish();
    }
  },
  { decorations: (v: any) => v.decorations },
);

const linkClickHandler = EditorView.domEventHandlers({
  mousedown(event: MouseEvent, view: EditorView) {
    if (!event.ctrlKey && !event.metaKey) return false;
    const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
    if (pos == null) return false;
    const link = linkAtPos(view.state.doc, pos);
    if (!link) return false;
    event.preventDefault();
    void openPath(link.startsWith("www.") ? "https://" + link : link).catch(
      () => {},
    );
    return true;
  },
});

const editorTheme = EditorView.theme({
  "&": { color: "var(--text)", backgroundColor: "var(--panel)" },
  ".cm-gutters": {
    backgroundColor: "var(--panel)",
    color: "var(--muted-2)",
    border: "none",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "transparent",
    color: "var(--text)",
  },
  ".cm-content": { caretColor: "var(--caret)" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, .cm-content ::selection":
    { backgroundColor: "var(--selection)", color: "var(--sel-text)" },
  ".cm-tooltip": {
    backgroundColor: "var(--tooltip-bg)",
    color: "var(--text)",
    border: "1px solid var(--tool-border)",
    borderRadius: "6px",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": {
    backgroundColor: "var(--selection)",
    color: "var(--sel-text)",
  },
});

async function renderEditor() {
  const host = document.getElementById("editor-host");
  if (!host) return;
  if (minimapObserver) {
    minimapObserver.disconnect();
    minimapObserver = null;
  }
  minimapCanvas = null;
  revokeImageViewerUrls();
  if (!splitEnabled) focusedPane = "main";
  if (editorView) {
    editorView.destroy();
    editorView = null;
  }
  host.innerHTML = "";
  if (!activePath) {
    // Left empty so the theme's CSS empty state can show.
    updateStatusBar();
    return;
  }
  const f = openFiles.get(activePath)!;
  if (imageMimeFor(f.name) || imageMimeFor(activePath)) {
    if (splitView) {
      splitView.destroy();
      splitView = null;
    }
    let imageHost: HTMLElement = host;
    if (splitEnabled) {
      const splitRoot = document.createElement("div");
      splitRoot.className = "editor-split";
      host.appendChild(splitRoot);
      const mainWrap = document.createElement("div");
      mainWrap.className = "editor-wrap";
      splitRoot.appendChild(mainWrap);
      imageHost = mainWrap;
      buildSplitPane(splitRoot);
    }
    void renderImageViewer(imageHost, activePath, f.name);
    updateStatusBar();
    renderProblemsPanel();
    return;
  }
  try {
    await (document as any).fonts.load("14px Padauk");
    await (document as any).fonts.ready;
  } catch {}
  function smartEnter(view: EditorView): boolean {
    const state = view.state;
    const sel = state.selection.main;
    if (!sel.empty) return insertNewlineAndIndent(view);
    if (!editorSettings.autoIndent) {
      view.dispatch(
        state.update({
          changes: { from: sel.head, insert: "\n" },
          selection: { anchor: sel.head + 1 },
        }),
      );
      return true;
    }
    const pos = sel.head;
    const prev = state.doc.sliceString(pos - 1, pos);
    const next = state.doc.sliceString(pos, pos + 1);
    const pairs: Record<string, string> = { "{": "}", "[": "]", "(": ")" };
    if (pairs[prev] && pairs[prev] === next) {
      const line = state.doc.lineAt(pos);
      const indent = (line.text.match(/^\s*/) || [""])[0];
      const child = indent + "  ";
      const insert = "\n" + child + "\n" + indent;
      view.dispatch(
        state.update({
          changes: { from: pos, insert },
          selection: EditorSelection.cursor(pos + 1 + child.length),
        }),
      );
      return true;
    }
    return insertNewlineAndIndent(view);
  }

  const isHtml = /\.html?$/i.test(f.name || activePath || "");
  const isPy = /\.py$/i.test(f.name || activePath || "");
  const isJs = /\.js$/i.test(f.name || activePath || "");
  const isTs = /\.ts$/i.test(f.name || activePath || "");
  const isCss = /\.css$/i.test(f.name || activePath || "");
  const isRs = /\.rs$/i.test(f.name || activePath || "");
  const isJar = /\.jar$/i.test(f.name || activePath || "");
  const isPhp = /\.php$/i.test(f.name || activePath || "");
  const isCpp = /\.(cpp|cc|cxx|hpp|h)$/i.test(f.name || activePath || "");
  const isC = /\.c$/i.test(f.name || activePath || "");
  const isCs = /\.cs$/i.test(f.name || activePath || "");
  const isSh = /\.(sh|bash)$/i.test(f.name || activePath || "");
  const isPs1 = /\.ps(m?1|d1)$/i.test(f.name || activePath || "");
  const isBat = /\.(bat|cmd)$/i.test(f.name || activePath || "");
  const isDart = /\.dart$/i.test(f.name || activePath || "");
  const isFs = /\.fs(x|i)?$/i.test(f.name || activePath || "");
  const isGo = /\.go$/i.test(f.name || activePath || "");
  const isGit =
    /(^|[\\/])\.git(ignore|attributes|config)$/i.test(
      f.name || activePath || "",
    ) || /COMMIT_EDITMSG$/i.test(f.name || activePath || "");
  const isFortran = /\.(f|for|f90|f95|f03|f08|fpp)$/i.test(
    f.name || activePath || "",
  );
  const isKotlin = /\.kt(s)?$/i.test(f.name || activePath || "");
  const isJule = /\.jule$/i.test(f.name || activePath || "");
  const isNim = /\.nim(s|ble)?$/i.test(f.name || activePath || "");
  const isLua = /\.lua$/i.test(f.name || activePath || "");
  const isLuau = /\.luau$/i.test(f.name || activePath || "");
  const isJson = /\.json$/i.test(f.name || activePath || "");
  const isJulia = /\.jl$/i.test(f.name || activePath || "");
  const isPerl = /\.(pl|pm|t)$/i.test(f.name || activePath || "");
  const isOcaml = /\.mli?$/i.test(f.name || activePath || "");
  const langExt = isHtml
    ? htmlLanguage
    : isPy
      ? pyLanguage
      : isJs || isTs
        ? jsLanguage
        : isCss
          ? cssLanguage
          : isRs
            ? rsLanguage
            : isJar
              ? javaLanguage
              : isPhp
                ? phpLanguage
                : isCpp || isC
                  ? cppLanguage
                  : isCs
                    ? csharpLanguage
                    : isSh
                      ? shLanguage
                      : isPs1
                        ? ps1Language
                        : isBat
                          ? batLanguage
                          : isDart
                            ? dartLanguage
                            : isFs
                              ? fsharpLanguage
                              : isGo
                                ? goLanguage
                                : isGit
                                  ? gitLanguage
                                  : isFortran
                                    ? fortranLanguage
                                    : isKotlin
                                      ? kotlinLanguage
                                      : isJule
                                        ? juleLanguage
                                        : isNim
                                          ? nimLanguage
                                          : isLua
                                            ? luaLanguage
                                            : isLuau
                                              ? luauLanguage
                                              : isJson
                                                ? jsonLanguage
                                                : isJulia
                                                  ? juliaLanguage
                                                  : isPerl
                                                    ? perlLanguage
                                                    : isOcaml
                                                      ? ocamlLanguage
                                                      : akkharaLanguage;
  const hlExt = isHtml
    ? htmlHighlighting
    : isPy
      ? pyHighlighting
      : isJs || isTs
        ? jsHighlighting
        : isCss
          ? cssHighlighting
          : isRs
            ? rsHighlighting
            : isJar
              ? javaHighlighting
              : isPhp
                ? phpHighlighting
                : isCpp || isC
                  ? cppHighlighting
                  : isCs
                    ? csharpHighlighting
                    : isSh
                      ? shHighlighting
                      : isPs1
                        ? ps1Highlighting
                        : isBat
                          ? batHighlighting
                          : isDart
                            ? dartHighlighting
                            : isFs
                              ? fsharpHighlighting
                              : isGo
                                ? goHighlighting
                                : isGit
                                  ? gitHighlighting
                                  : isFortran
                                    ? fortranHighlighting
                                    : isKotlin
                                      ? kotlinHighlighting
                                      : isJule
                                        ? juleHighlighting
                                        : isNim
                                          ? nimHighlighting
                                          : isLua
                                            ? luaHighlighting
                                            : isLuau
                                              ? luauHighlighting
                                              : isJson
                                                ? jsonHighlighting
                                                : isJulia
                                                  ? juliaHighlighting
                                                  : isPerl
                                                    ? perlHighlighting
                                                    : isOcaml
                                                      ? ocamlHighlighting
                                                      : akkharaHighlighting;
  const primaryPath = activePath;
  const exts: any[] = [
    editorTheme,
    langExt,
    hlExt,
    linkHighlightPlugin,
    linkClickHandler,
    imeAccept,
    autocompletion({ override: [akkharaCompletion] }),
    search(),
    history(),
    keymap.of([
      ...historyKeymap,
      ...completionKeymap,
      ...closeBracketsKeymap,
      ...searchKeymap,
      ...foldKeymap,
      { key: "Tab", run: acceptCompletion },
      {
        key: "Enter",
        run: (view: any) => acceptCompletion(view) || smartEnter(view),
      },
      indentWithTab,
    ]),
    EditorView.updateListener.of((u) => {
      if (u.selectionSet || u.docChanged) {
        updateStatusBar();
        scheduleMinimapDraw();
      }
      if (u.docChanged) {
        dropStaleProblems(primaryPath);
        renderProblemsPanel();
        if (debugPanelEl && debugPanelEl.isConnected) scheduleDebugRefresh();
        const of = openFiles.get(primaryPath);
        if (of) {
          const cur = u.state.doc.toString();
          if (cur !== of.content) {
            of.dirty = true;
            of.content = cur;
            renderTabs();
            scheduleAutoSave(primaryPath);
          }
        }
      }
    }),
  ];
  if (editorSettings.autoCloseBrackets) exts.push(closeBrackets());
  if (supportsColorPicking(f?.name || activePath)) exts.push(colorSwatchPlugin);
  if (editorSettings.bracketColorization) {
    exts.push(bracketColorPlugin);
    exts.push(bracketMatching());
  }
  if (editorSettings.indentGuides) exts.push(indentGuidePlugin);
  if (editorSettings.codeFolding) {
    exts.push(codeFolding());
    exts.push(foldGutter());
  }
  if (editorSettings.lineNumbers) exts.push(lineNumbers());
  if (editorSettings.highlightActiveLine) exts.push(highlightActiveLine());
  if (editorSettings.showWhitespace) exts.push(highlightWhitespace());
  if (editorSettings.wordWrap) exts.push(EditorView.lineWrapping);
  exts.push(EditorState.tabSize.of(editorSettings.tabSize));
  exts.push(indentUnit.of(" ".repeat(Math.max(1, editorSettings.tabSize))));
  const state = EditorState.create({ doc: f.content, extensions: exts });
  if (splitView) {
    splitView.destroy();
    splitView = null;
  }
  let splitRoot: HTMLElement | null = null;
  const editorWrap = document.createElement("div");
  editorWrap.className = "editor-wrap";
  if (splitEnabled) {
    splitRoot = document.createElement("div");
    splitRoot.className = "editor-split";
    host.appendChild(splitRoot);
    splitRoot.appendChild(editorWrap);
  } else {
    host.appendChild(editorWrap);
  }
  editorView = new EditorView({ state, parent: editorWrap });
  try {
    editorView.dom.style.setProperty(
      "--indent-guide-step",
      editorView.defaultCharacterWidth * editorSettings.tabSize + "px",
    );
  } catch {}
  if (editorSettings.minimap) attachMinimap(editorWrap);

  if (splitEnabled && splitRoot) buildSplitPane(splitRoot);
  editorView.dom.classList.toggle(
    "no-cursor-blink",
    !editorSettings.cursorBlink,
  );
  editorView.dom.classList.toggle("smooth-scroll", editorSettings.smoothScroll);
  editorView.dom.classList.toggle(
    "cursor-style-block",
    editorSettings.cursorStyle === "block",
  );
  editorView.dom.classList.toggle(
    "cursor-style-underline",
    editorSettings.cursorStyle === "underline",
  );
  editorView.dom.classList.toggle("smooth-caret", editorSettings.smoothCaret);
  editorView.dom.addEventListener("focusin", () => {
    focusedPane = "main";
  });
  updateStatusBar();
  renderProblemsPanel();
  if (debugPanelEl && debugPanelEl.isConnected) scheduleDebugRefresh();
}

function languageExtsFor(path: string, name?: string): any[] {
  const n = name || path;
  const isHtml = /\.html?$/i.test(n);
  const isPy = /\.py$/i.test(n);
  const isJs = /\.js$/i.test(n);
  const isTs = /\.ts$/i.test(n);
  const isCss = /\.css$/i.test(n);
  const isRs = /\.rs$/i.test(n);
  const isJar = /\.jar$/i.test(n);
  const isPhp = /\.php$/i.test(n);
  const isCpp = /\.(cpp|cc|cxx|hpp|h)$/i.test(n);
  const isC = /\.c$/i.test(n);
  const isCs = /\.cs$/i.test(n);
  const isSh = /\.(sh|bash)$/i.test(n);
  const isPs1 = /\.ps(m?1|d1)$/i.test(n);
  const isBat = /\.(bat|cmd)$/i.test(n);
  const isDart = /\.dart$/i.test(n);
  const isFs = /\.fs(x|i)?$/i.test(n);
  const isGo = /\.go$/i.test(n);
  const isGit =
    /(^|[\\/])\.git(ignore|attributes|config)$/i.test(n) ||
    /COMMIT_EDITMSG$/i.test(n);
  const isFortran = /\.(f|for|f90|f95|f03|f08|fpp)$/i.test(n);
  const isKotlin = /\.kt(s)?$/i.test(n);
  const isJule = /\.jule$/i.test(n);
  const isNim = /\.nim(s|ble)?$/i.test(n);
  const isLua = /\.lua$/i.test(n);
  const isLuau = /\.luau$/i.test(n);
  const isJson = /\.json$/i.test(n);
  const isJulia = /\.jl$/i.test(n);
  const isPerl = /\.(pl|pm|t)$/i.test(n);
  const isOcaml = /\.mli?$/i.test(n);
  const langExt = isHtml
    ? htmlLanguage
    : isPy
      ? pyLanguage
      : isJs || isTs
        ? jsLanguage
        : isCss
          ? cssLanguage
          : isRs
            ? rsLanguage
            : isJar
              ? javaLanguage
              : isPhp
                ? phpLanguage
                : isCpp || isC
                  ? cppLanguage
                  : isCs
                    ? csharpLanguage
                    : isSh
                      ? shLanguage
                      : isPs1
                        ? ps1Language
                        : isBat
                          ? batLanguage
                          : isDart
                            ? dartLanguage
                            : isFs
                              ? fsharpLanguage
                              : isGo
                                ? goLanguage
                                : isGit
                                  ? gitLanguage
                                  : isFortran
                                    ? fortranLanguage
                                    : isKotlin
                                      ? kotlinLanguage
                                      : isJule
                                        ? juleLanguage
                                        : isNim
                                          ? nimLanguage
                                          : isLua
                                            ? luaLanguage
                                            : isLuau
                                              ? luauLanguage
                                              : isJson
                                                ? jsonLanguage
                                                : isJulia
                                                  ? juliaLanguage
                                                  : isPerl
                                                    ? perlLanguage
                                                    : isOcaml
                                                      ? ocamlLanguage
                                                      : akkharaLanguage;
  const hlExt = isHtml
    ? htmlHighlighting
    : isPy
      ? pyHighlighting
      : isJs || isTs
        ? jsHighlighting
        : isCss
          ? cssHighlighting
          : isRs
            ? rsHighlighting
            : isJar
              ? javaHighlighting
              : isPhp
                ? phpHighlighting
                : isCpp || isC
                  ? cppHighlighting
                  : isCs
                    ? csharpHighlighting
                    : isSh
                      ? shHighlighting
                      : isPs1
                        ? ps1Highlighting
                        : isBat
                          ? batHighlighting
                          : isDart
                            ? dartHighlighting
                            : isFs
                              ? fsharpHighlighting
                              : isGo
                                ? goHighlighting
                                : isGit
                                  ? gitHighlighting
                                  : isFortran
                                    ? fortranHighlighting
                                    : isKotlin
                                      ? kotlinHighlighting
                                      : isJule
                                        ? juleHighlighting
                                        : isNim
                                          ? nimHighlighting
                                          : isLua
                                            ? luaHighlighting
                                            : isLuau
                                              ? luauHighlighting
                                              : isJson
                                                ? jsonHighlighting
                                                : isJulia
                                                  ? juliaHighlighting
                                                  : isPerl
                                                    ? perlHighlighting
                                                    : isOcaml
                                                      ? ocamlHighlighting
                                                      : akkharaHighlighting;
  return [langExt, hlExt];
}

function applyEditorDomClasses(view: EditorView) {
  view.dom.classList.toggle("no-cursor-blink", !editorSettings.cursorBlink);
  view.dom.classList.toggle("smooth-scroll", editorSettings.smoothScroll);
  view.dom.classList.toggle(
    "cursor-style-block",
    editorSettings.cursorStyle === "block",
  );
  view.dom.classList.toggle(
    "cursor-style-underline",
    editorSettings.cursorStyle === "underline",
  );
  view.dom.classList.toggle("smooth-caret", editorSettings.smoothCaret);
  try {
    view.dom.style.setProperty(
      "--indent-guide-step",
      view.defaultCharacterWidth * editorSettings.tabSize + "px",
    );
  } catch {}
}

function secondaryExtensions(filePath: string): any[] {
  const f = openFiles.get(filePath);
  const exts: any[] = [
    editorTheme,
    ...languageExtsFor(filePath, f?.name),
    linkHighlightPlugin,
    linkClickHandler,
    imeAccept,
    autocompletion({ override: [akkharaCompletion] }),
    search(),
    history(),
    keymap.of([
      ...historyKeymap,
      ...completionKeymap,
      ...closeBracketsKeymap,
      ...searchKeymap,
      ...foldKeymap,
      { key: "Tab", run: acceptCompletion },
      indentWithTab,
    ]),
    EditorView.updateListener.of((u) => {
      if (!u.docChanged) return;
      dropStaleProblems(filePath);
      const of = openFiles.get(filePath);
      if (!of) return;
      const cur = u.state.doc.toString();
      if (cur !== of.content) {
        of.dirty = true;
        of.content = cur;
        renderTabs();
        scheduleAutoSave(filePath);
      }
    }),
  ];
  if (editorSettings.autoCloseBrackets) exts.push(closeBrackets());
  if (supportsColorPicking(f?.name || activePath)) exts.push(colorSwatchPlugin);
  if (editorSettings.bracketColorization) {
    exts.push(bracketColorPlugin);
    exts.push(bracketMatching());
  }
  if (editorSettings.indentGuides) exts.push(indentGuidePlugin);
  if (editorSettings.codeFolding) {
    exts.push(codeFolding());
    exts.push(foldGutter());
  }
  if (editorSettings.lineNumbers) exts.push(lineNumbers());
  if (editorSettings.highlightActiveLine) exts.push(highlightActiveLine());
  if (editorSettings.showWhitespace) exts.push(highlightWhitespace());
  if (editorSettings.wordWrap) exts.push(EditorView.lineWrapping);
  exts.push(EditorState.tabSize.of(editorSettings.tabSize));
  exts.push(indentUnit.of(" ".repeat(Math.max(1, editorSettings.tabSize))));
  return exts;
}

function updateSplitButton() {
  const b = document.getElementById("btn-split");
  if (b) {
    b.textContent = splitEnabled ? "Unsplit" : "Split";
    b.title =
      (splitEnabled ? "Close split editor" : "Split editor") + " (Ctrl+\\)";
    b.classList.toggle("active", splitEnabled);
  }
  const mb = document.getElementById("mob-split");
  if (mb) {
    mb.textContent = splitEnabled ? "Unsplit" : "Split";
    mb.title = splitEnabled ? "Close split editor" : "Split editor";
    mb.classList.toggle("active", splitEnabled);
    mb.setAttribute("aria-pressed", String(splitEnabled));
  }
}

function toggleSplitEditor() {
  if (!activePath) return;
  splitEnabled = !splitEnabled;
  updateSplitButton();
  renderEditor();
}

function focusPane(pane: "main" | "split") {
  if (pane === "split") {
    if (!splitEnabled || !splitView) return;
    focusedPane = "split";
    splitView.focus();
  } else {
    if (!editorView) return;
    focusedPane = "main";
    editorView.focus();
  }
}

function buildSplitPane(splitRoot: HTMLElement) {
  splitRoot
    .querySelectorAll(".split-divider, .split-pane")
    .forEach((el) => el.remove());
  if (splitView) {
    splitView.destroy();
    splitView = null;
  }
  focusedPane = "main";
  const keys = [...openFiles.keys()];
  if (!splitPath || !openFiles.has(splitPath) || splitPath === activePath) {
    splitPath = keys.find((k) => k !== activePath) || null;
  }
  const divider = document.createElement("div");
  divider.className = "split-divider";
  const pane = document.createElement("div");
  pane.className = "split-pane";
  const header = document.createElement("div");
  header.className = "split-header";
  const sel = document.createElement("select");
  sel.title = "File in split pane";
  for (const p of keys) {
    const o = document.createElement("option");
    o.value = p;
    o.textContent = openFiles.get(p)!.name;
    if (p === splitPath) o.selected = true;
    sel.appendChild(o);
  }
  sel.addEventListener("change", () => {
    splitPath = sel.value;
    buildSplitPane(splitRoot);
  });
  const closeBtn = document.createElement("button");
  closeBtn.className = "tool-btn";
  closeBtn.textContent = "✕";
  closeBtn.title = "Close split";
  closeBtn.addEventListener("click", () => {
    splitEnabled = false;
    updateSplitButton();
    renderEditor();
  });
  header.append(sel, closeBtn);
  pane.appendChild(header);
  if (!splitPath) {
    const hint = document.createElement("div");
    hint.className = "split-hint";
    hint.textContent = "Open a second file to view it here.";
    pane.appendChild(hint);
  } else {
    const host = document.createElement("div");
    host.className = "split-host";
    pane.appendChild(host);
    const f = openFiles.get(splitPath)!;
    if (imageMimeFor(f.name) || imageMimeFor(splitPath)) {
      void renderImageViewer(host, splitPath, f.name);
    } else {
      const state = EditorState.create({
        doc: f.content,
        extensions: secondaryExtensions(splitPath),
      });
      splitView = new EditorView({ state, parent: host });
      applyEditorDomClasses(splitView);
      splitView.dom.addEventListener("focusin", () => {
        focusedPane = "split";
      });
    }
  }
  splitRoot.append(divider, pane);
}

function diagnosticRange(
  doc: any,
  p: Problem,
): { from: number; to: number } | null {
  if (p.line < 1 || p.line > doc.lines) return null;
  const line = doc.line(p.line);
  const text: string = line.text;
  const lead = (text.match(/^\s*/) || [""])[0].length;
  const endOfText = text.replace(/\s+$/, "").length;
  const stmtFrom = line.from + lead;
  const stmtTo = line.from + endOfText;
  if (p.col != null) {
    const col = Math.max(0, Math.min(p.col, text.length));
    if (col < endOfText) {
      const wordChar = (c: string) => /[\p{L}\p{N}_]/u.test(c);
      let a = col;
      let b = col + 1;
      if (wordChar(text[col] || "")) {
        while (a > 0 && wordChar(text[a - 1])) a--;
        while (b < text.length && wordChar(text[b])) b++;
      }
      return { from: line.from + a, to: line.from + Math.max(b, a + 1) };
    }
    // Error at end of line (for example a missing ';'): underline the statement.
  }
  if (stmtTo > stmtFrom) return { from: stmtFrom, to: stmtTo };
  const to = Math.min(doc.length, line.from + 1);
  if (to <= line.from) return null;
  return { from: line.from, to };
}

function diagnosticsFor(
  doc: any,
  file: string | null,
  includeFileless: boolean,
): Diagnostic[] {
  const diags: Diagnostic[] = [];
  const liveIndex = new Map<string, number>();
  if (file && /\.akk$/i.test(file)) {
    for (const lp of checkAkkhara(doc.toString())) {
      if (lp.line < 1 || lp.line > doc.lines) continue;
      const line = doc.line(lp.line);
      const from = Math.min(
        doc.length,
        line.from + Math.max(0, Math.min(lp.from, line.length)),
      );
      const to = Math.min(
        doc.length,
        line.from + Math.min(line.length, Math.max(lp.to, lp.from + 1)),
      );
      if (to <= from) continue;
      liveIndex.set(lp.code + ":" + lp.line, diags.length);
      diags.push({
        from,
        to,
        severity: lp.code.startsWith("W") ? "warning" : "error",
        message: lp.message,
      });
    }
  }
  for (const p of problems) {
    if (p.file ? !sameFile(p.file, file ?? "") : !includeFileless) continue;
    const key = p.code + ":" + p.line;
    if (liveIndex.has(key)) {
      // The live Myanmar message replaces the compiler '(';')' wording.
      liveIndex.delete(key);
      continue;
    }
    const r = diagnosticRange(doc, p);
    if (!r) continue;
    diags.push({
      from: r.from,
      to: r.to,
      severity: p.code.startsWith("W") ? "warning" : "error",
      message: p.hint ? p.text + "\n" + p.hint : p.text,
    });
  }
  return diags;
}

function applyDiagnosticsToView(
  view: EditorView,
  file: string | null,
  includeFileless: boolean,
) {
  try {
    view.dispatch(
      setDiagnostics(
        view.state,
        diagnosticsFor(view.state.doc, file, includeFileless),
      ),
    );
  } catch {}
}

function syncInlineDiagnostics() {
  if (editorView && activePath) {
    applyDiagnosticsToView(editorView, activePath, true);
  }
  if (splitView && splitPath) {
    applyDiagnosticsToView(splitView, splitPath, splitPath === activePath);
  }
  scheduleMinimapDraw();
}

function languageForPath(p: string | null): string {
  if (!p) return "Plain Text";
  const ext = p.split(".").pop()?.toLowerCase() || "";
  const map: Record<string, string> = {
    akk: "Akkhara",
    png: "Image",
    apng: "Image",
    jpg: "Image",
    jpeg: "Image",
    jfif: "Image",
    gif: "Image",
    webp: "Image",
    bmp: "Image",
    ico: "Image",
    svg: "SVG",
    avif: "Image",
    tif: "Image",
    tiff: "Image",
    py: "Python",
    js: "JavaScript",
    ts: "TypeScript",
    html: "HTML",
    htm: "HTML",
    css: "CSS",
    rs: "Rust",
    java: "Java",
    cpp: "C++",
    cc: "C++",
    c: "C",
    cs: "C#",
    go: "Go",
    json: "JSON",
    md: "Markdown",
    sh: "Shell",
    ps1: "PowerShell",
    bat: "Batch",
    lua: "Lua",
    kt: "Kotlin",
    dart: "Dart",
    php: "PHP",
    rb: "Ruby",
    swift: "Swift",
    xml: "XML",
    yml: "YAML",
    yaml: "YAML",
  };
  return map[ext] || "Plain Text";
}

async function refreshStatusBarBranch() {
  const el = document.getElementById("status-git");
  if (!el) return;
  if (!rootPath) {
    el.textContent = "";
    return;
  }
  try {
    const cmd = Command.create("git", ["branch", "--show-current"], {
      cwd: rootPath,
    });
    const res = await cmd.execute();
    const branch = (res.stdout || "").trim();
    el.textContent = branch ? "⎇ " + branch : "";
  } catch {
    el.textContent = "";
  }
}

function setStatusProgress(text: string) {
  const el = document.getElementById("status-progress");
  if (!el) return;
  el.textContent = text;
  el.style.display = text ? "" : "none";
}
function clearStatusProgress() {
  setStatusProgress("");
}
function updateStatusBar() {
  updateBreadcrumb();
  scheduleMinimapDraw();
  const el = document.getElementById("status-bar");
  if (!el) return;
  el.innerHTML = "";
  const mk = (text: string, id?: string) => {
    const s = document.createElement("span");
    if (id) s.id = id;
    s.textContent = text;
    s.style.marginRight = "14px";
    return s;
  };
  if (!editorView) {
    el.appendChild(
      mk(
        getLanguage() === "my"
          ? "လိုင်း 1၊ ကော်လံ 1"
          : "Ln 1, Col 1",
      ),
    );
  } else {
    const pos = editorView.state.selection.main.head;
    const line = editorView.state.doc.lineAt(pos);
    const col = pos - line.from + 1;
    el.appendChild(
      mk(
        getLanguage() === "my"
          ? `လိုင်း ${line.number}၊ ကော်လံ ${col}`
          : `Ln ${line.number}, Col ${col}`,
      ),
    );
  }
  el.appendChild(mk("UTF-8"));
  el.appendChild(mk(languageForPath(activePath)));
  el.appendChild(mk("", "status-problems"));
  el.appendChild(mk("", "status-git"));
  const prog = mk("", "status-progress");
  prog.style.display = "none";
  el.appendChild(prog);
  updateProblemsStatus();
  void refreshStatusBarBranch();
}

function updateProblemsStatus() {
  const el = document.getElementById("status-problems");
  if (!el) return;
  let errors = 0;
  let warnings = 0;
  if (editorView && activePath) {
    for (const d of diagnosticsFor(editorView.state.doc, activePath, true)) {
      if (d.severity === "warning") warnings++;
      else errors++;
    }
  } else {
    for (const p of problems) {
      if (p.code.startsWith("W")) warnings++;
      else errors++;
    }
  }
  const parts: string[] = [];
  if (errors > 0) parts.push(`✖ ${errors}`);
  if (warnings > 0) parts.push(`⚠ ${warnings}`);
  el.textContent = parts.join("  ");
  el.style.color = errors > 0 ? "#ff5555" : warnings > 0 ? "#ffb347" : "";
  el.style.display = parts.length ? "" : "none";
}

function formatContent(text: string): string {
  if (!editorSettings.formatOnSave) return text;
  return text
    .split("\n")
    .map((l) => l.replace(/[ \t]+$/, ""))
    .join("\n");
}
async function saveActive(): Promise<boolean> {
  const target =
    splitEnabled && focusedPane === "split" && splitPath
      ? splitPath
      : activePath;
  if (!target) return true;
  if (target.startsWith("untitled:")) {
    return await saveUntitledFile(target);
  }
  const f = openFiles.get(target);
  if (!f) return true;
  if (isImageFile(f.name) || isImageFile(target)) return true;
  const view =
    target === activePath
      ? editorView
      : target === splitPath
        ? splitView
        : null;
  const original = view ? view.state.doc.toString() : f.content;
  let content = formatContent(original);
  if (view && content !== original) {
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: content },
    });
  }
  try {
    await writeTextFile(target, content);
    f.content = content;
    f.dirty = false;
    renderTabs();
    if (editorSettings.akkCheckOnSave && /\.akk$/i.test(target)) {
      void runSaveCheck(target);
    }
    showToast(tr("Saved") + " " + f.name);
    return true;
  } catch (e) {
    appAlert("Save failed: " + e);
    return false;
  }
}

// Optional background check: run the akk compiler after saving a .akk file.
const saveCheckSeq = new Map<string, number>();
async function runSaveCheck(file: string) {
  const seq = (saveCheckSeq.get(file) || 0) + 1;
  saveCheckSeq.set(file, seq);
  const cwd = file.replace(/[\\/][^\\/]*$/, "") || undefined;
  setStatusProgress("akk check...");
  try {
    const cmd = Command.create(akkPath, [file], { cwd });
    const res = await cmd.execute();
    if (saveCheckSeq.get(file) !== seq) return;
    const out = (res.stdout || "") + "\n" + (res.stderr || "");
    for (let i = problems.length - 1; i >= 0; i--) {
      const pf = problems[i].file;
      if (pf && sameFile(pf, file)) problems.splice(i, 1);
    }
    problemBuffer = "";
    pendingProblem = null;
    frameSourceStart = -1;
    reportFile = null;
    collectProblems(out, file);
    renderProblemsPanel();
  } catch {
    // The compiler may be missing or configured differently; keep silent.
  } finally {
    if (saveCheckSeq.get(file) === seq) clearStatusProgress();
  }
}

// Menu: File -> Save
document.querySelectorAll(".menu-btn").forEach((b) => {
  if (b.textContent === "File") {
    b.addEventListener("click", (e) => {
      e.preventDefault();
      showFileMenu(e as MouseEvent);
    });
  }
  if (b.textContent === "Edit") {
    b.addEventListener("click", (e) => {
      e.preventDefault();
      showEditMenu(e as MouseEvent);
    });
  }
  if (b.textContent === "Selection") {
    b.addEventListener("click", (e) => {
      e.preventDefault();
      showSelectionMenu(e as MouseEvent);
    });
  }
  if (b.textContent === "View") {
    b.addEventListener("click", (e) => {
      e.preventDefault();
      showViewMenu(e as MouseEvent);
    });
  }
  if (b.textContent === "Go") {
    b.addEventListener("click", (e) => {
      e.preventDefault();
      showGoMenu(e as MouseEvent);
    });
  }
  if (b.textContent === "Help") {
    b.addEventListener("click", (e) => {
      e.preventDefault();
      showHelpMenu(e as MouseEvent);
    });
  }
  if (b.textContent === "Terminal") {
    b.addEventListener("click", (e) => {
      e.preventDefault();
      showTerminalMenu(e as MouseEvent);
    });
  }
});

// Terminal show/hide
let terminalVisible = true;
let terminalRunning = false;
let terminalHideTimer: number | null = null;
async function setTerminalVisible(v: boolean) {
  if (v && activeTerminal && !activeTerminal.running) {
    await restartTerminalSession(activeTerminal, rootPath || undefined);
  }
  terminalVisible = v;
  const bottomRow = document.getElementById("bottom-row");
  if (terminalHideTimer !== null) {
    window.clearTimeout(terminalHideTimer);
    terminalHideTimer = null;
  }
  if (bottomRow) {
    bottomRow.classList.remove("term-anim-in", "term-anim-out");
    if (v) {
      bottomRow.style.display = "";
      void bottomRow.offsetWidth;
      if (uiAnimationsEnabled()) bottomRow.classList.add("term-anim-in");
    } else if (uiAnimationsEnabled()) {
      bottomRow.classList.add("term-anim-out");
      terminalHideTimer = window.setTimeout(() => {
        if (!terminalVisible) bottomRow.style.display = "none";
        bottomRow.classList.remove("term-anim-out");
        terminalHideTimer = null;
      }, 150);
    } else {
      bottomRow.style.display = "none";
    }
  }
  const t = document.getElementById("term-toggle");
  if (t) t.textContent = tr(v ? "hide" : "show");
  if (v) termInput?.focus();
}
document.getElementById("term-toggle")?.addEventListener("click", async () => {
  await setTerminalVisible(!terminalVisible);
});
const termShellSel = document.getElementById(
  "term-shell",
) as HTMLSelectElement | null;
termShellSel?.addEventListener("change", async () => {
  const v = termShellSel.value;
  if (v === "custom") {
    const p = await askInput("Shell executable path:");
    if (!p) {
      termShellSel.value = selectedShell || "";
      return;
    }
    selectedShell = p;
  } else {
    selectedShell = v || null;
  }
  if (terminalVisible && activeTerminal)
    await restartTerminalSession(
      activeTerminal,
      rootPath || undefined,
      selectedShell || undefined,
    );
});

// Keyboard shortcut Ctrl+S
window.addEventListener("keydown", async (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    saveActive();
  }
  if (
    (e.ctrlKey || e.metaKey) &&
    e.key.toLowerCase() === "k" &&
    !e.shiftKey &&
    !e.altKey
  ) {
    // Ctrl+K alone -> save all files
    e.preventDefault();
    saveAllFiles();
  }
  if (
    (e.ctrlKey || e.metaKey) &&
    e.key.toLowerCase() === "n" &&
    !e.shiftKey &&
    !e.altKey
  ) {
    e.preventDefault();
    newUntitledFile();
  }
  if (e.ctrlKey && e.altKey && e.metaKey && e.key.toLowerCase() === "n") {
    e.preventDefault();
    newFile();
  }
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "n") {
    e.preventDefault();
    newWindow();
  }
  // Split editor shortcuts
  if (
    (e.ctrlKey || e.metaKey) &&
    !e.shiftKey &&
    !e.altKey &&
    (e.key === "\\" || e.code === "Backslash")
  ) {
    e.preventDefault();
    toggleSplitEditor();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key === "1") {
    e.preventDefault();
    focusPane("main");
    return;
  }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key === "2") {
    e.preventDefault();
    focusPane("split");
    return;
  }
  // Terminal shortcuts
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === "`") {
    e.preventDefault();
    setTerminalVisible(!terminalVisible);
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "`") {
    e.preventDefault();
    (async () => {
      const sess = createTerminalSession();
      if (!sess) return;
      switchTerminal(sess);
      await setTerminalVisible(true);
      await restartTerminalSession(
        sess,
        rootPath || undefined,
        selectedShell || undefined,
      );
      sess.input.focus();
    })();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key === "PageDown") {
    if (terminals.length >= 2 && activeTerminal) {
      e.preventDefault();
      const i = terminals.indexOf(activeTerminal);
      switchTerminal(terminals[(i + 1) % terminals.length]);
    }
  }
  if ((e.ctrlKey || e.metaKey) && e.key === "PageUp") {
    if (terminals.length >= 2 && activeTerminal) {
      e.preventDefault();
      const i = terminals.indexOf(activeTerminal);
      switchTerminal(terminals[(i - 1 + terminals.length) % terminals.length]);
    }
  }
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "w") {
    if (
      activeTerminal &&
      (document.activeElement === (activeTerminal as any).input ||
        terminalVisible)
    ) {
      e.preventDefault();
      closeTerminalSession(activeTerminal);
    }
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l") {
    const activeEl = document.activeElement as HTMLElement | null;
    if (activeEl && activeEl.id === "term-input") {
      e.preventDefault();
      if (!activeTerminal) return;
      activeTerminal.state.lines = [[]];
      activeTerminal.state.cursor = { row: 0, col: 0 };
      termState = activeTerminal.state;
      renderTerminal();
      if (termOutput) {
        fitTerminalCanvas();
        termOutput.scrollTop = 0;
      }
    }
  }
  if (e.key === "F5") {
    e.preventDefault();
    runFile();
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
    e.preventDefault();
    buildFile();
  }
  if (e.key === "Delete") {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable)
    )
      return;
    if (editorView && editorView.hasFocus) return;
    if (selectedPaths.size === 0) return;
    e.preventDefault();
    try {
      await deleteSelected();
    } catch (err) {
      console.error(err);
    }
  }
});
document.getElementById("run-btn")?.addEventListener("click", () => runFile());
document
  .getElementById("build-btn")
  ?.addEventListener("click", () => buildFile());

function showMenu(ev: MouseEvent, items: { label: string; fn: () => void }[]) {
  document.querySelectorAll(".ctx-menu").forEach((m) => m.remove());
  const m = document.createElement("div");
  m.className = "ctx-menu";
  m.style.position = "fixed";
  m.style.left = ev.clientX + "px";
  m.style.top = ev.clientY + "px";
  m.style.zIndex = "10000";
  for (const it of items) {
    const row = document.createElement("div");
    row.className = "ctx-menu-item";
    row.textContent = tr(it.label);
    row.addEventListener("click", (e) => {
      e.stopPropagation();
      m.remove();
      try {
        it.fn();
      } catch (err) {
        console.error(err);
      }
    });
    m.appendChild(row);
  }
  document.body.appendChild(m);
  const rect = m.getBoundingClientRect();
  if (rect.right > window.innerWidth)
    m.style.left = Math.max(4, ev.clientX - rect.width) + "px";
  if (rect.bottom > window.innerHeight)
    m.style.top = Math.max(4, ev.clientY - rect.height) + "px";
  const close = (e: MouseEvent) => {
    if (e.button === 0 && !m.contains(e.target as Node)) {
      m.remove();
      document.removeEventListener("click", close);
      document.removeEventListener("contextmenu", close);
    }
  };
  setTimeout(() => {
    document.addEventListener("click", close);
    document.addEventListener("contextmenu", close);
  }, 0);
}

// Context menu
function showContextMenu(ev: MouseEvent, path: string, isDir: boolean) {
  // remove existing
  const items: { label: string; fn: () => void }[] = [];
  const targets = selectedPaths.has(path)
    ? topLevelPaths([...selectedPaths])
    : [path.replace(/[\\/]+$/, "")];
  items.push({
    label: "Cut",
    fn: async () => {
      explorerClipboard = { mode: "cut", paths: targets };
      await refreshExplorer();
    },
  });
  items.push({
    label: "Copy",
    fn: async () => {
      explorerClipboard = { mode: "copy", paths: targets };
      await refreshExplorer();
    },
  });
  items.push({
    label: "Paste",
    fn: async () => {
      if (!explorerClipboard) return;
      const dest = isDir
        ? path.replace(/[\\/]+$/, "")
        : explorerParentFolder(path);
      await pasteExplorerClipboard(dest);
    },
  });
  if (isDir) {
    items.push({
      label: "New File",
      fn: async () => {
        const name = await askInput("File name:");
        if (!name) return;
        const full = joinPath(path, name);
        expandedDirs.add(path);
        saveExpandedDirs();
        try {
          await writeTextFile(full, "");
        } catch (e) {
          appAlert("New file failed: " + e);
          return;
        }
        await refreshExplorer();
      },
    });
    items.push({
      label: "New Folder",
      fn: async () => {
        const name = await askInput("Folder name:");
        if (!name) return;
        expandedDirs.add(path);
        saveExpandedDirs();
        try {
          await mkdir(joinPath(path, name));
        } catch (e) {
          appAlert("New folder failed: " + e);
          return;
        }
        await refreshExplorer();
      },
    });
    items.push({
      label: "Collapse All Folders",
      fn: () => {
        expandedDirs.clear();
        saveExpandedDirs();
        void refreshExplorer();
      },
    });
  }
  items.push({
    label: "Rename",
    fn: () => startInlineRename(path, isDir),
  });
  items.push({
    label: "Delete",
    fn: async () => {
      if (!(await confirmDialog("Delete " + path + "?"))) return;
      try {
        await remove(path, { recursive: true });
      } catch (e) {
        appAlert("Delete failed: " + e);
        return;
      }
      removeOpenFilesUnder(path);
      if (
        activePath === path ||
        (activePath &&
          activePath.startsWith(path.replace(/[\\/]+$/, "") + pathSep(path)))
      ) {
        activePath = openFiles.size ? [...openFiles.keys()][0] : null;
        renderEditor();
      }
      renderTabs();
      await refreshExplorer();
    },
  });
  items.push({
    label: "Copy Path",
    fn: async () => {
      try {
        await navigator.clipboard.writeText(path);
      } catch {}
    },
  });
  items.push({
    label: isDir ? "Reveal Folder in Explorer" : "Reveal in Explorer",
    fn: async () => {
      try {
        await openPath(isDir ? path : path.replace(/[\\/][^\\/]*$/, "") || ".");
      } catch (e) {
        appAlert("Reveal failed: " + e);
      }
    },
  });
  showMenu(ev, items);
}

function showTabContextMenu(ev: MouseEvent, path: string) {
  const items: { label: string; fn: () => void }[] = [
    {
      label: "Close",
      fn: async () => {
        await closeFile(path);
      },
    },
    {
      label: "Close Others",
      fn: async () => {
        await closeOthers(path);
      },
    },
    {
      label: "Close All",
      fn: async () => {
        await closeAllFiles();
      },
    },
    {
      label: "Save",
      fn: async () => {
        await saveFile(path);
      },
    },
    {
      label: "Save All",
      fn: async () => {
        for (const p of [...openFiles.keys()]) await saveFile(p);
      },
    },
    {
      label: "Reveal in Explorer",
      fn: async () => {
        try {
          const idx = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
          const parent = idx >= 0 ? path.substring(0, idx) : ".";
          await openPath(parent || ".");
        } catch (e) {
          appAlert("Reveal failed: " + e);
        }
      },
    },
    {
      label: "Copy Path",
      fn: async () => {
        try {
          await navigator.clipboard.writeText(path);
        } catch {}
      },
    },
    {
      label: "Rename",
      fn: async () => {
        const cleanP = path;
        const name = await askInput(
          "New name:",
          cleanP.split(/[\\\/]/).pop() || "",
        );
        if (!name) return;
        const idx = Math.max(cleanP.lastIndexOf("/"), cleanP.lastIndexOf("\\"));
        const parent = cleanP.substring(0, idx);
        const newPath = joinPath(parent, name);
        if (newPath === cleanP) return;
        try {
          await rename(cleanP, newPath);
        } catch (e) {
          appAlert("Rename failed: " + e);
          return;
        }
        const f = openFiles.get(cleanP);
        if (f) {
          openFiles.delete(cleanP);
          f.path = newPath;
          f.name = name;
          openFiles.set(newPath, f);
          if (activePath === cleanP) activePath = newPath;
        }
        renderTabs();
        renderEditor();
        if (rootPath) {
          const t = document.getElementById("file-tree");
          if (t) await renderTree(t, rootPath);
        }
      },
    },
  ];
  showMenu(ev, items);
}

let untitledCounter = 1;

async function saveAllFiles() {
  const total = openFiles.size;
  let i = 0;
  setStatusProgress("Saving...");
  for (const p of [...openFiles.keys()]) {
    i++;
    setStatusProgress(`Saving ${i}/${total}`);
    await saveFile(p);
  }
  clearStatusProgress();
}

async function newUntitledFile() {
  const name = "Untitled-" + untitledCounter++;
  const path = "untitled:" + name;
  openFiles.set(path, { path, name: name + ".txt", content: "", dirty: false });
  activateTab(path);
  renderTabs();
  renderEditor();
}

async function saveUntitledFile(p: string): Promise<boolean> {
  const f = openFiles.get(p);
  if (!f) return true;
  const dest = await saveDialog({ defaultPath: f.name });
  if (!dest) return false;
  const content =
    p === activePath && editorView
      ? editorView.state.doc.toString()
      : f.content;
  try {
    await writeTextFile(dest, content);
    const name = dest.split(/[\\\/]/).pop() || dest;
    openFiles.delete(p);
    f.path = dest;
    f.name = name;
    f.content = content;
    f.dirty = false;
    openFiles.set(dest, f);
    if (activePath === p) activePath = dest;
    renderTabs();
    renderEditor();
    showToast(tr("Saved") + " " + name);
    return true;
  } catch (e) {
    appAlert("Save failed: " + e);
    return false;
  }
}

async function newWindow() {
  try {
    const label = "window-" + Date.now();
    const w = new WebviewWindow(label, {
      dragDropEnabled: false,
      url: "/",
      title: "Akkhara Editor",
      width: 1200,
      height: 800,
    });
    w.once("tauri://error", (e) => {
      console.error(e);
      appAlert("New window failed: " + e);
    });
  } catch (e) {
    appAlert("New window failed: " + e);
  }
}

function showFileMenu(ev: MouseEvent) {
  const items: { label: string; fn: () => void }[] = [
    {
      label: "Save All Files (Ctrl+K)",
      fn: () => {
        void saveAllFiles();
      },
    },
    {
      label: "Save File (Ctrl+S)",
      fn: () => {
        void saveActive();
      },
    },
    {
      label: "Open Folder (Ctrl+K O)",
      fn: () => {
        void openFolder();
      },
    },
    {
      label: "New Text File (Ctrl+N)",
      fn: () => {
        void newUntitledFile();
      },
    },
    {
      label: "New File... (Ctrl+Alt+Win+N)",
      fn: () => {
        void newFile();
      },
    },
    {
      label: "New Window (Ctrl+Shift+N)",
      fn: () => {
        void newWindow();
      },
    },
  ];
  showMenu(ev, items);
}

function showEditMenu(ev: MouseEvent) {
  const items: { label: string; fn: () => void }[] = [
    {
      label: "Undo",
      fn: () => {
        if (editorView) undo(editorView);
      },
    },
    {
      label: "Redo",
      fn: () => {
        if (editorView) redo(editorView);
      },
    },
    {
      label: "Cut",
      fn: async () => {
        if (!editorView) return;
        const sel = editorView.state.selection.main;
        const text = editorView.state.sliceDoc(sel.from, sel.to);
        try {
          await navigator.clipboard.writeText(text);
        } catch {}
        editorView.dispatch(
          editorView.state.update({
            changes: { from: sel.from, to: sel.to, insert: "" },
          }),
        );
      },
    },
    {
      label: "Copy",
      fn: async () => {
        if (!editorView) return;
        const sel = editorView.state.selection.main;
        const text = editorView.state.sliceDoc(sel.from, sel.to);
        try {
          await navigator.clipboard.writeText(text);
        } catch {}
      },
    },
    {
      label: "Paste",
      fn: async () => {
        if (!editorView) return;
        try {
          const text = await navigator.clipboard.readText();
          const pos = editorView.state.selection.main.head;
          editorView.dispatch(
            editorView.state.update({
              changes: { from: pos, insert: text },
              selection: { anchor: pos + text.length },
            }),
          );
        } catch {}
      },
    },
    {
      label: "Find",
      fn: () => {
        if (editorView) openSearchPanel(editorView);
      },
    },
    {
      label: "Replace",
      fn: () => {
        if (editorView) openSearchPanel(editorView);
      },
    },
    {
      label: "Select All",
      fn: () => {
        if (editorView) selectAll(editorView);
      },
    },
  ];
  showMenu(ev, items);
}

function showSelectionMenu(ev: MouseEvent) {
  const items: { label: string; fn: () => void }[] = [
    {
      label: "Select All",
      fn: () => {
        if (editorView) selectAll(editorView);
      },
    },
    {
      label: "Select Line",
      fn: () => {
        if (editorView) selectLine(editorView);
      },
    },
    {
      label: "Select Parent",
      fn: () => {
        if (editorView) selectParentSyntax(editorView);
      },
    },
    {
      label: "Add Cursor Above",
      fn: () => {
        if (editorView) addCursorAbove(editorView);
      },
    },
    {
      label: "Add Cursor Below",
      fn: () => {
        if (editorView) addCursorBelow(editorView);
      },
    },
    {
      label: "Select Next Occurrence",
      fn: () => {
        if (editorView) selectNextOccurrence(editorView);
      },
    },
    {
      label: "Select All Occurrences",
      fn: () => {
        if (editorView) selectSelectionMatches(editorView);
      },
    },
    {
      label: "Select Matching Bracket",
      fn: () => {
        if (editorView) selectMatchingBracket(editorView);
      },
    },
  ];
  showMenu(ev, items);
}

function showViewMenu(ev: MouseEvent) {
  const items: { label: string; fn: () => void }[] = [
    {
      label: "Toggle Sidebar",
      fn: () => {
        const el = document.querySelector("aside.activitybar") as HTMLElement;
        if (el) el.style.display = el.style.display === "none" ? "" : "none";
      },
    },
    {
      label: "Toggle Terminal (Ctrl+`)",
      fn: async () => {
        await setTerminalVisible(!terminalVisible);
      },
    },
    {
      label: "Toggle Problems",
      fn: () => {
        const el = document.getElementById("problems-panel");
        if (el) el.style.display = el.style.display === "none" ? "" : "none";
      },
    },
    {
      label: "Toggle Status Bar",
      fn: () => {
        const el = document.getElementById("status-bar");
        if (el) el.style.display = el.style.display === "none" ? "" : "none";
      },
    },
    {
      label: "Toggle Activity Bar",
      fn: () => {
        const el = document.querySelector("aside.activitybar") as HTMLElement;
        if (el) el.style.display = el.style.display === "none" ? "" : "none";
      },
    },
    {
      label: "Toggle Word Wrap",
      fn: () => {
        const host = document.getElementById("editor-host");
        if (host) host.classList.toggle("word-wrap");
      },
    },
    {
      label: "Toggle Full Screen",
      fn: async () => {
        if (!document.fullscreenElement)
          await document.documentElement.requestFullscreen();
        else await document.exitFullscreen();
      },
    },
    {
      label: "Reset Layout",
      fn: () => {
        document
          .querySelectorAll("aside.activitybar, #problems-panel, #status-bar")
          .forEach((el: any) => (el.style.display = ""));
        const host = document.getElementById("editor-host");
        if (host) host.classList.remove("word-wrap");
      },
    },
  ];
  showMenu(ev, items);
}

function showGoMenu(ev: MouseEvent) {
  const items: { label: string; fn: () => void }[] = [
    {
      label: "Go to Line",
      fn: () => {
        if (!editorView) return;
        const n = parseInt(prompt("Line number:") || "", 10);
        if (!n || n < 1) return;
        const line = editorView.state.doc.line(
          Math.min(n, editorView.state.doc.lines),
        );
        editorView.dispatch({
          selection: { anchor: line.from },
          scrollIntoView: true,
        });
        editorView.focus();
      },
    },
    {
      label: "Go to File",
      fn: async () => {
        const p = await askInput("File path:");
        if (!p) return;
        const name = p.split(/[\\\/]/).pop() || p;
        await openFile(p, name);
      },
    },
    {
      label: "Go to Start",
      fn: () => {
        if (editorView) {
          cursorDocStart(editorView);
          editorView.focus();
        }
      },
    },
    {
      label: "Go to End",
      fn: () => {
        if (editorView) {
          cursorDocEnd(editorView);
          editorView.focus();
        }
      },
    },
    {
      label: "Go to Matching Bracket",
      fn: () => {
        if (editorView) {
          cursorMatchingBracket(editorView);
          editorView.focus();
        }
      },
    },
    {
      label: "Go to Definition",
      fn: () => {
        if (editorView) editorView.focus();
      },
    },
    {
      label: "Go Back",
      fn: () => {
        const keys = [...openFiles.keys()];
        if (!activePath || keys.length < 2) return;
        const i = keys.indexOf(activePath);
        const prev = keys[(i - 1 + keys.length) % keys.length];
        activateTab(prev);
        renderEditor();
      },
    },
    {
      label: "Go Forward",
      fn: () => {
        const keys = [...openFiles.keys()];
        if (!activePath || keys.length < 2) return;
        const i = keys.indexOf(activePath);
        const next = keys[(i + 1) % keys.length];
        activateTab(next);
        renderEditor();
      },
    },
  ];
  showMenu(ev, items);
}

function showHelpMenu(ev: MouseEvent) {
  const items: { label: string; fn: () => void }[] = [
    {
      label: "Welcome",
      fn: () => {
        appAlert("Welcome to Akkhara Editor");
      },
    },
    {
      label: "Documentation",
      fn: async () => {
        try {
          await openPath("https://xhastudio.github.io/Akkhara_Web/");
        } catch {}
      },
    },
    {
      label: "Keyboard Shortcuts",
      fn: () => {
        appAlert("Ctrl+S Save, Ctrl+B Build, F5 Run, Delete Delete files");
      },
    },
    {
      label: "Report Issue",
      fn: async () => {
        try {
          await openPath("https://github.com/akkhara/editor/issues");
        } catch {}
      },
    },
    {
      label: "Toggle Developer Tools",
      fn: () => {
        /* no-op in web view */ appAlert("Developer tools not available");
      },
    },
    {
      label: "Check for Updates",
      fn: () => {
        void checkForUpdates(true);
      },
    },
    {
      label: "Open Log",
      fn: () => {
        appAlert("No log file");
      },
    },
    {
      label: "About",
      fn: () => {
        appAlert("Akkhara Editor");
      },
    },
  ];
  showMenu(ev, items);
}

function closeTerminalSession(sess: TermSession) {
  // Keep the last terminal open; it closes the panel via its hide button.
  if (terminals.length <= 1) return;
  void invoke("pty_kill", { id: sess.id }).catch(() => {});
  sess.running = false;
  sess.container.remove();
  sess.tab.remove();
  const idx = terminals.indexOf(sess);
  terminals = terminals.filter((t) => t !== sess);
  if (activeTerminal === sess) {
    const next = terminals[Math.min(Math.max(idx, 0), terminals.length - 1)];
    if (next) switchTerminal(next);
  }
  for (const t of terminals) {
    t.tab.classList.toggle("running", t.running);
    if (t.id.startsWith("Terminal ")) {
      const label = t.tab.querySelector(".term-tab-label");
      if (label) label.textContent = t.id;
    }
  }
}

function showTerminalMenu(ev: MouseEvent) {
  const items: { label: string; fn: () => void }[] = [
    {
      label: "New Terminal (Ctrl+Shift+`)",
      fn: async () => {
        const sess = createTerminalSession();
        if (!sess) return;
        switchTerminal(sess);
        await setTerminalVisible(true);
        await restartTerminalSession(
          sess,
          rootPath || undefined,
          selectedShell || undefined,
        );
        sess.input.focus();
      },
    },
    {
      label: "Split Terminal",
      fn: async () => {
        const sess = createTerminalSession();
        if (!sess) return;
        switchTerminal(sess);
        await setTerminalVisible(true);
        await restartTerminalSession(
          sess,
          rootPath || undefined,
          selectedShell || undefined,
        );
        sess.input.focus();
      },
    },
    {
      label: "Clear Terminal (Ctrl+L)",
      fn: async () => {
        if (!activeTerminal) return;
        activeTerminal.state.lines = [[]];
        activeTerminal.state.cursor = { row: 0, col: 0 };
        termState = activeTerminal.state;
        renderTerminal();
        if (termOutput) {
          fitTerminalCanvas();
          termOutput.scrollTop = 0;
        }
      },
    },
    {
      label: "Restart Terminal",
      fn: async () => {
        if (!activeTerminal) return;
        await restartTerminalSession(
          activeTerminal,
          rootPath || undefined,
          selectedShell || undefined,
        );
        activeTerminal.input.focus();
      },
    },
    {
      label: "Toggle Terminal (Ctrl+`)",
      fn: async () => {
        await setTerminalVisible(!terminalVisible);
      },
    },
    {
      label: "Next Terminal (Ctrl+PageDown)",
      fn: () => {
        if (terminals.length < 2 || !activeTerminal) return;
        const i = terminals.indexOf(activeTerminal);
        const next = terminals[(i + 1) % terminals.length];
        switchTerminal(next);
      },
    },
    {
      label: "Previous Terminal (Ctrl+PageUp)",
      fn: () => {
        if (terminals.length < 2 || !activeTerminal) return;
        const i = terminals.indexOf(activeTerminal);
        const prev = terminals[(i - 1 + terminals.length) % terminals.length];
        switchTerminal(prev);
      },
    },
    {
      label: "Close Terminal (Ctrl+Shift+W)",
      fn: () => {
        if (!activeTerminal) return;
        closeTerminalSession(activeTerminal);
      },
    },
  ];
  showMenu(ev, items);
}

function removeOpenFilesUnder(path: string) {
  const sep = pathSep(path);
  const prefix = path.replace(/[\\/]+$/, "") + sep;
  for (const p of [...openFiles.keys()]) {
    if (p === path || p.startsWith(prefix)) openFiles.delete(p);
  }
}

async function deleteSelected() {
  if (selectedPaths.size === 0) return;
  if (
    !(await confirmDialog(
      "Delete " + selectedPaths.size + " selected item(s)?",
    ))
  )
    return;
  const deleted = [...selectedPaths];
  for (const p of deleted) {
    try {
      await remove(p, { recursive: true });
    } catch (e) {
      console.error("Delete failed:", p, e);
      continue;
    }
    removeOpenFilesUnder(p);
  }
  if (
    activePath &&
    deleted.some(
      (p) =>
        activePath === p ||
        activePath!.startsWith(p.replace(/[\\/]+$/, "") + pathSep(p)),
    )
  ) {
    activePath = openFiles.size ? [...openFiles.keys()][0] : null;
    renderEditor();
  }
  selectedPaths.clear();
  if (rootPath) {
    const t = document.getElementById("file-tree");
    if (t) await renderTree(t, rootPath);
  }
  renderTabs();
}

function normalizeExplorerPath(p: string): string {
  return p.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}

function topLevelPaths(paths: string[]): string[] {
  const unique: string[] = [];
  for (const p of paths) {
    const clean = p.replace(/[\\/]+$/, "");
    if (!clean) continue;
    if (!unique.some((u) => sameFile(u, clean))) unique.push(clean);
  }
  return unique.filter((p) => {
    const pn = normalizeExplorerPath(p);
    return !unique.some((q) => {
      const qn = normalizeExplorerPath(q);
      return pn !== qn && pn.startsWith(qn + "/");
    });
  });
}

function isCutExplorerPath(path: string): boolean {
  return (
    explorerClipboard?.mode === "cut" &&
    explorerClipboard.paths.some((p) => sameFile(p, path))
  );
}

function cleanupInlineRename(state: InlineRenameState) {
  state.input.remove();
  state.nameEl.style.display = "";
  state.item.draggable = true;
}

function cancelInlineRename() {
  const state = activeRename;
  if (!state || state.done) return;
  state.done = true;
  activeRename = null;
  cleanupInlineRename(state);
}

async function commitInlineRename() {
  const state = activeRename;
  if (!state || state.done) return;
  state.done = true;
  activeRename = null;
  const newName = state.input.value.trim();
  cleanupInlineRename(state);
  if (!newName || newName === state.oldName) return;
  if (/[\\/]/.test(newName)) {
    appAlert("Name cannot contain / or \\\.");
    return;
  }
  await renameExplorerPath(state.path, state.isDir, newName);
}

function startInlineRename(path: string, isDir: boolean) {
  if (activeRename) cancelInlineRename();
  const tree = document.getElementById("file-tree");
  if (!tree) return;
  const item = (
    Array.from(tree.querySelectorAll(".tree-item")) as HTMLElement[]
  ).find((el) => el.dataset.path === path);
  if (!item) return;
  const nameEl = item.querySelector(".tree-name") as HTMLElement | null;
  if (!nameEl) return;
  const oldName = item.dataset.name || nameEl.textContent || "";
  const input = document.createElement("input");
  input.type = "text";
  input.className = "tree-rename-input";
  input.value = oldName;
  input.spellcheck = false;
  input.autocomplete = "off";
  input.setAttribute("aria-label", tr("New name"));
  const stop = (e: Event) => e.stopPropagation();
  input.addEventListener("click", stop);
  input.addEventListener("mousedown", stop);
  input.addEventListener("dblclick", stop);
  input.addEventListener("contextmenu", stop);
  nameEl.style.display = "none";
  nameEl.after(input);
  item.draggable = false;
  const state: InlineRenameState = {
    path,
    isDir,
    oldName,
    item,
    input,
    nameEl,
    done: false,
  };
  activeRename = state;
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      void commitInlineRename();
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelInlineRename();
    }
  });
  input.addEventListener("blur", () => {
    if (activeRename === state && !state.done) void commitInlineRename();
  });
  input.focus();
  const dot = oldName.lastIndexOf(".");
  if (!isDir && dot > 0) input.setSelectionRange(0, dot);
  else input.select();
}

async function renameExplorerPath(
  path: string,
  isDir: boolean,
  name: string,
) {
  const cleanP = path.replace(/[\\/]+$/, "");
  const cleanName = name.trim();
  if (!cleanName) return;
  if (/[\\/]/.test(cleanName)) {
    appAlert("Name cannot contain / or \\\.");
    return;
  }
  const idx = Math.max(cleanP.lastIndexOf("/"), cleanP.lastIndexOf("\\"));
  const parent = cleanP.substring(0, idx);
  const newPath = joinPath(parent, cleanName);
  if (sameFile(newPath, cleanP)) return;
  try {
    await rename(cleanP, newPath);
  } catch (e) {
    appAlert("Rename failed: " + e);
    return;
  }
  // remap open files
  const sep = pathSep(cleanP);
  const oldPrefix = cleanP + sep;
  const affected = [...openFiles.keys()].filter(
    (k) => k === cleanP || (isDir && k.startsWith(oldPrefix)),
  );
  for (const k of affected) {
    const f = openFiles.get(k)!;
    const rel = k === cleanP ? "" : k.slice(oldPrefix.length);
    const nk = rel ? newPath + sep + rel : newPath;
    openFiles.delete(k);
    f.path = nk;
    f.name = nk.split(/[\\/]/).pop()!;
    openFiles.set(nk, f);
    if (activePath === k) activePath = nk;
    if (splitPath === k) splitPath = nk;
  }
  // remap expanded folders
  const oldKey = normalizeExplorerPath(cleanP);
  for (const d of [...expandedDirs]) {
    const dn = normalizeExplorerPath(d);
    if (dn === oldKey || dn.startsWith(oldKey + "/")) {
      expandedDirs.delete(d);
      expandedDirs.add(newPath + d.slice(cleanP.length));
    }
  }
  saveExpandedDirs();
  // remap selected paths and the selection anchor
  for (const s of [...selectedPaths]) {
    const sn = normalizeExplorerPath(s);
    if (sn === oldKey) {
      selectedPaths.delete(s);
      selectedPaths.add(newPath);
    } else if (sn.startsWith(oldKey + "/")) {
      selectedPaths.delete(s);
      selectedPaths.add(newPath + s.slice(cleanP.length));
    }
  }
  if (selectionAnchorPath) {
    const an = normalizeExplorerPath(selectionAnchorPath);
    if (an === oldKey) selectionAnchorPath = newPath;
    else if (an.startsWith(oldKey + "/"))
      selectionAnchorPath = newPath + selectionAnchorPath.slice(cleanP.length);
  }
  if (rootPath) {
    const t = document.getElementById("file-tree");
    if (t) await renderTree(t, rootPath);
  }
  renderTabs();
  renderEditor();
}

function explorerParentFolder(path: string): string {
  const clean = path.replace(/[\\/]+$/, "");
  const root = rootPath ? rootPath.replace(/[\\/]+$/, "") : "";
  const parent = clean.replace(/[\\/][^\\/]*$/, "");
  return parent && !sameFile(parent, root) ? parent : root;
}

function explorerPasteFolder(): string | null {
  if (!rootPath) return null;
  const root = rootPath.replace(/[\\/]+$/, "");
  const anchor =
    selectionAnchorPath && selectedPaths.has(selectionAnchorPath)
      ? selectionAnchorPath
      : selectedPaths.size
        ? [...selectedPaths][selectedPaths.size - 1]
        : null;
  if (!anchor) return root;
  const tree = document.getElementById("file-tree");
  const items = tree
    ? (Array.from(tree.querySelectorAll(".tree-item")) as HTMLElement[])
    : [];
  const el = items.find((it) => it.dataset.path === anchor);
  if (el?.classList.contains("tree-folder"))
    return anchor.replace(/[\\/]+$/, "");
  return explorerParentFolder(anchor);
}

async function copyPathRecursive(
  source: string,
  destFolder: string,
): Promise<string> {
  const clean = source.replace(/[\\/]+$/, "");
  const name = clean.split(/[\\/]/).pop() || clean;
  const target = await freePath(destFolder, name);
  let entries: any[] | null = null;
  try {
    entries = await readDir(clean);
  } catch {
    entries = null;
  }
  if (entries) {
    await mkdir(target);
    for (const e of entries)
      await copyPathRecursive(joinPath(clean, e.name), target);
  } else {
    const data = await readFile(clean);
    await writeFile(target, data);
  }
  return target;
}

async function copyPaths(paths: string[], destFolder: string) {
  const dest = destFolder.replace(/[\\/]+$/, "") || destFolder;
  const destN = normalizeExplorerPath(dest);
  const failed: string[] = [];
  let copied = 0;
  for (const p of topLevelPaths(paths)) {
    const clean = p.replace(/[\\/]+$/, "");
    const name = clean.split(/[\\/]/).pop() || clean;
    const pN = normalizeExplorerPath(clean);
    if (destN === pN || destN.startsWith(pN + "/")) continue;
    try {
      await copyPathRecursive(clean, dest);
      copied++;
    } catch (e) {
      console.error("Copy failed:", e);
      failed.push(name);
    }
  }
  if (copied) expandedDirs.add(dest);
  if (failed.length) {
    appAlert("Could not copy: " + failed.join(", "), "Copy failed");
  }
  return copied;
}

async function copySelectedPaths() {
  if (selectedPaths.size === 0) return;
  explorerClipboard = {
    mode: "copy",
    paths: topLevelPaths([...selectedPaths]),
  };
  const count = explorerClipboard.paths.length;
  await refreshExplorer();
  showToast(tr("Copied") + " " + itemCountLabel(count));
}

async function cutSelectedPaths() {
  if (selectedPaths.size === 0) return;
  explorerClipboard = {
    mode: "cut",
    paths: topLevelPaths([...selectedPaths]),
  };
  const count = explorerClipboard.paths.length;
  await refreshExplorer();
  showToast(tr("Cut") + " " + itemCountLabel(count));
}

async function pasteExplorerClipboard(destFolder?: string) {
  if (!explorerClipboard || explorerClipboard.paths.length === 0) return;
  const dest = destFolder || explorerPasteFolder();
  if (!dest) return;
  const clip = explorerClipboard;
  if (clip.mode === "cut") {
    const moved = await movePaths(clip.paths, dest);
    if (moved > 0) {
      explorerClipboard = null;
      selectedPaths.clear();
      selectionAnchorPath = null;
      showToast(tr("Moved") + " " + itemCountLabel(moved));
    }
  } else {
    const copied = await copyPaths(clip.paths, dest);
    if (copied > 0) showToast(tr("Copied") + " " + itemCountLabel(copied));
  }
  await refreshExplorer();
  renderTabs();
  document.getElementById("file-tree")?.focus({ preventScroll: true });
}

async function movePaths(paths: string[], destFolder: string) {
  const sep = pathSep(destFolder);
  const dest = destFolder.replace(/[\\/]+$/, "");
  const moved: { from: string; to: string }[] = [];
  const failed: string[] = [];
  const norm = (p: string) =>
    p.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  const destN = norm(dest);
  for (const p of topLevelPaths(paths)) {
    const cleanP = p.replace(/[\\/]+$/, "");
    const pN = norm(cleanP);
    if (!pN) continue;
    if (pN === destN || destN.startsWith(pN + "/")) continue; // avoid moving into itself/descendant
    const name = cleanP.split(/[\\/]/).pop()!;
    const newPath = dest + sep + name;
    if (norm(newPath) === pN) continue; // already in this folder
    if (moved.some((m) => norm(m.to) === norm(newPath))) continue; // duplicate name
    try {
      await rename(cleanP, newPath);
    } catch (e) {
      console.error("Move failed:", e);
      failed.push(name);
      continue;
    }
    moved.push({ from: cleanP, to: newPath });
    // remap open files and expanded folders
    const oldPrefix = cleanP + sep;
    const affected = [...openFiles.keys()].filter(
      (k) => k === cleanP || k.startsWith(oldPrefix),
    );
    for (const k of affected) {
      const f = openFiles.get(k)!;
      const rel = k === cleanP ? "" : k.slice(oldPrefix.length);
      const nk = rel ? newPath + sep + rel : newPath;
      openFiles.delete(k);
      f.path = nk;
      f.name = nk.split(/[\\/]/).pop()!;
      openFiles.set(nk, f);
      if (activePath === k) activePath = nk;
      if (splitPath === k) splitPath = nk;
    }
    const oldKey = norm(cleanP);
    for (const d of [...expandedDirs]) {
      const dn = norm(d);
      if (dn === oldKey || dn.startsWith(oldKey + "/")) {
        expandedDirs.delete(d);
        expandedDirs.add(newPath + d.slice(cleanP.length));
      }
    }
  }
  if (moved.length) {
    saveExpandedDirs();
    expandedDirs.add(dest);
    for (const m of moved) expandAncestors(m.to);
  }
  if (failed.length) {
    appAlert("Could not move: " + failed.join(", "), "Move failed");
  }
  return moved.length;
}

// Handle a drop of selected tree items (or a dragged path) into a folder.
async function dropPathsIntoFolder(dest: string, plainText?: string | null) {
  let paths = draggedPaths.length ? [...draggedPaths] : [];
  clearExplorerDragState();
  if (paths.length === 0 && plainText && rootPath) {
    const rootN = rootPath
      .replace(/\\/g, "/")
      .replace(/\/+$/, "")
      .toLowerCase();
    const t = plainText.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
    if (t.startsWith(rootN + "/") && t !== rootN) paths = [plainText];
  }
  document
    .querySelectorAll(".tree-item.drag-over")
    .forEach((el) => el.classList.remove("drag-over"));
  document.getElementById("file-tree")?.classList.remove("drop-root");
  if (paths.length) {
    const moved = await movePaths(paths, dest);
    if (moved > 0) showToast(tr("Moved") + " " + itemCountLabel(moved));
  }
  selectedPaths.clear();
  await refreshExplorer();
  renderTabs();
}

// ---- Drops on the Explorer ----
// Items from inside the tree are moved. Files from the computer are copied in.
async function freePath(folder: string, name: string): Promise<string> {
  const sep = pathSep(folder);
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let path = folder + sep + name;
  for (let n = 2; await exists(path); n++)
    path = folder + sep + stem + " (" + n + ")" + ext;
  return path;
}

async function copyEntry(entry: any, folder: string): Promise<void> {
  const target = await freePath(folder, entry.name);
  if (entry.isDirectory) {
    await mkdir(target);
    const reader = entry.createReader();
    // readEntries returns one batch at a time until it returns an empty one.
    for (;;) {
      const batch: any[] = await new Promise((ok, fail) =>
        reader.readEntries(ok, fail),
      );
      if (!batch.length) break;
      for (const child of batch) await copyEntry(child, target);
    }
  } else {
    const file: File = await new Promise((ok, fail) => entry.file(ok, fail));
    await writeFile(target, new Uint8Array(await file.arrayBuffer()));
  }
}

function explorerDropFolder(el: HTMLElement): string | null {
  const item = el.closest?.(".tree-item") as HTMLElement | null;
  const path = item?.dataset.path;
  if (item && path)
    return item.classList.contains("tree-folder")
      ? path
      : path.replace(/[\\/][^\\/]*$/, "");
  return rootPath ? rootPath.replace(/[\\/]+$/, "") : null;
}

const isFileDrag = (ev: DragEvent) =>
  !!ev.dataTransfer?.types.includes("Files");

// Stop the webview from opening a file that is dropped outside the Explorer.
for (const type of ["dragover", "drop"] as const)
  window.addEventListener(type, (ev) => {
    if (isFileDrag(ev)) ev.preventDefault();
  });

sidebar?.addEventListener(
  "dragover",
  (ev: DragEvent) => {
    if (!document.getElementById("file-tree")) return;
    if (!isFileDrag(ev) && !draggedPaths.length) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (ev.dataTransfer)
      ev.dataTransfer.dropEffect = isFileDrag(ev) ? "copy" : "move";
    document
      .querySelectorAll(".tree-item.drag-over")
      .forEach((el) => el.classList.remove("drag-over"));
    const targetEl = ev.target as HTMLElement;
    const targetItem = targetEl.closest?.(".tree-item");
    const targetFolder = targetEl.closest?.(".tree-folder");
    targetFolder?.classList.add("drag-over");
    document
      .getElementById("file-tree")
      ?.classList.toggle("drop-root", !targetItem);
  },
  true,
);

sidebar?.addEventListener("dragleave", (ev: DragEvent) => {
  if (sidebar?.contains(ev.relatedTarget as Node | null)) return;
  document
    .getElementById("file-tree")
    ?.classList.remove("drop-root");
  document
    .querySelectorAll(".tree-item.drag-over")
    .forEach((el) => el.classList.remove("drag-over"));
});

sidebar?.addEventListener(
  "drop",
  async (ev: DragEvent) => {
    if (!document.getElementById("file-tree")) return;
    const external = isFileDrag(ev);
    if (!external && !draggedPaths.length) return;
    ev.preventDefault();
    ev.stopPropagation();
    document
      .getElementById("file-tree")
      ?.classList.remove("drop-root");
    const dest = explorerDropFolder(ev.target as HTMLElement);
    if (!dest) return;
    if (!external) {
      await dropPathsIntoFolder(dest);
      return;
    }
    // Entries must be read before the first await, or the browser drops them.
    const entries = Array.from(ev.dataTransfer?.items || [])
      .map((i: any) => i.webkitGetAsEntry?.())
      .filter(Boolean);
    try {
      for (const entry of entries) await copyEntry(entry, dest);
    } catch (e) {
      appAlert("Could not copy: " + e, "Copy failed");
    }
    expandedDirs.add(dest);
    await refreshExplorer();
  },
  true,
);

// Styled alert box for the app. It uses a themed modal, not window.alert.
function itemCountLabel(count: number): string {
  return count === 1 ? tr("1 item") : count + " " + tr("items");
}

function showToast(message: string, durationMs = 2200) {
  let host = document.getElementById("toast-container");
  if (!host) {
    host = document.createElement("div");
    host.id = "toast-container";
    document.body.appendChild(host);
  }
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = tr(message);
  host.appendChild(toast);
  window.setTimeout(() => {
    toast.classList.add("toast-leave");
    window.setTimeout(() => toast.remove(), 220);
  }, durationMs);
}

function appAlert(message: string, title = "Alert"): void {
  showAppAlert(message, title);
}

function showAppAlert(message: string, title = "Alert") {
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop alert-backdrop";
  const box = document.createElement("div");
  box.className = "modal-box alert-box";
  box.setAttribute("role", "alertdialog");
  box.setAttribute("aria-label", title);
  const head = document.createElement("div");
  head.className = "alert-head";
  const icon = document.createElement("div");
  icon.className = "alert-icon";
  icon.textContent = "!";
  const titleEl = document.createElement("div");
  titleEl.className = "alert-title";
  titleEl.textContent = tr(title);
  head.append(icon, titleEl);
  const body = document.createElement("div");
  body.className = "alert-body";
  body.textContent = tr(message);
  const actions = document.createElement("div");
  actions.className = "modal-actions alert-actions";
  const ok = document.createElement("button");
  ok.className = "alert-ok";
  ok.textContent = "OK";
  actions.appendChild(ok);
  box.append(head, body, actions);
  backdrop.appendChild(box);
  document.body.appendChild(backdrop);
  ok.focus();
  const cleanup = () => {
    document.removeEventListener("keydown", onKey, true);
    backdrop.remove();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" || e.key === "Enter") {
      e.preventDefault();
      cleanup();
    }
  };
  ok.addEventListener("click", cleanup);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) cleanup();
  });
  document.addEventListener("keydown", onKey, true);
}

function askInput(message: string, defaultValue = ""): Promise<string | null> {
  return new Promise((resolve) => {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    const box = document.createElement("div");
    box.className = "modal-box";
    const label = document.createElement("div");
    label.textContent = message;
    const input = document.createElement("input");
    input.type = "text";
    input.value = defaultValue;
    const actions = document.createElement("div");
    actions.className = "modal-actions";
    const ok = document.createElement("button");
    ok.textContent = "OK";
    const cancel = document.createElement("button");
    cancel.textContent = "Cancel";
    actions.append(cancel, ok);
    box.append(label, input, actions);
    backdrop.appendChild(box);
    document.body.appendChild(backdrop);
    input.focus();
    input.select();
    const cleanup = () => backdrop.remove();
    ok.addEventListener("click", () => {
      cleanup();
      resolve(input.value);
    });
    cancel.addEventListener("click", () => {
      cleanup();
      resolve(null);
    });
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) {
        cleanup();
        resolve(null);
      }
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        cleanup();
        resolve(input.value);
      } else if (e.key === "Escape") {
        cleanup();
        resolve(null);
      }
    });
  });
}

async function newFile() {
  if (!rootPath) {
    appAlert("Open a folder first.");
    return;
  }
  const name = await askInput("File name:");
  if (!name) return;
  const full = joinPath(rootPath!, name);
  try {
    await writeTextFile(full, "");
  } catch (e) {
    appAlert("New file failed: " + e);
    return;
  }
  scheduleGitRefresh();
  await refreshExplorer();
  await openFile(full, name);
}

async function newFolder() {
  if (!rootPath) {
    appAlert("Open a folder first.");
    return;
  }
  const name = await askInput("Folder name:");
  if (!name) return;
  try {
    await mkdir(joinPath(rootPath!, name));
  } catch (e) {
    appAlert("New folder failed: " + e);
    return;
  }
  scheduleGitRefresh();
  await refreshExplorer();
}

// ---- Run ----
function quotePath(p: string) {
  return '"' + p.replace(/"/g, '\\"') + '"';
}
function quoteExe(p: string) {
  return p.includes(" ") ? '"' + p.replace(/"/g, '\\"') + '"' : p;
}

async function runFile() {
  await saveActive();
  clearProblems();
  if (!activePath) return;
  const cmd = quoteExe(akkPath) + " run " + quotePath(activePath);
  try {
    await invoke("pty_write", {
      id: activeTerminal?.id || "main",
      data: cmd + "\r",
    });
  } catch (e) {
    appAlert("Run failed: " + e);
  }
}

async function buildFile() {
  await saveActive();
  clearProblems();
  if (!activePath) return;
  const cmd = quoteExe(akkPath) + " build " + quotePath(activePath);
  try {
    await invoke("pty_write", {
      id: activeTerminal?.id || "main",
      data: cmd + "\r",
    });
  } catch (e) {
    appAlert("Build failed: " + e);
  }
}

// ---- Search/Git/Debug/Settings stubs ----
function renderSearch(c: HTMLElement) {
  c.className = "search-panel";
  const box = document.createElement("div");
  box.className = "search-box";
  const icon = document.createElement("span");
  icon.className = "search-box-icon";
  icon.textContent = "🔍";
  const input = document.createElement("input");
  input.type = "text";
  input.className = "search-input";
  input.placeholder = tr("Search file names and content...");
  box.append(icon, input);
  const meta = document.createElement("div");
  meta.className = "search-meta";
  meta.textContent = rootPath ? tr("Type to search.") : tr("Open a folder first.");
  const results = document.createElement("div");
  results.className = "search-results";
  c.append(box, meta, results);
  let timer: any = null;
  let searchSeq = 0;
  input.addEventListener("input", () => {
    if (timer) clearTimeout(timer);
    const seq = ++searchSeq;
    timer = setTimeout(async () => {
      const q = input.value.trim();
      if (!q) {
        if (seq !== searchSeq) return;
        meta.textContent = rootPath
          ? tr("Type to search.")
          : tr("Open a folder first.");
        results.innerHTML = "";
        return;
      }
      meta.textContent = tr("Searching...");
      const data = await searchWorkspace(q);
      if (seq !== searchSeq) return;
      const total = data.names.length + data.contents.length;
      meta.textContent = total
        ? total + " " + tr(total === 1 ? "result" : "results")
        : tr("No results.");
      renderSearchResults(results, data);
    }, 300);
  });
  results.textContent = "";
  if (!rootPath) meta.textContent = tr("Open a folder first.");
  input.focus();
}

async function walkFiles(dir: string, out: string[]) {
  try {
    const entries = await readDir(dir);
    for (const e of entries) {
      const full = joinPath(dir, e.name);
      if (e.isDirectory) {
        if (
          e.name === "node_modules" ||
          e.name === ".git" ||
          e.name === "dist" ||
          e.name === "build"
        )
          continue;
        await walkFiles(full, out);
      } else {
        out.push(full);
      }
    }
  } catch {}
}

interface SearchNameMatch {
  path: string;
  rel: string;
}

interface SearchContentMatch {
  path: string;
  rel: string;
  line: number;
  text: string;
}

interface SearchData {
  names: SearchNameMatch[];
  contents: SearchContentMatch[];
}

function searchRelativePath(path: string): string {
  if (!rootPath) return path;
  const root = rootPath.replace(/[\\/]+$/, "");
  const rf = root.replace(/\\/g, "/").toLowerCase();
  const pf = path.replace(/\\/g, "/");
  if (pf.toLowerCase().startsWith(rf + "/")) return pf.slice(rf.length + 1);
  return path;
}

async function searchWorkspace(q: string): Promise<SearchData> {
  const names: SearchNameMatch[] = [];
  const contents: SearchContentMatch[] = [];
  if (!rootPath) return { names, contents };
  const files: string[] = [];
  await walkFiles(rootPath, files);
  const lower = q.toLowerCase();
  for (const f of files) {
    if (names.length >= 100 && contents.length >= 200) break;
    const rel = searchRelativePath(f);
    if (names.length < 100 && rel.toLowerCase().includes(lower)) {
      names.push({ path: f, rel });
    }
    if (contents.length >= 200) continue;
    let content = "";
    try {
      content = await readTextFile(f);
    } catch {
      continue;
    }
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].toLowerCase().includes(lower)) {
        contents.push({
          path: f,
          rel,
          line: i + 1,
          text: lines[i].trim().slice(0, 200),
        });
        if (contents.length >= 200) break;
      }
    }
  }
  return { names, contents };
}

function renderSearchResults(results: HTMLElement, data: SearchData) {
  results.innerHTML = "";
  if (data.names.length === 0 && data.contents.length === 0) {
    const empty = document.createElement("div");
    empty.className = "search-empty";
    empty.textContent = tr("No results.");
    results.appendChild(empty);
    return;
  }
  for (const m of data.names) {
    const item = document.createElement("div");
    item.className = "search-result search-result-name";
    const head = document.createElement("div");
    head.className = "search-result-head";
    const file = document.createElement("span");
    file.className = "search-result-file";
    file.textContent = m.rel;
    const kind = document.createElement("span");
    kind.className = "search-result-kind";
    kind.textContent = tr("File");
    head.append(file, kind);
    item.append(head);
    item.onclick = async () => {
      const name = m.path.split(/[\\/]/).pop() || "";
      await openFile(m.path, name);
    };
    results.appendChild(item);
  }
  for (const m of data.contents) {
    const item = document.createElement("div");
    item.className = "search-result";
    const head = document.createElement("div");
    head.className = "search-result-head";
    const file = document.createElement("span");
    file.className = "search-result-file";
    file.textContent = m.rel;
    const line = document.createElement("span");
    line.className = "search-result-line";
    line.textContent = ":" + m.line;
    head.append(file, line);
    const snippet = document.createElement("div");
    snippet.className = "search-result-snippet";
    snippet.textContent = m.text;
    item.append(head, snippet);
    item.onclick = async () => {
      const name = m.path.split(/[\\/]/).pop() || "";
      await openFile(m.path, name);
      jumpToLine(m.line);
    };
    results.appendChild(item);
  }
}
// ---- Source Control (Git) ----
interface GitFile {
  path: string;
  code: string;
  staged: boolean;
  label: string;
}
let gitFiles: GitFile[] = [];
let gitBranch = "";
let gitRemote = "";
let gitCommitMsg = "";
let gitBusy = false;
function scheduleGitRefresh() {
  if (gitRefreshTimer !== null) clearTimeout(gitRefreshTimer);
  gitRefreshTimer = window.setTimeout(() => {
    gitRefreshTimer = null;
    void refreshGitPanel();
  }, 400);
}
let gitRefreshTimer: number | null = null;

const GIT_CODES: Record<string, string> = {
  M: "Modified",
  A: "Added",
  D: "Deleted",
  R: "Renamed",
  C: "Copied",
  U: "Conflict",
  "?": "Untracked",
  "!": "Ignored",
  T: "Type changed",
};
const GIT_LETTER: Record<string, string> = {
  M: "M",
  A: "U",
  D: "D",
  R: "R",
  C: "A",
  U: "U",
  "?": "U",
  T: "M",
};

async function runGit(
  args: string[],
  secret = false,
): Promise<{ ok: boolean; out: string; err: string }> {
  try {
    const cmd = Command.create("git", args);
    const result = await cmd.execute();
    const out = (result.stdout || "").replace(/\r/g, "");
    const err = (result.stderr || "").replace(/\r/g, "");
    if (result.code !== 0 && result.code !== undefined) {
      return { ok: false, out, err: err || out };
    }
    return { ok: true, out, err };
  } catch (e) {
    // Use console for secret commands (auth) so tokens stay out of the UI.
    if (secret) {
      console.warn("git failed", args[0]);
      return { ok: false, out: "", err: "" + e };
    }
    return { ok: false, out: "", err: "" + e };
  }
}

function parseGitStatus(out: string): GitFile[] {
  const files: GitFile[] = [];
  for (const line of out.split("\n")) {
    if (line.length < 4) continue;
    const x = line[0];
    const y = line[1];
    let path = line.slice(3);
    // Renamed or copied: "old -> new" — show the new path.
    const arrow = path.indexOf(" -> ");
    if (arrow >= 0) path = path.slice(arrow + 4);
    path = path.replace(/^"(.*)"$/, "$1");
    if (x === " ") {
      files.push({
        path,
        code: y,
        staged: false,
        label: GIT_CODES[y] || "Changed",
      });
    } else {
      files.push({
        path,
        code: y === " " ? x : y,
        staged: true,
        label: GIT_CODES[x] || "Changed",
      });
    }
  }
  return files;
}

async function refreshGitPanel() {
  const c = document.getElementById("sidebar-content");
  if (!c || !rootPath) return;
  if (!c.classList.contains("git-panel")) return;
  await loadGitState();
  renderGit(c);
}

async function loadGitState() {
  const ws = rootPath || ".";
  const st = await runGit(["-C", ws, "status", "--porcelain=v1", "-b"]);
  const lines = st.out.split("\n");
  gitFiles = [];
  gitBranch = "";
  if (st.ok && lines.length) {
    const head = lines[0];
    const m = head.match(/^##\s+(?:No commits yet on\s+)?([^.\s]+)/);
    if (m) gitBranch = m[1];
    gitFiles = parseGitStatus(lines.slice(1).join("\n"));
  }
  const br = await runGit(["-C", ws, "remote", "-v"]);
  const firstRemote = br.out
    .split("\n")
    .find((l) => l.includes("(fetch)") || l.includes("(push)"));
  gitRemote = firstRemote
    ? firstRemote.replace(/\s+\(\w+\)\s*$/, "").replace(/^\S+\s+/, "")
    : "";
  if (!gitRemote) {
    const r = await runGit(["-C", ws, "remote", "get-url", "origin"]);
    if (r.ok) gitRemote = r.out.trim();
  }
}

async function gitAction(args: string[], keepMsg = true) {
  if (gitBusy) return;
  gitBusy = true;
  const ws = rootPath || ".";
  const r = await runGit(["-C", ws, ...args]);
  gitBusy = false;
  if (!r.ok) {
    if (r.err) appAlert("Git error:\n" + r.err.slice(0, 800));
    return;
  }
  if (!keepMsg) gitCommitMsg = "";
  await refreshGitPanel();
}

async function gitCommit() {
  if (gitBusy || !rootPath) return;
  if (!gitFiles.some((f) => f.staged)) {
    appAlert("Stage a file first.");
    return;
  }
  const msg = gitCommitMsg.trim() || (await askInput("Commit message:")) || "";
  if (!msg.trim()) return;
  await gitAction(["commit", "-m", msg.trim()], false);
}

async function gitPush() {
  if (gitBusy || !rootPath) return;
  if (!gitRemote) {
    const url = await askInput(
      "Remote URL (for example https://github.com/user/repo.git):",
    );
    if (!url || !url.trim()) return;
    await gitAction(["remote", "add", "origin", url.trim()]);
    if (!rootPath) return;
  }
  const r = await runGit([
    "-C",
    rootPath,
    "push",
    "-u",
    "origin",
    gitBranch || "HEAD",
  ]);
  if (!r.ok) appAlert("Push failed:\n" + r.err.slice(0, 800));
  await refreshGitPanel();
}

async function gitPull() {
  if (gitBusy || !rootPath) return;
  await gitAction(["pull", "--ff-only"]);
}

function renderGit(c: HTMLElement) {
  c.className = "git-panel";
  c.innerHTML = "";
  if (!rootPath) {
    const empty = document.createElement("div");
    empty.className = "git-empty";
    empty.textContent = tr("Open a folder first.");
    c.appendChild(empty);
    return;
  }
  // Header: branch, remote, sync button
  const head = document.createElement("div");
  head.className = "git-head";
  const branch = document.createElement("div");
  branch.className = "git-branch";
  branch.textContent = gitBranch ? "⎇ " + gitBranch : "Git";
  const remote = document.createElement("div");
  remote.className = "git-remote";
  remote.textContent = gitRemote;
  remote.title = gitRemote;
  const sync = document.createElement("button");
  sync.className = "tool-btn git-sync";
  sync.title = tr("Refresh status");
  sync.textContent = "↻";
  sync.addEventListener("click", () => refreshGitPanel());
  head.append(branch, remote, sync);
  c.appendChild(head);

  const changes = gitFiles;
  const staged = changes.filter((f) => f.staged);
  const unstaged = changes.filter((f) => !f.staged);

  if (changes.length === 0) {
    const clean = document.createElement("div");
    clean.className = "git-clean";
    clean.textContent = tr("✓ No changes");
    c.appendChild(clean);
  }

  const section = (title: string, list: GitFile[], stagedList: boolean) => {
    if (!list.length) return;
    const sec = document.createElement("div");
    sec.className = "git-section";
    const h = document.createElement("div");
    h.className = "git-section-head";
    h.textContent = tr(title) + " (" + list.length + ")";
    sec.appendChild(h);
    for (const f of list) {
      const row = document.createElement("div");
      row.className = "git-file";
      const badge = document.createElement("span");
      badge.className = "git-badge git-" + (GIT_LETTER[f.code] || "M");
      badge.textContent = GIT_LETTER[f.code] || "M";
      badge.title = tr(f.label);
      const name = document.createElement("span");
      name.className = "git-file-name";
      name.textContent = f.path.split(/[\\/]/).pop() || f.path;
      const dir = document.createElement("span");
      dir.className = "git-file-dir";
      const parts = f.path.split(/[\\/]/);
      dir.textContent = parts.length > 1 ? parts.slice(0, -1).join("/") : "";
      row.append(badge, name, dir);
      row.title = f.path + " — " + tr(f.label);
      row.addEventListener("click", async () => {
        const full = joinPath(rootPath!, f.path);
        try {
          await openFile(full, name.textContent || f.path);
        } catch {}
      });
      row.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        const full = joinPath(rootPath!, f.path);
        const items = stagedList
          ? [
              {
                label: "Unstage",
                fn: () => gitAction(["reset", "HEAD", "--", f.path]),
              },
              {
                label: "Discard Changes",
                fn: () => gitAction(["checkout", "--", f.path]),
              },
              {
                label: "Copy Path",
                fn: () => navigator.clipboard.writeText(full).catch(() => {}),
              },
            ]
          : [
              { label: "Stage", fn: () => gitAction(["add", "--", f.path]) },
              {
                label: "Discard Changes",
                fn: () => gitAction(["checkout", "--", f.path]),
              },
              {
                label: "Copy Path",
                fn: () => navigator.clipboard.writeText(full).catch(() => {}),
              },
              {
                label: "Reveal in Explorer",
                fn: () =>
                  openPath(full.replace(/[\\/][^\\/]*$/, "") || full).catch(
                    () => {},
                  ),
              },
            ];
        showMenu(e as MouseEvent, items);
      });
      sec.appendChild(row);
    }
    c.appendChild(sec);
  };
  section("Staged Changes", staged, true);
  section("Changes", unstaged, false);

  // Commit box
  const box = document.createElement("div");
  box.className = "git-commit-box";
  const msg = document.createElement("textarea");
  msg.className = "git-msg";
  msg.placeholder = tr("Message (Ctrl+Enter to commit)");
  msg.value = gitCommitMsg;
  msg.rows = 2;
  msg.addEventListener("input", () => {
    gitCommitMsg = msg.value;
  });
  msg.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      gitCommit();
    }
  });
  const commitBtn = document.createElement("button");
  commitBtn.className = "git-btn git-commit";
  commitBtn.textContent = tr("✓ Commit");
  commitBtn.disabled = !staged.length;
  commitBtn.addEventListener("click", () => gitCommit());
  box.append(msg, commitBtn);
  c.appendChild(box);

  // Bottom actions
  const actions = document.createElement("div");
  actions.className = "git-actions";
  const mk = (label: string, title: string, fn: () => void, cls = "") => {
    const b = document.createElement("button");
    b.className = "tool-btn " + cls;
    b.textContent = label;
    b.title = title;
    b.addEventListener("click", fn);
    return b;
  };
  actions.append(
    mk(
      tr("Stage All"),
      tr("Stage every changed file"),
      () => gitAction(["add", "-A"]),
      "git-stage-all",
    ),
    mk(
      tr("Unstage All"),
      tr("Unstage every file"),
      () => gitAction(["reset", "HEAD", "--", "."]),
      "git-unstage-all",
    ),
    mk("↻", tr("Refresh"), async () => {
      await loadGitState();
      renderGit(c);
    }),
    mk(tr("⇣ Pull"), tr("Pull"), gitPull),
    mk(tr("⇡ Push"), tr("Push"), gitPush),
    mk(tr("Log"), tr("Show recent commits"), async () => {
      const r = await runGit([
        "-C",
        rootPath || ".",
        "log",
        "--oneline",
        "-20",
      ]);
      appAlert(
        r.ok
          ? r.out.trim() || "(no commits)"
          : r.err.slice(0, 600) || "No commit history yet.",
      );
    }),
  );
  c.appendChild(actions);

  // Recent commits
  void refreshGitLog(c);
}

async function refreshGitLog(c: HTMLElement) {
  if (!rootPath) return;
  const r = await runGit(["-C", rootPath, "log", "--oneline", "-8"]);
  const logs = r.out.split("\n").filter((l) => l.trim());
  const wrap = document.createElement("div");
  wrap.className = "git-log";
  if (!logs.length) return;
  const h = document.createElement("div");
  h.className = "git-section-head";
  h.textContent = tr("Commits");
  wrap.appendChild(h);
  for (const l of logs) {
    const row = document.createElement("div");
    row.className = "git-log-row";
    const m = l.match(/^([0-9a-f]+)\s+(.*)$/);
    const hash = document.createElement("span");
    hash.className = "git-log-hash";
    hash.textContent = m ? m[1].slice(0, 7) : "";
    const text = document.createElement("span");
    text.className = "git-log-msg";
    text.textContent = m ? m[2] : l;
    row.append(hash, text);
    wrap.appendChild(row);
  }
  if (c.isConnected) c.appendChild(wrap);
}
// ---- Debug panel ----
interface DebugWatch {
  expr: string;
  value: string;
  ok: boolean;
}
let debugWatches: DebugWatch[] = [];
let debugRunning = false;
let debugLastRun = "";
let debugPanelEl: HTMLElement | null = null;
let debugTimer: number | null = null;

try {
  const saved = localStorage.getItem("debugWatches");
  if (saved) {
    const list = JSON.parse(saved);
    if (Array.isArray(list))
      debugWatches = list.map((e: any) => ({
        expr: String(e),
        value: "",
        ok: true,
      }));
  }
} catch {}

function saveDebugWatches() {
  try {
    localStorage.setItem(
      "debugWatches",
      JSON.stringify(debugWatches.map((w) => w.expr)),
    );
  } catch {}
}

function problemEntries(): Problem[] {
  const entries: Problem[] = [];
  const liveKeys = new Set<string>();
  if (activePath && /\.akk$/i.test(activePath) && editorView) {
    for (const lp of checkAkkhara(editorView.state.doc.toString())) {
      liveKeys.add(lp.code + ":" + lp.line);
      entries.push({
        code: lp.code,
        line: lp.line,
        text: lp.message,
        file: activePath,
      });
    }
  }
  for (const p of problems) {
    if (
      (!p.file || sameFile(p.file, activePath || "")) &&
      liveKeys.has(p.code + ":" + p.line)
    ) {
      continue;
    }
    entries.push(p);
  }
  return entries;
}

// Simple expression evaluation against the active Akkhara document.
// Reads assignments (x = 1;) and Myanmar/English declarations (x :int = 1;).
function evalAkkharaExpr(
  expr: string,
  text: string,
): { ok: boolean; value: string } {
  const q = expr.trim();
  if (!q) return { ok: false, value: "" };
  const defs = new Map<string, string>();
  const lines = text.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.replace(/#.*$/, "").trim();
    let m = line.match(
      /^\s*(?:let|var|const|pin\s+)?([\p{L}_][\p{L}\p{N}_]*)\s*(?::\s*[\p{L}]+\s*)?=\s*(.+?)\s*[;။]?\s*$/u,
    );
    if (m) {
      defs.set(m[1], m[2].trim().replace(/[;။]+$/, ""));
    }
  }
  // Replace names with their values up to 20 rounds.
  let out = q;
  for (let round = 0; round < 20; round++) {
    let changed = false;
    out = out.replace(
      /(?<![\p{L}\p{N}_"'])[\p{L}_][\p{L}\p{N}_]*(?![\p{L}\p{N}_"'])/gu,
      (name) => {
        if (defs.has(name) && defs.get(name) !== name) {
          changed = true;
          return "(" + defs.get(name) + ")";
        }
        return name;
      },
    );
    if (!changed) break;
  }
  // MySQL-style literals are not JavaScript numbers; keep digits and operators.
  out = out.replace(/။/g, "");
  const safe = out.replace(/[^0-9a-zA-Z_+\-*/%().,<>!&|\s"':?[\]]/g, "");
  if (safe !== out) return { ok: false, value: "" };
  if (!/[0-9]/.test(safe) && !/["']/.test(safe))
    return { ok: false, value: "?" };
  try {
    // eslint-disable-next-line no-new-func
    const v = Function('"use strict"; return (' + safe + ");")();
    if (v === undefined) return { ok: false, value: "?" };
    return { ok: true, value: String(v) };
  } catch {
    return { ok: false, value: "?" };
  }
}

function evaluateWatches() {
  const text = editorView ? editorView.state.doc.toString() : "";
  for (const w of debugWatches) {
    const r = evalAkkharaExpr(w.expr, text);
    w.ok = r.ok;
    w.value = r.value;
  }
}

async function runDebug() {
  if (!activePath) {
    appAlert("Open a .akk file first.");
    return;
  }
  await saveActive();
  clearProblems();
  evaluateWatches();
  const cmd = quoteExe(akkPath) + " run " + quotePath(activePath);
  debugLastRun = cmd;
  try {
    await invoke("pty_write", {
      id: activeTerminal?.id || "main",
      data: cmd + "\r",
    });
  } catch (e) {
    appAlert("Debug run failed: " + e);
  }
  scheduleDebugRefresh();
}

function scheduleDebugRefresh() {
  if (debugTimer !== null) clearTimeout(debugTimer);
  debugTimer = window.setTimeout(() => {
    debugTimer = null;
    if (debugPanelEl && debugPanelEl.isConnected) {
      evaluateWatches();
      // The panel element is the shared sidebar, so only redraw it while
      // Debug is the view on screen.
      if (sidebarCurrentAct === "debug") renderDebug(debugPanelEl);
      renderProblemsPanel();
    }
  }, 500);
}

function renderDebug(c: HTMLElement) {
  c.className = "debug-panel";
  debugPanelEl = c;
  c.innerHTML = "";
  const file = activePath ? activePath.split(/[\\/]/).pop() || activePath : "";
  if (!activePath) {
    const empty = document.createElement("div");
    empty.className = "debug-empty";
    empty.textContent = tr("Open a .akk file to debug.");
    c.appendChild(empty);
    return;
  }
  evaluateWatches();
  const entries =
    activePath && /\.akk$/i.test(activePath) ? problemEntries() : [];
  const errCount = entries.filter((p) => p.code.startsWith("E")).length;
  const warnCount = entries.filter((p) => p.code.startsWith("W")).length;

  // Run row
  const head = document.createElement("div");
  head.className = "debug-head";
  const title = document.createElement("div");
  title.className = "debug-title";
  title.textContent = file || tr("Untitled");
  title.title = activePath;
  const runBtn = document.createElement("button");
  runBtn.className = "tool-btn debug-run";
  runBtn.textContent = tr("▶ Debug Run");
  runBtn.title = tr("Save and run the file in the terminal");
  runBtn.disabled = debugRunning;
  runBtn.addEventListener("click", async () => {
    debugRunning = true;
    await runDebug();
    debugRunning = false;
  });
  const stopBtn = document.createElement("button");
  stopBtn.className = "tool-btn debug-stop";
  stopBtn.textContent = tr("■ Stop");
  stopBtn.title = tr("Send Ctrl+C to the terminal");
  stopBtn.addEventListener("click", async () => {
    try {
      await invoke("pty_write", {
        id: activeTerminal?.id || "main",
        data: "\x03",
      });
    } catch {}
  });
  head.append(runBtn, stopBtn);
  c.appendChild(head);
  c.appendChild(title);

  const status = document.createElement("div");
  status.className = "debug-status";
  status.textContent =
    (errCount
      ? "✖ " + errCount + " " + tr(errCount === 1 ? "error" : "errors")
      : "") +
      (errCount && warnCount ? "  " : "") +
      (warnCount
        ? "⚠ " + warnCount + " " + tr(warnCount === 1 ? "warning" : "warnings")
        : "") || tr("✓ No problems in this file");
  status.classList.toggle("ok", !errCount && !warnCount);
  c.appendChild(status);

  // Problems section
  const sec = (name: string) => {
    const el = document.createElement("div");
    el.className = "debug-section-head";
    el.textContent = tr(name);
    c.appendChild(el);
  };
  if (entries.length) {
    sec("Problems (" + entries.length + ")");
    const list = document.createElement("div");
    list.className = "debug-issues";
    for (const p of entries) {
      const row = document.createElement("div");
      row.className =
        "debug-issue " + (p.code.startsWith("W") ? "warn" : "err");
      const code = document.createElement("span");
      code.className = "debug-issue-code";
      code.textContent = p.code;
      const msg = document.createElement("span");
      msg.className = "debug-issue-msg";
      msg.textContent =
        p.text + (p.line ? "  (" + tr("line") + " " + p.line + ")" : "");
      row.append(code, msg);
      row.title = tr("Click to jump to line") + " " + p.line;
      row.addEventListener("click", () => {
        void openFile(
          p.file || activePath!,
          (p.file || activePath!).split(/[\\\/]/).pop() || "",
        );
        jumpToLine(p.line);
      });
      list.appendChild(row);
    }
    c.appendChild(list);
  }

  // Watch section
  sec("Watch (" + debugWatches.length + ")");
  const watchBox = document.createElement("div");
  watchBox.className = "debug-watches";
  for (let i = 0; i < debugWatches.length; i++) {
    const w = debugWatches[i];
    const row = document.createElement("div");
    row.className = "debug-watch";
    const x = document.createElement("button");
    x.className = "debug-watch-del";
    x.textContent = "✕";
    x.title = tr("Remove watch");
    x.addEventListener("click", () => {
      debugWatches.splice(i, 1);
      saveDebugWatches();
      renderDebug(c);
    });
    const expr = document.createElement("span");
    expr.className = "debug-watch-expr";
    expr.textContent = w.expr;
    const val = document.createElement("span");
    val.className = "debug-watch-val" + (w.ok ? "" : " bad");
    val.textContent = w.ok ? w.value : "?";
    val.title = w.ok ? tr("Value") : tr("Value is not available yet");
    row.append(x, expr, val);
    watchBox.appendChild(row);
  }
  if (!debugWatches.length) {
    const none = document.createElement("div");
    none.className = "debug-empty";
    none.textContent = tr("No watch expressions.");
    watchBox.appendChild(none);
  }
  c.appendChild(watchBox);
  const form = document.createElement("form");
  form.className = "debug-add";
  const input = document.createElement("input");
  input.className = "debug-add-input";
  input.placeholder = tr("Add watch, e.g. x + 1");
  input.spellcheck = false;
  const add = document.createElement("button");
  add.type = "submit";
  add.className = "tool-btn";
  add.textContent = tr("+ Watch");
  form.append(input, add);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = input.value.trim();
    if (!v) return;
    if (!debugWatches.some((w) => w.expr === v)) {
      debugWatches.push({ expr: v, value: "", ok: true });
      saveDebugWatches();
    }
    input.value = "";
    renderDebug(c);
  });
  c.appendChild(form);

  if (debugLastRun) {
    const last = document.createElement("div");
    last.className = "debug-last";
    last.textContent = tr("Last run:") + " " + debugLastRun;
    last.title = debugLastRun;
    c.appendChild(last);
  }
}

// The compiler can report W001 for a name the source never contains (for
// example a temporary it created itself). Such a warning is not the user's.
function isPhantomUnused(code: string, text: string, file?: string) {
  if (code !== "W001") return false;
  const name = text.match(/"([^"]+)"/)?.[1];
  if (!name) return false;
  const key = [...openFiles.keys()].find((k) => sameFile(k, file || ""));
  const source = key ? openFiles.get(key)?.content : undefined;
  if (source == null) return false; // file not open: cannot tell, so keep it
  const word = "[\\p{L}\\p{N}\\p{M}_]";
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return !new RegExp(`(?<!${word})${escaped}(?!${word})`, "u").test(source);
}

function collectProblems(chunk: string, file?: string) {
  problemBuffer += chunk;
  const parts = problemBuffer.split(/\r?\n/);
  problemBuffer = parts.pop() || "";
  let changed = false;
  for (const rawLine of parts) {
    const stripped = rawLine
      .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "")
      .replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "")
      .replace(/\x1b./g, "");
    const line = stripped.trim();
    // A new compile, including one typed by hand in the terminal, replaces
    // every earlier result: "Compiling app 0.1.0 (C:\\path)".
    if (/^(?:Compiling|Running)\s+\S+\s+\S+\s+\(.+\)$/.test(line)) {
      problems.length = 0;
      pendingProblem = null;
      frameSourceStart = -1;
      reportFile = null;
      changed = true;
      continue;
    }
    // Report header for one file: "--- a.akk ---".
    const reportHead = line.match(/^---\s+(.+?\.akk)\s+---$/);
    if (reportHead) {
      reportFile = resolveCompilerPath(reportHead[1], file);
      continue;
    }
    // Code frame source line from the compiler: "line 1| x = 1"
    const frame = line.match(/^line\s+(\d+)\|(.*)$/);
    if (frame) {
      if (pendingProblem && parseInt(frame[1], 10) === pendingProblem.line) {
        frameSourceStart = stripped.indexOf("|") + 2;
      }
      continue;
    }
    // Caret line under the code frame: "             ↑"
    if (pendingProblem && frameSourceStart >= 0 && stripped.includes("↑")) {
      const arrow = stripped.indexOf("↑");
      pendingProblem.col = Math.max(0, arrow - frameSourceStart);
      frameSourceStart = -1;
      changed = true;
      continue;
    }
    if (
      pendingProblem &&
      pendingProblem.col != null &&
      pendingProblem.hint == null &&
      line &&
      !/^\|+$/.test(line) &&
      !/([EW]\d{3})\s+လိုင်း\s+(\d+)/.test(line)
    ) {
      pendingProblem.hint = line;
      pendingProblem = null;
      changed = true;
      continue;
    }
    const m = line.match(/^(?:(.*?\.akk):\s+)?([EW]\d{3})\s+လိုင်း\s+(\d+)/);
    if (m) {
      const code = m[2];
      const ln = parseInt(m[3], 10);
      // A library/included file line has a path prefix: ".\\b.akk: E### ...".
      const problemFile = m[1]
        ? resolveCompilerPath(m[1], file)
        : reportFile || file;
      if (
        !isPhantomUnused(code, line, problemFile) &&
        !problems.some(
          (p) =>
            p.code === code &&
            p.line === ln &&
            p.text === line.trim() &&
            (!p.file || !problemFile || sameFile(p.file, problemFile)),
        )
      ) {
        const p: Problem = {
          code,
          line: ln,
          text: line.trim(),
          file: problemFile,
        };
        problems.push(p);
        pendingProblem = p;
        frameSourceStart = -1;
        changed = true;
      } else {
        pendingProblem = null;
        frameSourceStart = -1;
      }
    }
  }
  if (changed) renderProblemsPanel();
}

function renderProblemsPanel() {
  const list = document.getElementById("problems-list");
  syncInlineDiagnostics();
  if (!list) return;
  list.innerHTML = "";
  const entries: Problem[] = [];
  const liveKeys = new Set<string>();
  if (activePath && /\.akk$/i.test(activePath) && editorView) {
    for (const lp of checkAkkhara(editorView.state.doc.toString())) {
      liveKeys.add(lp.code + ":" + lp.line);
      entries.push({
        code: lp.code,
        line: lp.line,
        text: lp.message,
        file: activePath,
      });
    }
  }
  for (const p of problems) {
    if (
      (!p.file || sameFile(p.file, activePath || "")) &&
      liveKeys.has(p.code + ":" + p.line)
    ) {
      continue;
    }
    entries.push(p);
  }
  for (const p of entries) {
    const item = document.createElement("div");
    item.className = "problem-item";
    item.textContent =
      (p.file ? p.file.split(/[\\\/]/).pop() + ": " : "") + p.text;
    item.style.cursor = "pointer";
    item.onclick = async () => {
      if (p.file) {
        const name = p.file.split(/[\\\/]/).pop() || "";
        await openFile(p.file, name);
      }
      jumpToLine(p.line);
    };
    item.setAttribute("role", "button");
    item.tabIndex = 0;
    list.appendChild(item);
  }
  updateProblemsStatus();
}

function jumpToLine(lineNumber: number) {
  if (!editorView) return;
  try {
    const line = editorView.state.doc.line(lineNumber);
    editorView.dispatch({
      selection: { anchor: line.from },
      scrollIntoView: true,
    });
    editorView.focus();
    updateStatusBar();
  } catch {}
}

// Compiler results describe the text that was compiled. After an edit their
// line numbers and variable names can be wrong, so drop them for that file.
function dropStaleProblems(file: string) {
  let removed = false;
  for (let i = problems.length - 1; i >= 0; i--) {
    const pf = problems[i].file;
    if (pf ? sameFile(pf, file) : file === activePath) {
      problems.splice(i, 1);
      removed = true;
    }
  }
  if (removed) renderProblemsPanel();
}

function clearProblems() {
  problems.length = 0;
  problemBuffer = "";
  pendingProblem = null;
  frameSourceStart = -1;
  reportFile = null;
  renderProblemsPanel();
}
function renderSettings(c: HTMLElement) {
  const langTitle = document.createElement("div");
  langTitle.className = "settings-section-title";
  langTitle.textContent = tr("Language");
  c.appendChild(langTitle);
  const langRow = document.createElement("div");
  langRow.style.display = "flex";
  langRow.style.alignItems = "center";
  langRow.style.gap = "8px";
  langRow.style.padding = "4px 0";
  const langLbl = document.createElement("label");
  langLbl.textContent = tr("App Language");
  langLbl.style.color = "var(--text)";
  langLbl.style.flex = "1";
  const langSel = document.createElement("select");
  langSel.style.background = "var(--panel)";
  langSel.style.color = "var(--text)";
  langSel.style.border = "1px solid var(--border)";
  langSel.style.padding = "4px 6px";
  for (const [val, text] of [
    ["en", "English"],
    ["my", "မြန်မာ"],
  ]) {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = text;
    if (getLanguage() === val) opt.selected = true;
    langSel.appendChild(opt);
  }
  langSel.addEventListener("change", () => {
    setLanguage(langSel.value === "my" ? "my" : "en");
    refreshAppLanguageUI();
  });
  langRow.append(langLbl, langSel);
  c.appendChild(langRow);

  const current =
    document.documentElement.getAttribute("data-theme") || "lacquer";
  const title = document.createElement("div");
  title.className = "settings-section-title";
  title.textContent = tr("Color Theme");
  c.appendChild(title);
  const grid = document.createElement("div");
  grid.className = "theme-grid";
  for (const t of THEMES) {
    const card = document.createElement("button");
    card.className = "theme-card" + (t.id === current ? " active" : "");
    card.type = "button";
    card.dataset.themeId = t.id;
    const sw = document.createElement("span");
    sw.className = "theme-swatch";
    sw.style.background = t.preview.bg;
    const p1 = document.createElement("span");
    p1.className = "sw-panel";
    p1.style.background = t.preview.panel;
    const p2 = document.createElement("span");
    p2.className = "sw-accent";
    p2.style.background = t.preview.accent;
    const p3 = document.createElement("span");
    p3.className = "sw-text";
    p3.style.background = t.preview.text;
    sw.append(p1, p2, p3);
    const name = document.createElement("span");
    name.className = "theme-name";
    name.textContent = t.label;
    const check = document.createElement("span");
    check.className = "theme-check";
    check.textContent = t.id === current ? "✓" : "";
    card.append(sw, name, check);
    card.addEventListener("click", () => {
      applyTheme(t.id);
      grid.querySelectorAll(".theme-card").forEach((el) => {
        const on = (el as HTMLElement).dataset.themeId === t.id;
        el.classList.toggle("active", on);
        const ck = el.querySelector(".theme-check");
        if (ck) ck.textContent = on ? "✓" : "";
      });
      syncTerminalTheme();
      scheduleMinimapDraw();
    });
    grid.appendChild(card);
  }
  c.appendChild(grid);

  const accentTitle = document.createElement("div");
  accentTitle.className = "settings-section-title";
  accentTitle.textContent = tr("Accent Color");
  c.appendChild(accentTitle);
  const accentRow = document.createElement("div");
  accentRow.style.display = "flex";
  accentRow.style.gap = "8px";
  accentRow.style.flexWrap = "wrap";
  const accents = [
    { name: "Blue", color: "#4fa3ff" },
    { name: "Purple", color: "#b388ff" },
    { name: "Green", color: "#00ff41" },
    { name: "Orange", color: "#ff6a00" },
    { name: "Pink", color: "#ff2bd6" },
    { name: "Cyan", color: "#00f0ff" },
    { name: "Reset", color: "" },
  ];
  const savedAccent = (() => {
    try {
      return localStorage.getItem("accentColor") || "";
    } catch {
      return "";
    }
  })();
  for (const a of accents) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.title = a.name;
    btn.style.width = "28px";
    btn.style.height = "28px";
    btn.style.borderRadius = "50%";
    btn.style.border = "2px solid var(--line)";
    btn.style.background = a.color || "var(--text-dim)";
    btn.style.cursor = "pointer";
    if (a.color === savedAccent || (a.color === "" && savedAccent === "")) {
      btn.style.outline = "2px solid var(--text)";
      btn.style.outlineOffset = "2px";
    }
    btn.addEventListener("click", () => {
      if (a.color) {
        try {
          localStorage.setItem("accentColor", a.color);
        } catch {}
        document.documentElement.style.setProperty("--accent", a.color);
      } else {
        try {
          localStorage.removeItem("accentColor");
        } catch {}
        document.documentElement.style.removeProperty("--accent");
      }
      accentRow.querySelectorAll("button").forEach((el: any) => {
        el.style.outline = "none";
      });
      btn.style.outline = "2px solid var(--text)";
      btn.style.outlineOffset = "2px";
    });
    accentRow.appendChild(btn);
  }
  c.appendChild(accentRow);

  const akkTitle = document.createElement("div");
  akkTitle.className = "settings-section-title";
  akkTitle.textContent = tr("Akkhara Compiler");
  c.appendChild(akkTitle);
  const akkRow = document.createElement("div");
  akkRow.style.display = "flex";
  akkRow.style.gap = "8px";
  const akkInput = document.createElement("input");
  akkInput.type = "text";
  akkInput.value = akkPath;
  akkInput.style.flex = "1";
  akkInput.style.background = "var(--panel)";
  akkInput.style.color = "var(--text)";
  akkInput.style.border = "1px solid var(--border)";
  akkInput.style.padding = "4px 6px";
  const akkSave = document.createElement("button");
  akkSave.textContent = "Save";
  akkSave.className = "tool-btn";
  akkSave.addEventListener("click", () => {
    akkPath = akkInput.value.trim() || "akk";
    try {
      localStorage.setItem("akkPath", akkPath);
    } catch {}
    akkSave.textContent = "Saved";
    setTimeout(() => (akkSave.textContent = "Save"), 1000);
  });
  akkRow.append(akkInput, akkSave);
  c.appendChild(akkRow);

  const fontTitle = document.createElement("div");
  fontTitle.className = "settings-section-title";
  fontTitle.textContent = tr("Editor Font Size");
  c.appendChild(fontTitle);
  const fontRow = document.createElement("div");
  fontRow.style.display = "flex";
  fontRow.style.gap = "8px";
  const fontInput = document.createElement("input");
  fontInput.type = "number";
  fontInput.min = "8";
  fontInput.max = "40";
  const savedSize = localStorage.getItem("editorFontSize") || "14";
  fontInput.value = savedSize;
  fontInput.style.flex = "1";
  fontInput.style.background = "var(--panel)";
  fontInput.style.color = "var(--text)";
  fontInput.style.border = "1px solid var(--border)";
  fontInput.style.padding = "4px 6px";
  const fontSave = document.createElement("button");
  fontSave.textContent = "Save";
  fontSave.className = "tool-btn";
  fontSave.addEventListener("click", () => {
    const n = parseInt(fontInput.value, 10);
    const size = isNaN(n) || n < 8 ? 14 : Math.min(40, n);
    try {
      localStorage.setItem("editorFontSize", String(size));
    } catch {}
    document.documentElement.style.setProperty(
      "--editor-font-size",
      size + "px",
    );
    fontSave.textContent = "Saved";
    setTimeout(() => (fontSave.textContent = "Save"), 1000);
  });
  fontRow.append(fontInput, fontSave);
  c.appendChild(fontRow);

  // Editor font family
  const effTitle = document.createElement("div");
  effTitle.className = "settings-section-title";
  effTitle.textContent = tr("Editor Font Family");
  c.appendChild(effTitle);
  const effRow = document.createElement("div");
  effRow.style.display = "flex";
  effRow.style.gap = "8px";
  const effSelect = document.createElement("select");
  effSelect.style.flex = "1";
  effSelect.style.background = "var(--panel)";
  effSelect.style.color = "var(--text)";
  effSelect.style.border = "1px solid var(--border)";
  effSelect.style.padding = "4px 6px";
  const families: { label: string; value: string }[] = [
    {
      label: "Padauk (Burmese)",
      value: '"Padauk", "Noto Sans Myanmar", sans-serif',
    },
    {
      label: "JetBrains Mono",
      value: '"JetBrains Mono", "Padauk", "Noto Sans Myanmar", monospace',
    },
    {
      label: "Fira Code",
      value: '"Fira Code", "Padauk", "Noto Sans Myanmar", monospace',
    },
    {
      label: "Consolas",
      value: 'Consolas, "Padauk", "Noto Sans Myanmar", monospace',
    },
    {
      label: "System",
      value: 'system-ui, "Padauk", "Noto Sans Myanmar", sans-serif',
    },
  ];
  const savedEff =
    localStorage.getItem("editorFontFamily") || families[0].value;
  for (const f of families) {
    const opt = document.createElement("option");
    opt.value = f.value;
    opt.textContent = f.label;
    if (f.value === savedEff) opt.selected = true;
    effSelect.appendChild(opt);
  }
  const effSave = document.createElement("button");
  effSave.textContent = "Save";
  effSave.className = "tool-btn";
  effSave.addEventListener("click", () => {
    try {
      localStorage.setItem("editorFontFamily", effSelect.value);
    } catch {}
    document.documentElement.style.setProperty(
      "--editor-font-family",
      effSelect.value,
    );
    effSave.textContent = "Saved";
    setTimeout(() => (effSave.textContent = "Save"), 1000);
  });
  effRow.append(effSelect, effSave);
  c.appendChild(effRow);

  // Editor line height
  const elhTitle = document.createElement("div");
  elhTitle.className = "settings-section-title";
  elhTitle.textContent = tr("Editor Line Height");
  c.appendChild(elhTitle);
  const elhRow = document.createElement("div");
  elhRow.style.display = "flex";
  elhRow.style.gap = "8px";
  const elhInput = document.createElement("input");
  elhInput.type = "number";
  elhInput.min = "1";
  elhInput.max = "3";
  elhInput.step = "0.1";
  elhInput.value = localStorage.getItem("editorLineHeight") || "1.7";
  elhInput.style.flex = "1";
  elhInput.style.background = "var(--panel)";
  elhInput.style.color = "var(--text)";
  elhInput.style.border = "1px solid var(--border)";
  elhInput.style.padding = "4px 6px";
  const elhSave = document.createElement("button");
  elhSave.textContent = "Save";
  elhSave.className = "tool-btn";
  elhSave.addEventListener("click", () => {
    const n = parseFloat(elhInput.value);
    const v = isNaN(n) ? 1.7 : Math.max(1, Math.min(3, n));
    try {
      localStorage.setItem("editorLineHeight", String(v));
    } catch {}
    document.documentElement.style.setProperty(
      "--editor-line-height",
      String(v),
    );
    elhSave.textContent = "Saved";
    setTimeout(() => (elhSave.textContent = "Save"), 1000);
  });
  elhRow.append(elhInput, elhSave);
  c.appendChild(elhRow);

  // Editor letter spacing
  const elsTitle = document.createElement("div");
  elsTitle.className = "settings-section-title";
  elsTitle.textContent = tr("Editor Letter Spacing (px)");
  c.appendChild(elsTitle);
  const elsRow = document.createElement("div");
  elsRow.style.display = "flex";
  elsRow.style.gap = "8px";
  const elsInput = document.createElement("input");
  elsInput.type = "number";
  elsInput.min = "0";
  elsInput.max = "5";
  elsInput.step = "0.5";
  elsInput.value = localStorage.getItem("editorLetterSpacing") || "0";
  elsInput.style.flex = "1";
  elsInput.style.background = "var(--panel)";
  elsInput.style.color = "var(--text)";
  elsInput.style.border = "1px solid var(--border)";
  elsInput.style.padding = "4px 6px";
  const elsSave = document.createElement("button");
  elsSave.textContent = "Save";
  elsSave.className = "tool-btn";
  elsSave.addEventListener("click", () => {
    const n = parseFloat(elsInput.value);
    const v = isNaN(n) ? 0 : Math.max(0, Math.min(5, n));
    try {
      localStorage.setItem("editorLetterSpacing", String(v));
    } catch {}
    document.documentElement.style.setProperty(
      "--editor-letter-spacing",
      v + "px",
    );
    elsSave.textContent = "Saved";
    setTimeout(() => (elsSave.textContent = "Save"), 1000);
  });
  elsRow.append(elsInput, elsSave);
  c.appendChild(elsRow);

  const termFontTitle = document.createElement("div");
  termFontTitle.className = "settings-section-title";
  termFontTitle.textContent = tr("Terminal Font Size");
  c.appendChild(termFontTitle);
  const termFontRow = document.createElement("div");
  termFontRow.style.display = "flex";
  termFontRow.style.gap = "8px";
  const termFontInput = document.createElement("input");
  termFontInput.type = "number";
  termFontInput.min = "8";
  termFontInput.max = "40";
  const savedTermSize = localStorage.getItem("termFontSize") || "15";
  termFontInput.value = savedTermSize;
  termFontInput.style.flex = "1";
  termFontInput.style.background = "var(--panel)";
  termFontInput.style.color = "var(--text)";
  termFontInput.style.border = "1px solid var(--border)";
  termFontInput.style.padding = "4px 6px";
  const termFontSave = document.createElement("button");
  termFontSave.textContent = "Save";
  termFontSave.className = "tool-btn";
  termFontSave.addEventListener("click", () => {
    const n = parseInt(termFontInput.value, 10);
    const size = isNaN(n) || n < 8 ? 15 : Math.min(40, n);
    try {
      localStorage.setItem("termFontSize", String(size));
    } catch {}
    document.documentElement.style.setProperty("--term-font-size", size + "px");
    termFontSave.textContent = "Saved";
    setTimeout(() => (termFontSave.textContent = "Save"), 1000);
  });
  termFontRow.append(termFontInput, termFontSave);
  c.appendChild(termFontRow);

  const edTitle = document.createElement("div");
  edTitle.className = "settings-section-title";
  edTitle.textContent = tr("Editor Settings");
  c.appendChild(edTitle);

  const makeCheckbox = (
    label: string,
    key: keyof EditorSettings,
    onChange?: () => void,
  ) => {
    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.alignItems = "center";
    row.style.gap = "8px";
    row.style.padding = "4px 0";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = !!editorSettings[key];
    const lbl = document.createElement("label");
    lbl.textContent = tr(label);
    lbl.style.color = "var(--text)";
    cb.addEventListener("change", () => {
      (editorSettings as any)[key] = cb.checked;
      saveEditorSettings();
      if (onChange) onChange();
      if (activePath) renderEditor();
    });
    row.append(cb, lbl);
    c.appendChild(row);
  };

  const makeNumber = (
    label: string,
    key: keyof EditorSettings,
    min: number,
    max: number,
  ) => {
    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.alignItems = "center";
    row.style.gap = "8px";
    row.style.padding = "4px 0";
    const lbl = document.createElement("label");
    lbl.textContent = label;
    lbl.style.color = "var(--text)";
    lbl.style.flex = "1";
    const inp = document.createElement("input");
    inp.type = "number";
    inp.min = String(min);
    inp.max = String(max);
    inp.value = String(editorSettings[key]);
    inp.style.width = "60px";
    inp.style.background = "var(--panel)";
    inp.style.color = "var(--text)";
    inp.style.border = "1px solid var(--border)";
    inp.style.padding = "2px 4px";
    const save = document.createElement("button");
    save.textContent = "Save";
    save.className = "tool-btn";
    save.addEventListener("click", () => {
      const n = parseInt(inp.value, 10);
      const v = isNaN(n)
        ? (editorSettings as any)[key]
        : Math.max(min, Math.min(max, n));
      (editorSettings as any)[key] = v;
      inp.value = String(v);
      saveEditorSettings();
      save.textContent = "Saved";
      setTimeout(() => (save.textContent = "Save"), 800);
      if (activePath) renderEditor();
    });
    row.append(lbl, inp, save);
    c.appendChild(row);
  };

  makeNumber("Tab size", "tabSize", 1, 8);
  makeCheckbox("Word wrap", "wordWrap");
  makeCheckbox("Line numbers", "lineNumbers");
  makeCheckbox("UI animations", "uiAnimations", () => applyEditorDesign());
  makeCheckbox("Auto save", "autoSave", () => {
    if (editorSettings.autoSave) {
      for (const f of openFiles.values()) if (f.dirty) scheduleAutoSave(f.path);
    } else {
      for (const p of [...autoSaveTimers.keys()]) cancelAutoSave(p);
    }
  });
  makeNumber(tr("Auto save delay (ms)"), "autoSaveDelay", 200, 10000);
  makeCheckbox("Auto close brackets", "autoCloseBrackets");
  makeCheckbox("Bracket colorization", "bracketColorization");
  makeCheckbox("Highlight active line", "highlightActiveLine");
  makeCheckbox("Cursor blink", "cursorBlink");
  makeCheckbox("Smooth scroll", "smoothScroll");
  makeCheckbox("Show whitespace", "showWhitespace");
  makeCheckbox("Indent guides", "indentGuides");
  makeCheckbox("Minimap", "minimap");
  makeNumber("Minimap width", "minimapWidth", 40, 200);
  {
    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.alignItems = "center";
    row.style.gap = "8px";
    row.style.padding = "4px 0";
    const lbl = document.createElement("label");
    lbl.textContent = "Minimap side";
    lbl.style.color = "var(--text)";
    lbl.style.flex = "1";
    const sel = document.createElement("select");
    sel.style.background = "var(--panel)";
    sel.style.color = "var(--text)";
    sel.style.border = "1px solid var(--border)";
    sel.style.padding = "2px 6px";
    for (const [val, text] of [
      ["right", "Right"],
      ["left", "Left"],
    ]) {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = text;
      if (editorSettings.minimapSide === val) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener("change", () => {
      editorSettings.minimapSide = sel.value === "left" ? "left" : "right";
      saveEditorSettings();
      if (activePath) renderEditor();
    });
    row.append(lbl, sel);
    c.appendChild(row);
  }
  makeCheckbox("Code folding", "codeFolding");
  makeCheckbox("Auto indent", "autoIndent");
  makeCheckbox("Format on save", "formatOnSave");
  makeCheckbox("Check Akkhara on save (runs akk)", "akkCheckOnSave");

  const sugTitle = document.createElement("div");
  sugTitle.className = "settings-section-title";
  sugTitle.textContent = tr("Code Suggestions");
  c.appendChild(sugTitle);
  makeCheckbox("Show code suggestions", "codeSuggestions");
  const sugHint = document.createElement("label");
  sugHint.textContent = tr("My words (one per line)");
  sugHint.style.color = "var(--text)";
  const sugInput = document.createElement("textarea");
  sugInput.rows = 6;
  sugInput.spellcheck = false;
  sugInput.value = editorSettings.customSuggestions;
  sugInput.style.width = "100%";
  sugInput.style.boxSizing = "border-box";
  sugInput.style.resize = "vertical";
  sugInput.style.fontFamily = "Padauk, monospace";
  sugInput.style.background = "var(--panel)";
  sugInput.style.color = "var(--text)";
  sugInput.style.border = "1px solid var(--border)";
  sugInput.style.padding = "4px 6px";
  const sugSave = document.createElement("button");
  sugSave.textContent = "Save";
  sugSave.className = "tool-btn";
  sugSave.addEventListener("click", () => {
    editorSettings.customSuggestions = sugInput.value;
    saveEditorSettings();
    sugSave.textContent = "Saved";
    setTimeout(() => (sugSave.textContent = "Save"), 800);
  });
  c.append(sugHint, sugInput, sugSave);

  // Cursor style dropdown
  {
    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.alignItems = "center";
    row.style.gap = "8px";
    row.style.padding = "4px 0";
    const lbl = document.createElement("label");
    lbl.textContent = tr("Cursor style");
    lbl.style.color = "var(--text)";
    lbl.style.flex = "1";
    const sel = document.createElement("select");
    sel.style.background = "var(--panel)";
    sel.style.color = "var(--text)";
    sel.style.border = "1px solid var(--border)";
    sel.style.padding = "2px 6px";
    for (const [val, text] of [
      ["line", "Line"],
      ["block", "Block"],
      ["underline", "Underline"],
    ]) {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = tr(text);
      if (editorSettings.cursorStyle === val) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener("change", () => {
      editorSettings.cursorStyle = sel.value as EditorSettings["cursorStyle"];
      saveEditorSettings();
      if (activePath) renderEditor();
    });
    row.append(lbl, sel);
    c.appendChild(row);
  }
  makeCheckbox("Smooth caret", "smoothCaret");

  const makeEditorColor = (
    label: string,
    key: "caretColor" | "selectionColor",
    cssVar: string,
  ) => {
    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.alignItems = "center";
    row.style.gap = "8px";
    row.style.padding = "4px 0";
    const lbl = document.createElement("label");
    lbl.textContent = tr(label);
    lbl.style.color = "var(--text)";
    lbl.style.flex = "1";
    const inp = document.createElement("input");
    inp.type = "color";
    const current = editorSettings[key];
    if (current) inp.value = current;
    else {
      const cs = getComputedStyle(document.documentElement)
        .getPropertyValue(cssVar)
        .trim();
      inp.value = /^#[0-9a-fA-F]{6}$/.test(cs)
        ? cs
        : cssVar === "--selection"
          ? "#264f78"
          : "#ffffff";
    }
    inp.style.width = "36px";
    inp.style.height = "24px";
    inp.style.padding = "0";
    inp.style.border = "1px solid var(--border)";
    inp.style.background = "transparent";
    inp.style.cursor = "pointer";
    const reset = document.createElement("button");
    reset.textContent = tr("Default");
    reset.className = "tool-btn";
    inp.addEventListener("input", () => {
      editorSettings[key] = inp.value;
      saveEditorSettings();
      applyEditorDesign();
    });
    reset.addEventListener("click", () => {
      editorSettings[key] = "";
      saveEditorSettings();
      applyEditorDesign();
      const cs = getComputedStyle(document.documentElement)
        .getPropertyValue(cssVar)
        .trim();
      inp.value = /^#[0-9a-fA-F]{6}$/.test(cs)
        ? cs
        : cssVar === "--selection"
          ? "#264f78"
          : "#ffffff";
    });
    row.append(lbl, inp, reset);
    c.appendChild(row);
  };
  makeEditorColor("Caret color", "caretColor", "--caret");
  makeEditorColor("Selection color", "selectionColor", "--selection");

  const termSettingsTitle = document.createElement("div");
  termSettingsTitle.className = "settings-section-title";
  termSettingsTitle.textContent = tr("Terminal Settings");
  c.appendChild(termSettingsTitle);

  const makeTermCheckbox = (label: string, key: keyof TermSettings) => {
    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.alignItems = "center";
    row.style.gap = "8px";
    row.style.padding = "4px 0";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = !!termSettings[key];
    const lbl = document.createElement("label");
    lbl.textContent = tr(label);
    lbl.style.color = "var(--text)";
    cb.addEventListener("change", () => {
      (termSettings as any)[key] = cb.checked;
      saveTermSettings();
      applyTermSettings();
    });
    row.append(cb, lbl);
    c.appendChild(row);
  };

  const makeTermNumber = (
    label: string,
    key: keyof TermSettings,
    min: number,
    max: number,
    step = 1,
  ) => {
    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.alignItems = "center";
    row.style.gap = "8px";
    row.style.padding = "4px 0";
    const lbl = document.createElement("label");
    lbl.textContent = tr(label);
    lbl.style.color = "var(--text)";
    lbl.style.flex = "1";
    const inp = document.createElement("input");
    inp.type = "number";
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.value = String(termSettings[key]);
    inp.style.width = "80px";
    inp.style.background = "var(--panel)";
    inp.style.color = "var(--text)";
    inp.style.border = "1px solid var(--border)";
    inp.style.padding = "2px 4px";
    const save = document.createElement("button");
    save.textContent = "Save";
    save.className = "tool-btn";
    save.addEventListener("click", () => {
      const n = parseFloat(inp.value);
      const v = isNaN(n)
        ? (termSettings as any)[key]
        : Math.max(min, Math.min(max, n));
      (termSettings as any)[key] = v;
      inp.value = String(v);
      saveTermSettings();
      applyTermSettings();
      save.textContent = "Saved";
      setTimeout(() => (save.textContent = "Save"), 800);
    });
    row.append(lbl, inp, save);
    c.appendChild(row);
  };

  const makeTermText = (label: string, key: keyof TermSettings) => {
    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.gap = "8px";
    row.style.padding = "4px 0";
    const lbl = document.createElement("label");
    lbl.textContent = tr(label);
    lbl.style.color = "var(--text)";
    lbl.style.flex = "1";
    const inp = document.createElement("input");
    inp.type = "text";
    inp.value = String(termSettings[key] ?? "");
    inp.style.flex = "1";
    inp.style.background = "var(--panel)";
    inp.style.color = "var(--text)";
    inp.style.border = "1px solid var(--border)";
    inp.style.padding = "4px 6px";
    const save = document.createElement("button");
    save.textContent = "Save";
    save.className = "tool-btn";
    save.addEventListener("click", () => {
      (termSettings as any)[key] = inp.value;
      saveTermSettings();
      applyTermSettings();
      save.textContent = "Saved";
      setTimeout(() => (save.textContent = "Save"), 800);
    });
    row.append(lbl, inp, save);
    c.appendChild(row);
  };

  makeTermCheckbox("Cursor blink", "cursorBlink");
  makeTermCheckbox("Bell", "bell");
  makeTermNumber("Line height", "lineHeight", 1, 3, 0.1);
  makeTermNumber("Scrollback (lines)", "scrollback", 100, 10000, 100);
  // Terminal font family (dropdown)
  {
    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.alignItems = "center";
    row.style.gap = "8px";
    row.style.padding = "4px 0";
    const lbl = document.createElement("label");
    lbl.textContent = tr("Font family");
    lbl.style.color = "var(--text)";
    lbl.style.flex = "1";
    const sel = document.createElement("select");
    sel.style.flex = "1";
    sel.style.background = "var(--panel)";
    sel.style.color = "var(--text)";
    sel.style.border = "1px solid var(--border)";
    sel.style.padding = "4px 6px";
    const termFamilies = [
      'Consolas, "Padauk", "Noto Sans Myanmar", monospace',
      '"Cascadia Mono", "Padauk", "Noto Sans Myanmar", monospace',
      '"JetBrains Mono", "Padauk", "Noto Sans Myanmar", monospace',
      '"Fira Code", "Padauk", "Noto Sans Myanmar", monospace',
      '"Padauk", "Noto Sans Myanmar", sans-serif',
      "monospace",
    ];
    for (const f of termFamilies) {
      const opt = document.createElement("option");
      opt.value = f;
      opt.textContent = f.split(",")[0].replace(/"/g, "");
      if (f === termSettings.fontFamily) opt.selected = true;
      sel.appendChild(opt);
    }
    if (![...sel.options].some((o) => o.selected)) {
      const opt = document.createElement("option");
      opt.value = termSettings.fontFamily;
      opt.textContent = termSettings.fontFamily.split(",")[0].replace(/"/g, "");
      opt.selected = true;
      sel.appendChild(opt);
    }
    const save = document.createElement("button");
    save.textContent = "Save";
    save.className = "tool-btn";
    save.addEventListener("click", () => {
      termSettings.fontFamily = sel.value;
      saveTermSettings();
      applyTermSettings();
      save.textContent = "Saved";
      setTimeout(() => (save.textContent = "Save"), 800);
    });
    row.append(lbl, sel, save);
    c.appendChild(row);
  }
  makeTermCheckbox("Copy on select", "copyOnSelect");
  makeTermCheckbox("Right-click paste", "rightClickPaste");
  makeTermText("Default shell", "shellDefault");

  const termSugTitle = document.createElement("div");
  termSugTitle.className = "settings-section-title";
  termSugTitle.textContent = tr("Terminal Suggestions");
  c.appendChild(termSugTitle);

  {
    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.alignItems = "center";
    row.style.gap = "8px";
    row.style.padding = "4px 0";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = !!termSettings.suggestions;
    const lbl = document.createElement("label");
    lbl.textContent = tr("Show terminal suggestions");
    lbl.style.color = "var(--text)";
    cb.addEventListener("change", () => {
      termSettings.suggestions = cb.checked;
      saveTermSettings();
      applyTermSettings();
      if (!cb.checked) {
        for (const t of terminals) closeTerminalSuggestions(t);
      }
    });
    row.append(cb, lbl);
    c.appendChild(row);
  }

  const termSugHint = document.createElement("label");
  termSugHint.textContent = tr(
    "Commands with passwords or tokens are not saved. Suggestions never run automatically.",
  );
  termSugHint.style.color = "var(--text-dim)";
  termSugHint.style.fontSize = "12px";
  termSugHint.style.display = "block";
  termSugHint.style.margin = "4px 0";
  c.appendChild(termSugHint);

  const termSugList = document.createElement("div");
  c.appendChild(termSugList);

  const makeShellSelect = (value: TerminalSuggestionShell) => {
    const sel = document.createElement("select");
    sel.style.background = "var(--panel)";
    sel.style.color = "var(--text)";
    sel.style.border = "1px solid var(--border)";
    sel.style.padding = "4px 6px";
    for (const sh of TERM_SUGGESTION_SHELLS) {
      const opt = document.createElement("option");
      opt.value = sh;
      opt.textContent = tr(TERM_SHELL_LABELS[sh]);
      if (sh === value) opt.selected = true;
      sel.appendChild(opt);
    }
    return sel;
  };
  const makeSugInput = (
    value: string,
    placeholder: string,
  ): HTMLInputElement => {
    const inp = document.createElement("input");
    inp.type = "text";
    inp.value = value;
    inp.placeholder = tr(placeholder);
    inp.spellcheck = false;
    inp.style.flex = "1";
    inp.style.minWidth = "120px";
    inp.style.background = "var(--panel)";
    inp.style.color = "var(--text)";
    inp.style.border = "1px solid var(--border)";
    inp.style.padding = "4px 6px";
    return inp;
  };

  const renderTermSugList = () => {
    termSugList.innerHTML = "";
    if (termCustomSuggestions.length === 0) {
      const empty = document.createElement("div");
      empty.textContent = "No custom terminal suggestions.";
      empty.style.color = "var(--text-dim)";
      empty.style.fontSize = "12px";
      empty.style.padding = "4px 0";
      termSugList.appendChild(empty);
    }
    termCustomSuggestions.forEach((sug, idx) => {
      const row = document.createElement("div");
      row.style.display = "flex";
      row.style.gap = "6px";
      row.style.alignItems = "center";
      row.style.padding = "3px 0";
      row.style.flexWrap = "wrap";
      const cmdInput = makeSugInput(sug.command, "Command");
      const shellSel = makeShellSelect(sug.shell);
      const save = document.createElement("button");
      save.textContent = "Save";
      save.className = "tool-btn";
      save.addEventListener("click", () => {
        const cmd = cmdInput.value.trim();
        if (!cmd) return;
        if (isSensitiveTermCommand(cmd)) {
          appAlert("Do not save commands with passwords or tokens.");
          return;
        }
        termCustomSuggestions[idx] = {
          command: cmd,
          shell: shellSel.value as TerminalSuggestionShell,
        };
        saveTermCustomSuggestions();
        renderTermSugList();
      });
      const del = document.createElement("button");
      del.textContent = "Delete";
      del.className = "tool-btn";
      del.addEventListener("click", () => {
        termCustomSuggestions.splice(idx, 1);
        saveTermCustomSuggestions();
        renderTermSugList();
      });
      row.append(cmdInput, shellSel, save, del);
      termSugList.appendChild(row);
    });

    const addRow = document.createElement("div");
    addRow.style.display = "flex";
    addRow.style.gap = "6px";
    addRow.style.alignItems = "center";
    addRow.style.padding = "8px 0 4px";
    addRow.style.flexWrap = "wrap";
    const addInput = makeSugInput("", "New command");
    const addShell = makeShellSelect("all");
    const addBtn = document.createElement("button");
    addBtn.textContent = "Add";
    addBtn.className = "tool-btn";
    addBtn.addEventListener("click", () => {
      const cmd = addInput.value.trim();
      if (!cmd) return;
      if (isSensitiveTermCommand(cmd)) {
        appAlert("Do not save commands with passwords or tokens.");
        return;
      }
      termCustomSuggestions.push({
        command: cmd,
        shell: addShell.value as TerminalSuggestionShell,
      });
      saveTermCustomSuggestions();
      renderTermSugList();
    });
    addRow.append(addInput, addShell, addBtn);
    termSugList.appendChild(addRow);
  };
  renderTermSugList();
}

interface TermSession {
  id: string;
  state: TermState;
  output: HTMLElement;
  input: HTMLInputElement;
  generation: number;
  running: boolean;
  history: string[];
  histIdx: number;
  oldFg: string;
  tab: HTMLButtonElement;
  container: HTMLElement;
  // Shell-line mirror used by Tab completion.
  pushed: boolean;
  pushedLine: string;
  completing: boolean;
  completionTimer: number | null;
  completionStart: { row: number; col: number } | null;
  // Command suggestions.
  shellKind: TerminalShellKind;
  cwd: string | null;
  suggestions: HTMLElement;
  suggestionItems: TermSuggestionItem[];
  suggestionIndex: number;
  suggestionSelectedByArrow: boolean;
  suggestionSeq: number;
  suggestionTimer: number | null;
  composing: boolean;
  compositionBase: string | null;
  pendingAccept: TermSuggestionItem | null;
  pendingAcceptBase: string | null;
  // Reverse history search (Ctrl+R).
  historySearchBox: HTMLElement;
  historyQuery: HTMLInputElement;
  historyPreview: HTMLElement;
  historyOpen: boolean;
  historyMatchPos: number;
}
let terminals: TermSession[] = [];
let activeTerminal: TermSession | null = null;
let termGeneration = 0;

// Lowest number not in use, so two open terminals never share a PTY id.
function nextTerminalNumber(): number {
  let n = 1;
  while (terminals.some((t) => t.id === "Terminal " + n)) n++;
  return n;
}

// ---- DOM terminal ----
interface Cell {
  ch: string;
  fg: string;
  bg: string;
  bold: boolean;
}
interface TermState {
  lines: Cell[][];
  cursor: { row: number; col: number };
  style: { fg: string; bg: string; bold: boolean };
  savedCursor?: { row: number; col: number };
  mainScreen?: {
    lines: Cell[][];
    cursor: { row: number; col: number };
    style: { fg: string; bg: string; bold: boolean };
    savedCursor?: { row: number; col: number };
  } | null;
  pending?: string;
}
function termDefaultFg(): string {
  const v = getComputedStyle(document.documentElement)
    .getPropertyValue("--term-fg")
    .trim();
  return v || "#e3e3e3";
}
let oldTermFg = termDefaultFg();
let termState: TermState = {
  lines: [[]],
  cursor: { row: 0, col: 0 },
  style: { fg: termDefaultFg(), bg: "", bold: false },
};
let termOutput: HTMLElement | null = null;
let termInput: HTMLInputElement | null = null;
let termHistory: string[] = [];
let clearSuppressUntil = 0;
interface Problem {
  code: string;
  line: number;
  col?: number;
  hint?: string;
  text: string;
  file?: string;
}
const problems: Problem[] = [];
let problemBuffer = "";
let pendingProblem: Problem | null = null;
let frameSourceStart = -1;
let reportFile: string | null = null;
let akkPath =
  (typeof localStorage !== "undefined" && localStorage.getItem("akkPath")) ||
  "akk";
interface EditorSettings {
  tabSize: number;
  wordWrap: boolean;
  lineNumbers: boolean;
  autoSave: boolean;
  autoSaveDelay: number;
  uiAnimations: boolean;
  autoCloseBrackets: boolean;
  codeSuggestions: boolean;
  customSuggestions: string;
  bracketColorization: boolean;
  highlightActiveLine: boolean;
  cursorBlink: boolean;
  smoothScroll: boolean;
  showWhitespace: boolean;
  autoIndent: boolean;
  formatOnSave: boolean;
  akkCheckOnSave: boolean;
  indentGuides: boolean;
  minimap: boolean;
  minimapWidth: number;
  minimapSide: "right" | "left";
  codeFolding: boolean;
  cursorStyle: "line" | "block" | "underline";
  smoothCaret: boolean;
  caretColor: string;
  selectionColor: string;
}
const defaultEditorSettings: EditorSettings = {
  tabSize: 2,
  wordWrap: false,
  lineNumbers: true,
  autoSave: false,
  autoSaveDelay: 1000,
  uiAnimations: true,
  autoCloseBrackets: true,
  codeSuggestions: true,
  customSuggestions: "",
  bracketColorization: true,
  highlightActiveLine: true,
  cursorBlink: true,
  smoothScroll: true,
  showWhitespace: false,
  autoIndent: true,
  formatOnSave: false,
  akkCheckOnSave: false,
  indentGuides: true,
  minimap: true,
  minimapWidth: 74,
  minimapSide: "right",
  codeFolding: true,
  cursorStyle: "line",
  smoothCaret: true,
  caretColor: "",
  selectionColor: "",
};
function loadEditorSettings(): EditorSettings {
  try {
    const raw = localStorage.getItem("editorSettings");
    if (raw) return { ...defaultEditorSettings, ...JSON.parse(raw) };
  } catch {}
  return { ...defaultEditorSettings };
}
let editorSettings: EditorSettings = loadEditorSettings();
function saveEditorSettings() {
  try {
    localStorage.setItem("editorSettings", JSON.stringify(editorSettings));
  } catch {}
}
const autoSaveTimers = new Map<string, number>();
function cancelAutoSave(path: string) {
  const timer = autoSaveTimers.get(path);
  if (timer !== undefined) {
    window.clearTimeout(timer);
    autoSaveTimers.delete(path);
  }
}
function scheduleAutoSave(path: string) {
  if (!editorSettings.autoSave) return;
  cancelAutoSave(path);
  const delay = Math.max(
    200,
    Math.min(10000, editorSettings.autoSaveDelay || 1000),
  );
  const timer = window.setTimeout(() => {
    autoSaveTimers.delete(path);
    if (!editorSettings.autoSave) return;
    const f = openFiles.get(path);
    if (!f || !f.dirty || path.startsWith("untitled:")) return;
    void saveFile(path, true);
  }, delay);
  autoSaveTimers.set(path, timer);
}
function applyEditorDesign() {
  const root = document.documentElement;
  root.classList.toggle("no-ui-animations", !editorSettings.uiAnimations);
  try {
    if (editorSettings.caretColor)
      root.style.setProperty("--caret", editorSettings.caretColor);
    else root.style.removeProperty("--caret");
    if (editorSettings.selectionColor)
      root.style.setProperty("--selection", editorSettings.selectionColor);
    else root.style.removeProperty("--selection");
  } catch {}
}
applyEditorDesign();
function uiAnimationsEnabled(): boolean {
  return (
    editorSettings.uiAnimations &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
interface TermSettings {
  cursorBlink: boolean;
  bell: boolean;
  lineHeight: number;
  scrollback: number;
  fontFamily: string;
  copyOnSelect: boolean;
  rightClickPaste: boolean;
  shellDefault: string;
  suggestions: boolean;
}
const defaultTermSettings: TermSettings = {
  cursorBlink: true,
  bell: true,
  lineHeight: 1.8,
  scrollback: 1000,
  fontFamily: 'Padauk, "Noto Sans Myanmar", sans-serif',
  copyOnSelect: false,
  rightClickPaste: true,
  shellDefault: "",
  suggestions: true,
};
function loadTermSettings(): TermSettings {
  try {
    const raw = localStorage.getItem("termSettings");
    if (raw) return { ...defaultTermSettings, ...JSON.parse(raw) };
  } catch {}
  return { ...defaultTermSettings };
}
let termSettings: TermSettings = loadTermSettings();
function saveTermSettings() {
  try {
    localStorage.setItem("termSettings", JSON.stringify(termSettings));
  } catch {}
}
function applyTermSettings() {
  try {
    document.documentElement.style.setProperty(
      "--term-line-height",
      String(termSettings.lineHeight),
    );
    document.documentElement.style.setProperty(
      "--term-font-family",
      termSettings.fontFamily,
    );
  } catch {}
  if (termSettings.shellDefault) selectedShell = termSettings.shellDefault;
}

type TerminalShellKind =
  | "pwsh"
  | "powershell"
  | "cmd"
  | "bash"
  | "zsh"
  | "fish"
  | "sh";
type TerminalSuggestionShell = "all" | TerminalShellKind;
interface TermCustomSuggestion {
  command: string;
  shell: TerminalSuggestionShell;
}
interface TermSuggestionItem {
  value: string;
  insert: string;
  kind: "user" | "history" | "builtin" | "file";
}
const TERM_SUGGESTION_SHELLS: TerminalSuggestionShell[] = [
  "all",
  "pwsh",
  "powershell",
  "cmd",
  "bash",
  "zsh",
  "fish",
  "sh",
];
const TERM_SHELL_LABELS: Record<TerminalSuggestionShell, string> = {
  all: "All shells",
  pwsh: "pwsh",
  powershell: "Windows PowerShell",
  cmd: "cmd",
  bash: "bash",
  zsh: "zsh",
  fish: "fish",
  sh: "sh",
};

// Refuse to store commands that look like they carry secrets.
function isSensitiveTermCommand(command: string): boolean {
  const s = command.toLowerCase();
  if (
    /\b(password|passwd|token|secret|api[_-]?key|access[_-]?key|private[_-]?key|authorization|bearer|credential|credentials|sshpass)\b/.test(
      s,
    )
  )
    return true;
  if (/--?(password|passwd|token|secret|api-key|apikey)\b/.test(s)) return true;
  if (/\b(curl|wget)\b[^\n]*\s(-u|--user|--password|--token)\b/.test(s))
    return true;
  if (/\bnet\s+user\b/.test(s)) return true;
  if (
    /\b(setx|export|set)\b[^\n]*\b(password|passwd|token|secret|api[_-]?key)\b/.test(
      s,
    )
  )
    return true;
  if (
    /\b(mysql|psql|redis-cli|docker\s+login|npm\s+(login|adduser)|gh\s+auth)\b/.test(
      s,
    ) && /(-p|--password|--token|--with-token|login)/.test(s)
  )
    return true;
  return false;
}

function isTermSuggestionShell(v: unknown): v is TerminalSuggestionShell {
  return typeof v === "string" && TERM_SUGGESTION_SHELLS.includes(v as any);
}

function loadTermCustomSuggestions(): TermCustomSuggestion[] {
  try {
    const raw = localStorage.getItem("termCustomSuggestions");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const clean = parsed
      .filter(
        (x: any) =>
          x &&
          typeof x.command === "string" &&
          x.command.trim() &&
          isTermSuggestionShell(x.shell) &&
          !isSensitiveTermCommand(x.command),
      )
      .map((x: any) => ({
        command: x.command.trim(),
        shell: x.shell as TerminalSuggestionShell,
      }));
    if (clean.length !== parsed.length) {
      try {
        localStorage.setItem("termCustomSuggestions", JSON.stringify(clean));
      } catch {}
    }
    return clean;
  } catch {
    return [];
  }
}
let termCustomSuggestions: TermCustomSuggestion[] = loadTermCustomSuggestions();
function saveTermCustomSuggestions() {
  termCustomSuggestions = termCustomSuggestions.filter(
    (s) =>
      s.command.trim() &&
      isTermSuggestionShell(s.shell) &&
      !isSensitiveTermCommand(s.command),
  );
  try {
    localStorage.setItem(
      "termCustomSuggestions",
      JSON.stringify(termCustomSuggestions),
    );
  } catch {}
}
let histIdx = -1;

const ANSI_COLORS: Record<number, string> = {
  30: "#000",
  31: "#cc3333",
  32: "#33cc33",
  33: "#cccc33",
  34: "#3366cc",
  35: "#cc33cc",
  36: "#33cccc",
  37: "default",
  90: "#666",
  91: "#ff5555",
  92: "#55ff55",
  93: "#ffff55",
  94: "#5555ff",
  95: "#ff55ff",
  96: "#55ffff",
  97: "#fff",
};

function ensureRow(r: number) {
  while (termState.lines.length <= r) termState.lines.push([]);
  if (!termState.lines[r]) termState.lines[r] = [];
}
function ensureCol(r: number, c: number) {
  ensureRow(r);
  const line = termState.lines[r];
  while (line.length <= c)
    line.push({ ch: " ", fg: termState.style.fg, bg: "", bold: false });
}

function handleSGR(params: string) {
  const codes =
    params === ""
      ? [0]
      : params.split(";").map((x) => (x === "" ? 0 : parseInt(x, 10)));
  let i = 0;
  while (i < codes.length) {
    const c = codes[i];
    if (c === 0) {
      termState.style = { fg: termDefaultFg(), bg: "", bold: false };
    } else if (c === 1) {
      termState.style.bold = true;
    } else if (c === 22) {
      termState.style.bold = false;
    } else if (c === 39) {
      termState.style.fg = termDefaultFg();
    } else if (c === 49) {
      termState.style.bg = "";
    } else if (ANSI_COLORS[c]) {
      termState.style.fg =
        ANSI_COLORS[c] === "default" ? termDefaultFg() : ANSI_COLORS[c];
    } else if (c >= 40 && c <= 47) {
      termState.style.bg = ANSI_COLORS[c - 10] || "";
    } else if (c >= 100 && c <= 107) {
      termState.style.bg = ANSI_COLORS[c - 60] || "";
    }
    i++;
  }
}

const TERM_TAB_WIDTH = 4;

function termBlankCell(): Cell {
  return {
    ch: " ",
    fg: termState.style.fg,
    bg: termState.style.bg,
    bold: false,
  };
}

function saveTermCursor() {
  termState.savedCursor = { ...termState.cursor };
}

function restoreTermCursor() {
  if (!termState.savedCursor) return;
  termState.cursor = { ...termState.savedCursor };
  ensureRow(termState.cursor.row);
}

function enterAltScreen(saveCursor: boolean) {
  if (!termState.mainScreen) {
    if (saveCursor) saveTermCursor();
    termState.mainScreen = {
      lines: termState.lines,
      cursor: { ...termState.cursor },
      style: { ...termState.style },
      savedCursor: termState.savedCursor
        ? { ...termState.savedCursor }
        : undefined,
    };
  }
  termState.lines = [[]];
  termState.cursor = { row: 0, col: 0 };
}

function leaveAltScreen(restoreCursor: boolean) {
  const main = termState.mainScreen;
  if (!main) {
    termState.lines = [[]];
    termState.cursor = { row: 0, col: 0 };
    return;
  }
  termState.lines = main.lines;
  termState.cursor = { ...main.cursor };
  termState.style = { ...main.style };
  termState.savedCursor = main.savedCursor
    ? { ...main.savedCursor }
    : undefined;
  termState.mainScreen = null;
  if (restoreCursor && termState.savedCursor) restoreTermCursor();
}

function resetTermScreen() {
  termState.lines = [[]];
  termState.cursor = { row: 0, col: 0 };
  termState.style = { fg: termDefaultFg(), bg: "", bold: false };
  termState.savedCursor = undefined;
  termState.mainScreen = null;
  termState.pending = "";
}

function eraseTermRange(row: number, start: number, end: number) {
  ensureRow(row);
  const line = termState.lines[row];
  for (let c = Math.max(0, start); c < end && c < line.length; c++)
    line[c] = termBlankCell();
}

function handleCsi(raw: string, final: string) {
  let priv = "";
  let body = raw;
  if (body && "?<=>!".includes(body[0])) {
    priv = body[0];
    body = body.slice(1);
  }
  // Drop intermediate bytes such as spaces in "CSI 1 q".
  body = body.replace(/[^\d;:-]/g, "");
  const parts = body === "" ? [] : body.split(";");
  const nums = parts.map((s) => {
    const m = s.match(/^-?\d+/);
    return m ? parseInt(m[0], 10) : 0;
  });
  const num = (idx: number, def: number) => {
    const v = nums[idx];
    return v === undefined || v === 0 ? def : v;
  };
  const at = (idx: number) => nums[idx] ?? 0;

  if (priv === "?") {
    if (final === "h" || final === "l") {
      const on = final === "h";
      for (const m of nums) {
        if (m === 1049) {
          if (on) enterAltScreen(true);
          else leaveAltScreen(true);
        } else if (m === 1047 || m === 47) {
          if (on) enterAltScreen(false);
          else leaveAltScreen(false);
        } else if (m === 1048) {
          if (on) saveTermCursor();
          else restoreTermCursor();
        }
      }
    }
    return;
  }
  if (priv !== "") return;

  if (final === "m") {
    handleSGR(raw);
    return;
  }

  const r = termState.cursor.row;
  const c = termState.cursor.col;
  switch (final) {
    case "J": {
      const n = at(0);
      if (n === 2 || n === 3) {
        termState.lines = [[]];
        termState.cursor = { row: 0, col: 0 };
      } else if (n === 1) {
        for (let rr = 0; rr < r; rr++) termState.lines[rr] = [];
        ensureRow(r);
        const line = termState.lines[r];
        for (let cc = 0; cc <= c && cc < line.length; cc++)
          line[cc] = termBlankCell();
      } else {
        ensureRow(r);
        const line = termState.lines[r];
        for (let cc = c; cc < line.length; cc++) line[cc] = termBlankCell();
        for (let rr = r + 1; rr < termState.lines.length; rr++)
          termState.lines[rr] = [];
      }
      return;
    }
    case "K": {
      const n = at(0);
      ensureRow(r);
      const line = termState.lines[r];
      if (n === 0) eraseTermRange(r, c, line.length);
      else if (n === 1) eraseTermRange(r, 0, c + 1);
      else termState.lines[r] = [];
      return;
    }
    case "H":
    case "f": {
      const row = Math.max(0, num(0, 1) - 1);
      const col = Math.max(0, num(1, 1) - 1);
      termState.cursor = { row, col };
      ensureRow(row);
      return;
    }
    case "A": {
      termState.cursor.row = Math.max(0, r - num(0, 1));
      ensureRow(termState.cursor.row);
      return;
    }
    case "B": {
      termState.cursor.row = r + num(0, 1);
      ensureRow(termState.cursor.row);
      return;
    }
    case "C": {
      termState.cursor.col = c + num(0, 1);
      return;
    }
    case "D": {
      termState.cursor.col = Math.max(0, c - num(0, 1));
      return;
    }
    case "E": {
      termState.cursor.row = r + num(0, 1);
      termState.cursor.col = 0;
      ensureRow(termState.cursor.row);
      return;
    }
    case "F": {
      termState.cursor.row = Math.max(0, r - num(0, 1));
      termState.cursor.col = 0;
      ensureRow(termState.cursor.row);
      return;
    }
    case "G":
    case "`": {
      termState.cursor.col = Math.max(0, num(0, 1) - 1);
      return;
    }
    case "d": {
      const row = Math.max(0, num(0, 1) - 1);
      termState.cursor.row = row;
      ensureRow(row);
      return;
    }
    case "a": {
      termState.cursor.col = c + num(0, 1);
      return;
    }
    case "e": {
      termState.cursor.row = r + num(0, 1);
      ensureRow(termState.cursor.row);
      return;
    }
    case "I": {
      termState.cursor.col = c + num(0, 1) * TERM_TAB_WIDTH;
      return;
    }
    case "Z": {
      termState.cursor.col = Math.max(0, c - num(0, 1) * TERM_TAB_WIDTH);
      return;
    }
    case "X": {
      const n = num(0, 1);
      ensureRow(r);
      ensureCol(r, c + n - 1);
      eraseTermRange(r, c, c + n);
      return;
    }
    case "P": {
      const n = num(0, 1);
      ensureRow(r);
      const line = termState.lines[r];
      if (c < line.length) line.splice(c, n);
      return;
    }
    case "@": {
      const n = num(0, 1);
      ensureRow(r);
      ensureCol(r, c);
      termState.lines[r].splice(
        c,
        0,
        ...Array.from({ length: n }, () => termBlankCell()),
      );
      return;
    }
    case "L": {
      const n = num(0, 1);
      ensureRow(r);
      const blanks = Array.from({ length: n }, () => [] as Cell[]);
      termState.lines.splice(r, 0, ...blanks);
      return;
    }
    case "M": {
      const n = num(0, 1);
      ensureRow(r);
      termState.lines.splice(r, n);
      ensureRow(r);
      return;
    }
    case "S": {
      const n = num(0, 1);
      for (let k = 0; k < n; k++) {
        termState.lines.shift();
        termState.lines.push([]);
      }
      if (termState.lines.length === 0) termState.lines = [[]];
      return;
    }
    case "T": {
      const n = num(0, 1);
      const keep = termState.lines.length;
      for (let k = 0; k < n; k++) termState.lines.unshift([]);
      if (keep > 0) termState.lines.length = keep;
      else termState.lines = [[]];
      return;
    }
    case "s": {
      saveTermCursor();
      return;
    }
    case "u": {
      restoreTermCursor();
      return;
    }
    case "r":
      // Scroll regions are not needed for this DOM terminal.
      return;
    default:
      return;
  }
}

function processOutput(data: string) {
  const chars = Array.from((termState.pending || "") + data);
  termState.pending = "";
  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];
    if (ch === "\u001b") {
      if (i + 1 >= chars.length) {
        termState.pending = chars.slice(i).join("");
        break;
      }
      const next = chars[i + 1];
      if (next === "[") {
        let j = i + 2;
        let raw = "";
        while (j < chars.length) {
          const code = chars[j].charCodeAt(0);
          if (code >= 0x40 && code <= 0x7e) break;
          raw += chars[j];
          j++;
        }
        if (j >= chars.length) {
          termState.pending = chars.slice(i).join("");
          break;
        }
        handleCsi(raw, chars[j]);
        i = j + 1;
        continue;
      }
      if (next === "]") {
        let j = i + 2;
        let found = false;
        while (j < chars.length) {
          if (chars[j] === "\u0007") {
            j++;
            found = true;
            break;
          }
          if (
            chars[j] === "\u001b" &&
            j + 1 < chars.length &&
            chars[j + 1] === "\\"
          ) {
            j += 2;
            found = true;
            break;
          }
          j++;
        }
        if (!found) {
          termState.pending = chars.slice(i).join("");
          break;
        }
        i = j;
        continue;
      }
      if ("PX^_".includes(next)) {
        let j = i + 2;
        let found = false;
        while (j < chars.length) {
          if (chars[j] === "\u0007") {
            j++;
            found = true;
            break;
          }
          if (
            chars[j] === "\u001b" &&
            j + 1 < chars.length &&
            chars[j + 1] === "\\"
          ) {
            j += 2;
            found = true;
            break;
          }
          j++;
        }
        if (!found) {
          termState.pending = chars.slice(i).join("");
          break;
        }
        i = j;
        continue;
      }
      if ("()*+#%".includes(next)) {
        if (i + 2 >= chars.length) {
          termState.pending = chars.slice(i).join("");
          break;
        }
        i += 3;
        continue;
      }
      if (next === "7") {
        saveTermCursor();
        i += 2;
        continue;
      }
      if (next === "8") {
        restoreTermCursor();
        i += 2;
        continue;
      }
      if (next === "c") {
        resetTermScreen();
        i += 2;
        continue;
      }
      if (next === "D") {
        termState.cursor.row++;
        ensureRow(termState.cursor.row);
        i += 2;
        continue;
      }
      if (next === "E") {
        termState.cursor.row++;
        termState.cursor.col = 0;
        ensureRow(termState.cursor.row);
        i += 2;
        continue;
      }
      if (next === "M") {
        termState.cursor.row = Math.max(0, termState.cursor.row - 1);
        ensureRow(termState.cursor.row);
        i += 2;
        continue;
      }
      i += 2;
      continue;
    }
    if (ch === "\r") {
      termState.cursor.col = 0;
      ensureRow(termState.cursor.row);
      i++;
      continue;
    }
    if (ch === "\n") {
      termState.cursor.row++;
      termState.cursor.col = 0;
      ensureRow(termState.cursor.row);
      i++;
      continue;
    }
    if (ch === "\b") {
      if (termState.cursor.col > 0) termState.cursor.col--;
      i++;
      continue;
    }
    if (ch === "\t") {
      termState.cursor.col =
        Math.floor(termState.cursor.col / TERM_TAB_WIDTH + 1) * TERM_TAB_WIDTH;
      i++;
      continue;
    }
    if (ch === "\u0007") {
      if (termSettings.bell) {
        try {
          const ctx = new (window as any).AudioContext();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.frequency.value = 880;
          gain.gain.value = 0.05;
          osc.start();
          osc.stop(ctx.currentTime + 0.08);
        } catch {}
      }
      i++;
      continue;
    }
    const code = ch.codePointAt(0) || 0;
    if (code < 0x20 || code === 0x7f) {
      i++;
      continue;
    }
    // printable
    ensureRow(termState.cursor.row);
    ensureCol(termState.cursor.row, termState.cursor.col);
    const line = termState.lines[termState.cursor.row];
    line[termState.cursor.col] = {
      ch,
      fg: termState.style.fg,
      bg: termState.style.bg,
      bold: termState.style.bold,
    };
    termState.cursor.col++;
    i++;
  }
  if (termState.pending && termState.pending.length > 4096)
    termState.pending = "";
  if (
    termSettings.scrollback > 0 &&
    termState.lines.length > termSettings.scrollback
  ) {
    const excess = termState.lines.length - termSettings.scrollback;
    termState.lines.splice(0, excess);
    termState.cursor.row = Math.max(0, termState.cursor.row - excess);
  }
  renderTerminal();
}

function isTermClusterContinuation(ch: string): boolean {
  return /[\p{M}\u200B-\u200D\uFE00-\uFE0F]/u.test(ch);
}

function isTermClusterJoiner(ch: string): boolean {
  return ch === "\u1039" || ch === "\u200D";
}

function renderTerminal() {
  if (!termOutput) return;
  termOutput.innerHTML = "";
  for (const line of termState.lines) {
    const div = document.createElement("div");
    div.className = "term-line";
    let run = "";
    let curStyle: { fg: string; bg: string; bold: boolean } | null = null;
    let prevCh = "";
    const flush = () => {
      if (run === "") {
        curStyle = null;
        return;
      }
      const span = document.createElement("span");
      if (curStyle) {
        span.style.color = curStyle.fg;
        if (curStyle.bg) span.style.backgroundColor = curStyle.bg;
        if (curStyle.bold) span.style.fontWeight = "bold";
      }
      span.textContent = run;
      div.appendChild(span);
      run = "";
    };
    for (const cell of line) {
      const ch = cell.ch === "" ? " " : cell.ch;
      const cs = { fg: cell.fg, bg: cell.bg, bold: cell.bold };
      // Keep a base character and its marks in the same text node.
      // A style change must not split a Myanmar syllable cluster.
      const keepCluster =
        run !== "" &&
        (isTermClusterContinuation(ch) || isTermClusterJoiner(prevCh));
      if (
        !keepCluster &&
        (!curStyle ||
          curStyle.fg !== cs.fg ||
          curStyle.bg !== cs.bg ||
          curStyle.bold !== cs.bold)
      ) {
        flush();
        curStyle = cs;
      }
      if (!curStyle) curStyle = cs;
      run += ch;
      prevCh = ch;
    }
    flush();
    if (div.childNodes.length === 0) div.innerHTML = "&nbsp;";
    termOutput.appendChild(div);
  }
  fitTerminalCanvas();
  termOutput.scrollTop = termOutput.scrollHeight;
}
// Recolor the default terminal text when the theme changes
function syncTerminalTheme() {
  const newFg = termDefaultFg();
  if (termState.style.fg === oldTermFg) {
    termState.style.fg = newFg;
    for (const line of termState.lines) {
      for (const cell of line) {
        if (cell.fg === oldTermFg) cell.fg = newFg;
      }
    }
    renderTerminal();
  }
  oldTermFg = newFg;
}

let selectedShell: string | null = null;

// Control keys that can be typed or clicked in the terminal.
const TERM_KEYS = [
  { label: "^C", ctrl: "c", data: "\u0003", title: "Interrupt (Ctrl+C)" },
  { label: "^D", ctrl: "d", data: "\u0004", title: "End of input (Ctrl+D)" },
  {
    label: "^Z",
    ctrl: "z",
    data: "\u001a",
    title: "Suspend, or end of input on Windows (Ctrl+Z)",
  },
  { label: "^L", ctrl: "l", data: "\u000c", title: "Clear screen (Ctrl+L)" },
  { label: "Esc", ctrl: "", data: "\u001b", title: "Escape" },
];

const TERM_BUILTINS: Record<TerminalShellKind, string[]> = {
  pwsh: [
    "Get-ChildItem",
    "Get-Content",
    "Set-Location",
    "Get-Location",
    "Get-Process",
    "Get-Command",
    "Copy-Item",
    "Move-Item",
    "Remove-Item",
    "New-Item",
    "Test-Path",
    "Select-String",
    "Invoke-WebRequest",
    "Start-Process",
    "Write-Output",
    "Get-Help",
    "Clear-Host",
    "git status",
    "git add",
    "git commit",
    "git push",
    "git pull",
    "npm install",
    "npm run",
    "cargo build",
    "cargo run",
    "akk run",
    "akk build",
  ],
  powershell: [
    "Get-ChildItem",
    "Get-Content",
    "Set-Location",
    "Get-Location",
    "Get-Process",
    "Get-Command",
    "Copy-Item",
    "Move-Item",
    "Remove-Item",
    "New-Item",
    "Test-Path",
    "Select-String",
    "Invoke-WebRequest",
    "Start-Process",
    "Write-Output",
    "Get-Help",
    "Clear-Host",
    "git status",
    "git add",
    "git commit",
    "git push",
    "git pull",
    "npm install",
    "npm run",
    "cargo build",
    "cargo run",
    "akk run",
    "akk build",
  ],
  cmd: [
    "dir",
    "cd",
    "cls",
    "copy",
    "move",
    "del",
    "mkdir",
    "rmdir",
    "type",
    "echo",
    "set",
    "where",
    "tasklist",
    "taskkill",
    "ipconfig",
    "ping",
    "netstat",
    "chcp",
    "start",
    "call",
    "git status",
    "git add",
    "git commit",
    "git push",
    "git pull",
    "npm install",
    "npm run",
    "cargo build",
    "cargo run",
    "akk run",
    "akk build",
  ],
  bash: [
    "ls",
    "cd",
    "pwd",
    "cat",
    "grep",
    "find",
    "chmod",
    "chown",
    "cp",
    "mv",
    "rm",
    "mkdir",
    "rmdir",
    "touch",
    "echo",
    "export",
    "source",
    "alias",
    "git status",
    "git add",
    "git commit",
    "git push",
    "git pull",
    "npm install",
    "npm run",
    "cargo build",
    "cargo run",
    "akk run",
    "akk build",
  ],
  zsh: [
    "ls",
    "cd",
    "pwd",
    "cat",
    "grep",
    "find",
    "chmod",
    "chown",
    "cp",
    "mv",
    "rm",
    "mkdir",
    "rmdir",
    "touch",
    "echo",
    "export",
    "source",
    "alias",
    "autoload",
    "compinit",
    "git status",
    "git add",
    "git commit",
    "git push",
    "git pull",
    "npm install",
    "npm run",
    "cargo build",
    "cargo run",
    "akk run",
    "akk build",
  ],
  fish: [
    "ls",
    "cd",
    "pwd",
    "cat",
    "grep",
    "find",
    "chmod",
    "cp",
    "mv",
    "rm",
    "mkdir",
    "rmdir",
    "touch",
    "echo",
    "set",
    "source",
    "functions",
    "abbr",
    "git status",
    "git add",
    "git commit",
    "git push",
    "git pull",
    "npm install",
    "npm run",
    "cargo build",
    "cargo run",
    "akk run",
    "akk build",
  ],
  sh: [
    "ls",
    "cd",
    "pwd",
    "cat",
    "grep",
    "find",
    "chmod",
    "cp",
    "mv",
    "rm",
    "mkdir",
    "rmdir",
    "touch",
    "echo",
    "export",
    "source",
    "read",
    "test",
    "printf",
    "sed",
    "awk",
    "git status",
    "git add",
    "git commit",
    "git push",
    "git pull",
    "akk run",
    "akk build",
  ],
};

function detectTerminalShellKind(name: string): TerminalShellKind {
  const n =
    name
      .toLowerCase()
      .replace(/\\/g, "/")
      .split("/")
      .pop() || name.toLowerCase();
  if (n.includes("pwsh")) return "pwsh";
  if (n.includes("powershell")) return "powershell";
  if (n.includes("cmd")) return "cmd";
  if (n.includes("zsh")) return "zsh";
  if (n.includes("fish")) return "fish";
  if (n.includes("bash")) return "bash";
  return "sh";
}

function quoteTerminalPath(kind: TerminalShellKind, path: string): string {
  if (!/[\s'"]/.test(path)) return path;
  if (kind === "pwsh" || kind === "powershell")
    return "'" + path.replace(/'/g, "''") + "'";
  if (kind === "cmd") return '"' + path.replace(/"/g, '""') + '"';
  if (kind === "fish")
    return "'" + path.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";
  return "'" + path.replace(/'/g, "'\\''") + "'";
}

function normalizeTermPath(p: string): string {
  let s = p.trim().replace(/^["']|["']$/g, "");
  s = s.replace(/\\/g, "/");
  const drive = /^[A-Za-z]:/.test(s) ? s.slice(0, 2) : "";
  if (drive) s = s.slice(2);
  const absolute = s.startsWith("/");
  const parts: string[] = [];
  for (const part of s.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (parts.length) parts.pop();
      continue;
    }
    parts.push(part);
  }
  if (drive) return drive + "/" + parts.join("/");
  const out = (absolute ? "/" : "") + parts.join("/");
  return out || (absolute ? "/" : "");
}

function resolveTermPath(cwd: string | null, arg: string): string | null {
  let p = arg.trim();
  if (
    (p.startsWith('"') && p.endsWith('"')) ||
    (p.startsWith("'") && p.endsWith("'"))
  )
    p = p.slice(1, -1);
  if (!p || p === "-" || p.startsWith("~")) return null;
  if (/^[A-Za-z]:[\\/]/.test(p) || p.startsWith("/") || p.startsWith("\\\\"))
    return normalizeTermPath(p);
  if (!cwd) return null;
  return normalizeTermPath(cwd.replace(/[\\/]+$/, "") + "/" + p);
}

function trackTerminalCd(sess: TermSession, command: string) {
  const trimmed = command.trim();
  if (!trimmed) return;
  let m: RegExpMatchArray | null = null;
  if (sess.shellKind === "cmd")
    m = trimmed.match(/^(?:cd|chdir)(?:\s+\/d)?(?:\s+(.*))?$/i);
  else if (sess.shellKind === "pwsh" || sess.shellKind === "powershell")
    m = trimmed.match(/^(?:cd|sl|set-location)(?:\s+(.*))?$/i);
  else m = trimmed.match(/^cd(?:\s+(.*))?$/);
  if (!m) return;
  let arg = (m[1] || "").trim();
  if (!arg) {
    if (sess.shellKind === "cmd") return;
    sess.cwd = null;
    return;
  }
  if (sess.shellKind === "pwsh" || sess.shellKind === "powershell") {
    arg = arg.replace(/^-(?:path|literalpath)\s+/i, "").trim();
    if (!arg) return;
  }
  if (/[;&|]/.test(arg) && !/^["'].*[;&|].*["']$/.test(arg)) return;
  sess.cwd = resolveTermPath(sess.cwd, arg);
}

interface TermDirEntry {
  name: string;
  isDirectory: boolean;
}
async function readTermDirectory(dir: string): Promise<TermDirEntry[]> {
  try {
    const entries = await readDir(dir);
    return (entries as any[])
      .filter((e) => e && typeof e.name === "string")
      .map((e) => ({ name: e.name, isDirectory: !!e.isDirectory }));
  } catch {
    return [];
  }
}

function closeTerminalSuggestions(sess: TermSession) {
  sess.suggestionItems = [];
  sess.suggestionIndex = 0;
  sess.suggestionSelectedByArrow = false;
  sess.suggestions.style.display = "none";
  sess.suggestions.innerHTML = "";
}

function terminalSuggestionsOpen(sess: TermSession): boolean {
  return (
    sess.suggestionItems.length > 0 &&
    sess.suggestions.style.display !== "none"
  );
}

function renderTerminalSuggestions(sess: TermSession) {
  const box = sess.suggestions;
  box.innerHTML = "";
  if (!termSettings.suggestions || sess.suggestionItems.length === 0) {
    box.style.display = "none";
    return;
  }
  box.style.display = "block";
  if (sess.suggestionIndex >= sess.suggestionItems.length)
    sess.suggestionIndex = 0;
  sess.suggestionItems.forEach((item, idx) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className =
      "term-suggestion" + (idx === sess.suggestionIndex ? " active" : "");
    row.title = item.kind;
    row.textContent = item.value;
    row.addEventListener("mousedown", (e) => e.preventDefault());
    row.addEventListener("click", () => {
      acceptTerminalSuggestionSafe(sess, item);
      try {
        sess.input.focus();
      } catch {}
    });
    box.appendChild(row);
  });
  const active = box.children[sess.suggestionIndex] as HTMLElement | undefined;
  if (active) active.scrollIntoView({ block: "nearest" });
}

async function buildTerminalSuggestions(sess: TermSession) {
  const seq = ++sess.suggestionSeq;
  const raw = sess.input.value;
  if (!termSettings.suggestions || !raw.trim()) {
    closeTerminalSuggestions(sess);
    return;
  }
  const items: TermSuggestionItem[] = [];
  const seen = new Set<string>();
  const add = (
    value: string,
    insert: string,
    kind: TermSuggestionItem["kind"],
  ) => {
    const key = kind + ":" + insert;
    if (seen.has(key)) return;
    seen.add(key);
    items.push({ value, insert, kind });
  };
  const whole = raw.trim();
  const wholeLower = whole.toLowerCase();
  for (const sug of termCustomSuggestions) {
    if (sug.shell !== "all" && sug.shell !== sess.shellKind) continue;
    if (sug.command.toLowerCase().startsWith(wholeLower))
      add(sug.command, sug.command, "user");
  }
  for (const h of sess.history) {
    if (h.toLowerCase().startsWith(wholeLower)) add(h, h, "history");
  }
  for (const b of TERM_BUILTINS[sess.shellKind] || []) {
    if (b.toLowerCase().startsWith(wholeLower)) add(b, b, "builtin");
  }
  const tokenMatch = raw.match(/(\S*)$/);
  const token = (tokenMatch ? tokenMatch[1] : "").replace(/^["']|["']$/g, "");
  if (sess.cwd) {
    let dir = sess.cwd;
    let dirPrefix = "";
    let base = token;
    const sepIdx = Math.max(token.lastIndexOf("/"), token.lastIndexOf("\\"));
    if (sepIdx >= 0) {
      dirPrefix = token.slice(0, sepIdx + 1);
      base = token.slice(sepIdx + 1);
      const sub = resolveTermPath(sess.cwd, dirPrefix || ".");
      if (sub) dir = sub;
    }
    const entries = await readTermDirectory(dir);
    const baseLower = base.toLowerCase();
    for (const e of entries) {
      if (!e.name.toLowerCase().startsWith(baseLower)) continue;
      const rel = dirPrefix + e.name;
      const quoted = quoteTerminalPath(sess.shellKind, rel);
      add(quoted, quoted, "file");
    }
  }
  if (seq !== sess.suggestionSeq) return;
  sess.suggestionItems = items.slice(0, 12);
  sess.suggestionIndex = 0;
  sess.suggestionSelectedByArrow = false;
  renderTerminalSuggestions(sess);
}

function scheduleTerminalSuggestions(sess: TermSession) {
  if (sess.suggestionTimer !== null) clearTimeout(sess.suggestionTimer);
  sess.suggestionTimer = window.setTimeout(() => {
    sess.suggestionTimer = null;
    void buildTerminalSuggestions(sess);
  }, 80);
}

function applyTerminalSuggestionValue(
  sess: TermSession,
  item: TermSuggestionItem,
  baseValue?: string,
) {
  const current = baseValue ?? sess.input.value;
  let next: string;
  if (item.kind === "file") {
    const m = current.match(/(\S*)$/);
    const token = m ? m[1] : "";
    const prefix = current.slice(0, current.length - token.length);
    next = prefix + item.insert;
  } else {
    next = item.insert;
  }
  sess.input.value = next;
  const end = next.length;
  try {
    sess.input.setSelectionRange(end, end);
  } catch {}
  sess.composing = false;
  sess.compositionBase = null;
  sess.pendingAccept = null;
  sess.pendingAcceptBase = null;
  if (sess.suggestionTimer !== null) {
    clearTimeout(sess.suggestionTimer);
    sess.suggestionTimer = null;
  }
  sess.suggestionSeq++;
  closeTerminalSuggestions(sess);
}

function acceptTerminalSuggestionSafe(
  sess: TermSession,
  item: TermSuggestionItem,
  baseValue?: string,
) {
  if (sess.composing) {
    const base = sess.compositionBase ?? sess.input.value;
    sess.pendingAccept = item;
    sess.pendingAcceptBase = baseValue ?? base;
    try {
      sess.input.blur();
    } catch {}
    window.setTimeout(() => {
      if (sess.pendingAccept !== item) return;
      const b = sess.pendingAcceptBase ?? base;
      sess.pendingAccept = null;
      sess.pendingAcceptBase = null;
      sess.composing = false;
      sess.compositionBase = null;
      applyTerminalSuggestionValue(sess, item, b);
      try {
        sess.input.focus();
      } catch {}
    }, 0);
    return;
  }
  applyTerminalSuggestionValue(sess, item, baseValue);
}

function moveTerminalSuggestion(sess: TermSession, delta: number) {
  const n = sess.suggestionItems.length;
  if (!n) return;
  sess.suggestionIndex = (sess.suggestionIndex + delta + n) % n;
  sess.suggestionSelectedByArrow = true;
  renderTerminalSuggestions(sess);
}

function termErasePushedLine(sess: TermSession) {
  if (!sess.pushed) return Promise.resolve();
  const n = Array.from(sess.pushedLine).length;
  sess.pushed = false;
  sess.pushedLine = "";
  if (n <= 0) return Promise.resolve();
  return invoke("pty_write", {
    id: sess.id,
    data: "\b \b".repeat(n),
  }).catch(() => {});
}

function finishTabCompletion(sess: TermSession) {
  if (sess.completionTimer !== null) {
    clearTimeout(sess.completionTimer);
    sess.completionTimer = null;
  }
  if (!sess.completing) return;
  sess.completing = false;
  const start = sess.completionStart;
  sess.completionStart = null;
  if (!start) return;
  const state = sess.state;
  const row = start.row;
  const first = state.lines[row] || [];
  let text = first
    .slice(start.col)
    .map((cell) => cell.ch || " ")
    .join("");
  const lastRow = Math.max(row, state.cursor.row);
  for (let r = row + 1; r <= lastRow; r++) {
    const line = state.lines[r] || [];
    text += "\n" + line.map((cell) => cell.ch || " ").join("");
  }
  text = text.replace(/[ \t]+$/g, "");
  if (text) {
    sess.input.value = text;
    const end = text.length;
    try {
      sess.input.setSelectionRange(end, end);
    } catch {}
  }
  sess.pushed = true;
  sess.pushedLine = sess.input.value;
}

async function requestTabCompletion(sess: TermSession) {
  if (sess.completing) return;
  const oldLength = sess.pushed
    ? Array.from(sess.pushedLine).length
    : 0;
  sess.completionStart = {
    row: sess.state.cursor.row,
    col: Math.max(0, sess.state.cursor.col - oldLength),
  };
  sess.completing = true;
  if (sess.pushed) await termErasePushedLine(sess);
  const typed = sess.input.value;
  try {
    await invoke("pty_write", { id: sess.id, data: typed + "\t" });
  } catch {
    sess.completing = false;
    sess.completionStart = null;
    return;
  }
  sess.completionTimer = window.setTimeout(
    () => finishTabCompletion(sess),
    400,
  );
}

function sendTermKey(sess: TermSession, key: (typeof TERM_KEYS)[number]) {
  closeTerminalSuggestions(sess);
  if (key.label === "^C") {
    sess.pushed = false;
    sess.pushedLine = "";
    sess.composing = false;
    sess.compositionBase = null;
    void invoke("pty_write", { id: sess.id, data: key.data });
    sess.input.value = "";
    return;
  }
  if (key.label === "Esc") {
    const had = sess.pushed;
    const oldLine = sess.pushedLine;
    sess.pushed = false;
    sess.pushedLine = "";
    sess.composing = false;
    sess.compositionBase = null;
    sess.input.value = "";
    if (had) {
      const n = Array.from(oldLine).length;
      void (async () => {
        if (n > 0)
          await invoke("pty_write", {
            id: sess.id,
            data: "\b \b".repeat(n),
          });
        await invoke("pty_write", { id: sess.id, data: key.data });
      })().catch(() => {});
    } else {
      void invoke("pty_write", { id: sess.id, data: key.data });
    }
    return;
  }
  void invoke("pty_write", { id: sess.id, data: key.data });
}

function terminalHistoryMatches(sess: TermSession): string[] {
  const q = sess.historyQuery.value.trim().toLowerCase();
  const out: string[] = [];
  for (const cmd of sess.history) {
    if (!cmd.trim()) continue;
    if (!q || cmd.toLowerCase().includes(q)) out.push(cmd);
  }
  return out;
}

function updateTerminalHistorySearch(sess: TermSession, resetPos = false) {
  const matches = terminalHistoryMatches(sess);
  if (resetPos) sess.historyMatchPos = 0;
  if (matches.length === 0) {
    sess.historyMatchPos = 0;
    sess.historyPreview.textContent = tr("No matching command");
    sess.historyPreview.classList.add("empty");
    return;
  }
  sess.historyMatchPos = Math.max(
    0,
    Math.min(matches.length - 1, sess.historyMatchPos),
  );
  sess.historyPreview.classList.remove("empty");
  sess.historyPreview.textContent = matches[sess.historyMatchPos];
}

function cycleTerminalHistorySearch(sess: TermSession, step: number) {
  const matches = terminalHistoryMatches(sess);
  if (matches.length === 0) {
    updateTerminalHistorySearch(sess);
    return;
  }
  sess.historyMatchPos = Math.max(
    0,
    Math.min(matches.length - 1, sess.historyMatchPos + step),
  );
  updateTerminalHistorySearch(sess);
}

function openTerminalHistorySearch(sess: TermSession) {
  closeTerminalSuggestions(sess);
  sess.historyOpen = true;
  sess.historySearchBox.style.display = "";
  sess.historyQuery.value = sess.input.value.trim();
  sess.historyMatchPos = 0;
  updateTerminalHistorySearch(sess, true);
  sess.historyQuery.focus();
  sess.historyQuery.select();
}

function closeTerminalHistorySearch(sess: TermSession, focusInput = true) {
  if (!sess.historyOpen) return;
  sess.historyOpen = false;
  sess.historySearchBox.style.display = "none";
  if (focusInput) sess.input.focus();
}

function acceptTerminalHistorySearch(sess: TermSession) {
  const matches = terminalHistoryMatches(sess);
  const match = matches[sess.historyMatchPos];
  if (match !== undefined) {
    sess.input.value = match;
    sess.histIdx = -1;
    sess.input.setSelectionRange(match.length, match.length);
  }
  closeTerminalHistorySearch(sess);
}

// Every terminal has its own input box, so each one needs its own key handler.
function handleTerminalKey(sess: TermSession, e: KeyboardEvent) {
  const input = sess.input;
  if (sess.composing || e.isComposing) {
    if (
      e.key === "Enter" ||
      e.key === "Escape" ||
      e.key === "ArrowUp" ||
      e.key === "ArrowDown"
    )
      return;
    if (e.key === "Tab") {
      e.preventDefault();
      if (terminalSuggestionsOpen(sess)) {
        const item =
          sess.suggestionItems[sess.suggestionIndex] ||
          sess.suggestionItems[0];
        if (item) acceptTerminalSuggestionSafe(sess, item);
      }
      return;
    }
  }
  if (
    (e.ctrlKey || e.metaKey) &&
    !e.altKey &&
    !e.shiftKey &&
    e.code === "KeyR"
  ) {
    e.preventDefault();
    e.stopPropagation();
    openTerminalHistorySearch(sess);
    return;
  }
  if (e.key === "Enter") {
    e.preventDefault();
    if (sess.completing) return;
    let val = input.value;
    if (terminalSuggestionsOpen(sess) && sess.suggestionSelectedByArrow) {
      const item =
        sess.suggestionItems[sess.suggestionIndex] || sess.suggestionItems[0];
      if (item) {
        applyTerminalSuggestionValue(sess, item);
        val = input.value;
      }
    }
    closeTerminalSuggestions(sess);
    trackTerminalCd(sess, val);
    sess.history.unshift(val);
    sess.histIdx = -1;
    const wasPushed = sess.pushed;
    const oldLine = sess.pushedLine;
    sess.pushed = false;
    sess.pushedLine = "";
    void (async () => {
      if (wasPushed && val === oldLine) {
        await invoke("pty_write", { id: sess.id, data: "\r" });
      } else if (wasPushed) {
        const n = Array.from(oldLine).length;
        if (n > 0)
          await invoke("pty_write", {
            id: sess.id,
            data: "\b \b".repeat(n),
          });
        await invoke("pty_write", { id: sess.id, data: val + "\r" });
      } else {
        await invoke("pty_write", { id: sess.id, data: val + "\r" });
      }
    })().catch(() => {});
    input.value = "";
    const cmd = val.trim().toLowerCase();
    if (cmd === "exit") {
      sess.running = false;
      terminalRunning = false;
      setTimeout(() => setTerminalVisible(false), 300);
    }
    if (cmd === "clear" || cmd === "cls") {
      clearSuppressUntil = Date.now() + 500;
      sess.state.lines = [[]];
      sess.state.cursor = { row: 0, col: 0 };
      sess.state.pending = "";
      termState = sess.state;
      renderTerminal();
      fitTerminalCanvas();
      sess.output.scrollTop = 0;
    }
  } else if (e.key === "Tab") {
    e.preventDefault();
    if (terminalSuggestionsOpen(sess)) {
      const item =
        sess.suggestionItems[sess.suggestionIndex] ||
        sess.suggestionItems[0];
      if (item) {
        acceptTerminalSuggestionSafe(sess, item);
        return;
      }
    }
    void requestTabCompletion(sess);
  } else if (e.key === "Escape" && terminalSuggestionsOpen(sess)) {
    e.preventDefault();
    e.stopPropagation();
    closeTerminalSuggestions(sess);
  } else if (e.key === "Escape" || (e.ctrlKey && !e.altKey && !e.shiftKey)) {
    // e.code keeps the shortcuts working while a Myanmar keyboard is active.
    const letter = e.code.startsWith("Key")
      ? e.code.slice(3).toLowerCase()
      : "";
    const key = TERM_KEYS.find((k) =>
      e.key === "Escape" ? k.label === "Esc" : k.ctrl === letter,
    );
    if (!key) return;
    // Leave Ctrl+C as Copy when text is selected.
    const selected =
      input.selectionStart !== input.selectionEnd ||
      !!window.getSelection()?.toString();
    if (key.ctrl === "c" && selected) return;
    sendTermKey(sess, key);
    e.preventDefault();
    e.stopPropagation();
  } else if (e.key === "ArrowUp") {
    if (terminalSuggestionsOpen(sess)) {
      e.preventDefault();
      moveTerminalSuggestion(sess, -1);
      return;
    }
    if (sess.history.length === 0) return;
    if (sess.histIdx < sess.history.length - 1) sess.histIdx++;
    input.value = sess.history[sess.histIdx] || "";
    e.preventDefault();
  } else if (e.key === "ArrowDown") {
    if (terminalSuggestionsOpen(sess)) {
      e.preventDefault();
      moveTerminalSuggestion(sess, 1);
      return;
    }
    if (sess.histIdx > 0) {
      sess.histIdx--;
      input.value = sess.history[sess.histIdx] || "";
    } else {
      sess.histIdx = -1;
      input.value = "";
    }
    e.preventDefault();
  }
}

function createTerminalSession() {
  const host = document.getElementById("terminal-host");
  if (!host) return null;
  const container = document.createElement("div");
  container.className = "term-session";
  container.style.display = "none";
  const output = document.createElement("div");
  output.className = "term-output";
  const inputRow = document.createElement("div");
  inputRow.className = "term-input-row";
  const prompt = document.createElement("span");
  prompt.className = "term-prompt";
  prompt.textContent = "›";
  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = tr("Type a command and press Enter");
  input.autocomplete = "off";
  input.spellcheck = false;
  inputRow.append(prompt, input);
  const keyRow = document.createElement("div");
  keyRow.style.cssText = "display:flex;gap:6px;padding:4px 12px;flex:none";
  const suggestions = document.createElement("div");
  suggestions.className = "term-suggestions";
  suggestions.style.display = "none";
  const historySearchBox = document.createElement("div");
  historySearchBox.className = "term-history-search";
  historySearchBox.style.display = "none";
  const historyRow = document.createElement("div");
  historyRow.className = "term-history-search-row";
  const historyIcon = document.createElement("span");
  historyIcon.className = "term-history-label";
  historyIcon.textContent = "⌕";
  const historyQuery = document.createElement("input");
  historyQuery.type = "text";
  historyQuery.className = "term-history-input";
  historyQuery.placeholder = tr("Search command history...");
  historyQuery.autocomplete = "off";
  historyQuery.spellcheck = false;
  const historyPreview = document.createElement("div");
  historyPreview.className = "term-history-preview";
  historyRow.append(historyIcon, historyQuery);
  historySearchBox.append(historyRow, historyPreview);
  container.append(output, keyRow, suggestions, historySearchBox, inputRow);
  inputRow.addEventListener("mousedown", (e) => {
    if (e.target !== input) {
      e.preventDefault();
      input.focus();
    }
  });
  host.appendChild(container);
  // Copy selected terminal text on Ctrl/Cmd+C, copy on select if enabled
  output.addEventListener("copy", (e) => {
    const sel = window.getSelection()?.toString() || "";
    if (sel) {
      e.clipboardData?.setData("text/plain", sel);
      e.preventDefault();
    }
  });
  output.addEventListener("mouseup", () => {
    if (!termSettings.copyOnSelect) return;
    const sel = window.getSelection()?.toString() || "";
    if (sel) void navigator.clipboard.writeText(sel).catch(() => {});
  });
  output.addEventListener("selectstart", (e) => e.stopPropagation());
  // Right-click: show context menu with Copy, Paste, Clear
  container.addEventListener("contextmenu", async (e) => {
    const target = e.target as HTMLElement | null;
    if (target && target.tagName === "INPUT") return;
    const sel = window.getSelection()?.toString() || "";
    e.preventDefault();
    showMenu(e as any, [
      {
        label: "Copy",
        fn: () => {
          if (sel) void navigator.clipboard.writeText(sel).catch(() => {});
        },
      },
      {
        label: "Paste",
        fn: async () => {
          try {
            const text = await navigator.clipboard.readText();
            await invoke("pty_write", { id: sess?.id || "main", data: text });
          } catch {}
        },
      },
      {
        label: "Clear Terminal",
        fn: () => {
          sess.state.lines = [[]];
          sess.state.cursor = { row: 0, col: 0 };
          sess.state.pending = "";
          sess.pushed = false;
          sess.pushedLine = "";
          closeTerminalSuggestions(sess);
          if (activeTerminal === sess) {
            termState = sess.state;
            renderTerminal();
          }
        },
      },
    ]);
  });
  const sess: TermSession = {
    id: "Terminal " + nextTerminalNumber(),
    state: {
      lines: [[]],
      cursor: { row: 0, col: 0 },
      style: { fg: termDefaultFg(), bg: "", bold: false },
    },
    output,
    input,
    generation: 0,
    running: false,
    history: [],
    histIdx: -1,
    oldFg: termDefaultFg(),
    container,
    tab: document.createElement("button"),
    pushed: false,
    pushedLine: "",
    completing: false,
    completionTimer: null,
    completionStart: null,
    shellKind: selectedShell ? detectTerminalShellKind(selectedShell) : "sh",
    cwd: null,
    suggestions,
    suggestionItems: [],
    suggestionIndex: 0,
    suggestionSelectedByArrow: false,
    suggestionSeq: 0,
    suggestionTimer: null,
    composing: false,
    compositionBase: null,
    pendingAccept: null,
    pendingAcceptBase: null,
    historySearchBox,
    historyQuery,
    historyPreview,
    historyOpen: false,
    historyMatchPos: 0,
  };
  historyQuery.addEventListener("input", () =>
    updateTerminalHistorySearch(sess, true),
  );
  historyQuery.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      acceptTerminalHistorySearch(sess);
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeTerminalHistorySearch(sess);
    } else if (
      e.key === "ArrowUp" ||
      ((e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        !e.shiftKey &&
        e.code === "KeyR")
    ) {
      e.preventDefault();
      cycleTerminalHistorySearch(sess, 1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      cycleTerminalHistorySearch(sess, -1);
    }
  });
  historyQuery.addEventListener("blur", () => {
    window.setTimeout(() => {
      if (sess.historyOpen && document.activeElement !== historyQuery)
        closeTerminalHistorySearch(sess, false);
    }, 0);
  });
  input.addEventListener("keydown", (e) => handleTerminalKey(sess, e));
  input.addEventListener("input", () => {
    if (sess.composing) return;
    scheduleTerminalSuggestions(sess);
  });
  input.addEventListener("compositionstart", () => {
    sess.composing = true;
    sess.compositionBase = input.value;
  });
  input.addEventListener("compositionend", () => {
    sess.composing = false;
    sess.compositionBase = null;
    if (!sess.pendingAccept) scheduleTerminalSuggestions(sess);
  });
  input.addEventListener("blur", () => {
    window.setTimeout(() => {
      if (document.activeElement !== input) closeTerminalSuggestions(sess);
    }, 0);
  });
  for (const key of TERM_KEYS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tool-btn";
    b.textContent = key.label;
    b.title = key.title;
    b.addEventListener("click", () => {
      sendTermKey(sess, key);
      input.focus();
    });
    keyRow.appendChild(b);
  }
  const tab = sess.tab;
  tab.className = "term-tab" + (activeTerminal ? "" : " active");
  tab.setAttribute("role", "tab");
  tab.title = sess.id;
  const dot = document.createElement("span");
  dot.className = "term-dot";
  const label = document.createElement("span");
  label.className = "term-tab-label";
  label.textContent = sess.id;
  const close = document.createElement("span");
  close.className = "term-tab-close";
  close.textContent = "×";
  close.title = tr("Close terminal");
  close.setAttribute("role", "button");
  close.addEventListener("click", (e) => {
    e.stopPropagation();
    closeTerminalSession(sess);
  });
  tab.append(dot, label, close);
  tab.addEventListener("click", () => switchTerminal(sess));
  const tabBar = document.getElementById("term-tabs");
  if (tabBar) {
    // insert before plus button
    const plus = tabBar.querySelector("#term-new");
    if (plus) tabBar.insertBefore(tab, plus);
    else tabBar.appendChild(tab);
  }
  terminals.push(sess);
  return sess;
}

function switchTerminal(sess: TermSession) {
  if (activeTerminal) {
    closeTerminalSuggestions(activeTerminal);
    closeTerminalHistorySearch(activeTerminal, false);
    activeTerminal.container.style.display = "none";
    activeTerminal.tab.classList.remove("active");
  }
  closeTerminalSuggestions(sess);
  closeTerminalHistorySearch(sess, false);
  activeTerminal = sess;
  termState = sess.state;
  termOutput = sess.output;
  termInput = sess.input;
  termGeneration = sess.generation;
  terminalRunning = sess.running;
  termHistory.length = 0;
  termHistory.push(...sess.history);
  histIdx = sess.histIdx;
  oldTermFg = sess.oldFg;
  sess.container.style.display = "";
  sess.tab.classList.add("active");
  sess.tab.classList.toggle("running", sess.running);
  sess.tab.setAttribute("aria-selected", "true");
  for (const other of terminals) {
    if (other !== sess) {
      other.tab.classList.remove("active");
      other.tab.setAttribute("aria-selected", "false");
    }
  }
  for (const other of terminals)
    other.tab.classList.toggle("running", other.running);
  renderTerminal();
  try {
    sess.input.focus();
  } catch {}
}

async function restartTerminalSession(
  sess: TermSession,
  cwd?: string,
  shell?: string,
) {
  const sh = shell ?? selectedShell;
  try {
    await invoke("pty_kill", { id: sess.id });
  } catch {}
  sess.state.lines = [[]];
  sess.state.cursor = { row: 0, col: 0 };
  sess.state.style.fg = termDefaultFg();
  sess.state.style.bg = "";
  sess.state.pending = "";
  sess.pushed = false;
  sess.pushedLine = "";
  sess.completing = false;
  if (sess.completionTimer !== null) {
    clearTimeout(sess.completionTimer);
    sess.completionTimer = null;
  }
  sess.completionStart = null;
  sess.composing = false;
  sess.compositionBase = null;
  sess.pendingAccept = null;
  sess.pendingAcceptBase = null;
  sess.suggestionSeq++;
  if (sess.suggestionTimer !== null) {
    clearTimeout(sess.suggestionTimer);
    sess.suggestionTimer = null;
  }
  closeTerminalSuggestions(sess);
  sess.cwd = cwd ? normalizeTermPath(cwd) : null;
  if (sh) sess.shellKind = detectTerminalShellKind(sh);
  sess.oldFg = sess.state.style.fg;
  if (activeTerminal === sess) {
    termState = sess.state;
    oldTermFg = sess.oldFg;
    renderTerminal();
  }
  try {
    const info: any = await invoke("pty_spawn", {
      id: sess.id,
      rows: 24,
      cols: 80,
      cwd: cwd || null,
      shell: sh || null,
    });
    if (info && typeof info === "object") {
      sess.generation = info.generation as number;
      if (typeof info.shell === "string" && info.shell)
        sess.shellKind = detectTerminalShellKind(info.shell);
      if (typeof info.cwd === "string" && info.cwd)
        sess.cwd = normalizeTermPath(info.cwd);
    } else {
      sess.generation = info as number;
    }
    sess.running = true;
    if (activeTerminal === sess) {
      termGeneration = sess.generation;
      terminalRunning = true;
    }
  } catch (e) {
    if (sess.output) sess.output.textContent = "PTY error: " + e;
    sess.running = false;
  }
}

async function initTerminal() {
  try {
    await (document as any).fonts.load("16px Padauk");
    await (document as any).fonts.load("bold 16px Padauk");
    await (document as any).fonts.ready;
  } catch {}
  const host = document.getElementById("terminal-host");
  if (!host) return;
  host.innerHTML = "";
  const tabBar = document.getElementById("term-tabs");
  if (tabBar) tabBar.innerHTML = "";

  // plus button
  const plus = document.createElement("button");
  plus.id = "term-new";
  plus.className = "term-new";
  plus.title = tr("New terminal");
  plus.setAttribute("aria-label", tr("New terminal"));
  plus.textContent = "+";
  plus.addEventListener("click", async () => {
    const sess = createTerminalSession();
    if (!sess) return;
    switchTerminal(sess);
    await restartTerminalSession(
      sess,
      rootPath || undefined,
      selectedShell || undefined,
    );
    sess.input.focus();
  });
  if (tabBar) tabBar.appendChild(plus);

  listen("pty-output", (e: any) => {
    const sess = terminals.find(
      (t) => t.id === e.payload?.id && t.generation === e.payload?.generation,
    );
    if (!sess || !e.payload) return;
    const prevActive = activeTerminal;
    if (Date.now() < clearSuppressUntil) {
      // Ignore clear/cls output so the terminal stays tiny and at the top.
      return;
    }
    try {
      activeTerminal = sess;
      termState = sess.state;
      termOutput = sess.output;
      termInput = sess.input;
      termGeneration = sess.generation;
      terminalRunning = sess.running;
      termHistory.length = 0;
      termHistory.push(...sess.history);
      histIdx = sess.histIdx;
      oldTermFg = sess.oldFg;
      collectProblems(e.payload.data, activePath || undefined);
      processOutput(e.payload.data);
      sess.state = termState;
      sess.output = termOutput!;
      sess.input = termInput!;
      sess.generation = termGeneration;
      sess.running = terminalRunning;
      sess.history = [...termHistory];
      sess.histIdx = histIdx;
      sess.oldFg = oldTermFg;
      if (sess.completing) {
        if (sess.completionTimer !== null)
          clearTimeout(sess.completionTimer);
        sess.completionTimer = window.setTimeout(
          () => finishTabCompletion(sess),
          140,
        );
      }
    } finally {
      if (prevActive && prevActive !== sess) {
        activeTerminal = prevActive;
        termState = prevActive.state;
        termOutput = prevActive.output;
        termInput = prevActive.input;
        termGeneration = prevActive.generation;
        terminalRunning = prevActive.running;
        termHistory.length = 0;
        termHistory.push(...prevActive.history);
        histIdx = prevActive.histIdx;
        oldTermFg = prevActive.oldFg;
      }
      if (activeTerminal === sess) renderTerminal();
    }
  });
  listen("pty-exit", (e: any) => {
    const sess = terminals.find(
      (t) => t.id === e.payload?.id && t.generation === e.payload?.generation,
    );
    if (!sess) return;
    sess.running = false;
    sess.pushed = false;
    sess.pushedLine = "";
    sess.completing = false;
    if (sess.completionTimer !== null) {
      clearTimeout(sess.completionTimer);
      sess.completionTimer = null;
    }
    sess.completionStart = null;
    sess.composing = false;
    sess.compositionBase = null;
    sess.pendingAccept = null;
    sess.pendingAcceptBase = null;
    closeTerminalSuggestions(sess);
    if (activeTerminal === sess) terminalRunning = false;
  });

  const sess = createTerminalSession();
  if (sess) {
    switchTerminal(sess);
    await restartTerminalSession(sess, rootPath || undefined);
    sess.input.focus();
  }
}

async function restoreSavedTabs() {
  const data = loadWindowLayout();
  if (!Array.isArray(data.openTabs)) return;
  for (const p of data.openTabs) {
    if (typeof p !== "string" || !p || p.startsWith("untitled:")) continue;
    let ok = false;
    try {
      ok = await exists(p);
    } catch {}
    if (!ok) continue;
    await openFile(p, baseNameOfPath(p));
  }
  if (typeof data.activeTab === "string" && openFiles.has(data.activeTab)) {
    activateTab(data.activeTab);
  }
}

async function openLaunchTargets(targets: LaunchTarget[]) {
  if (!targets.length) return;
  let lastDir: string | null = null;
  for (const target of targets) {
    if (!target || typeof target.path !== "string") continue;
    if (target.is_dir) {
      try {
        await openFolderPath(target.path);
        lastDir = target.path;
      } catch (e) {
        appAlert("Cannot open folder: " + e);
      }
    } else {
      const dir = parentDirOfPath(target.path);
      if (dir && (!lastDir || !sameFile(lastDir, dir))) {
        try {
          await openFolderPath(dir);
          lastDir = dir;
        } catch (e) {
          console.warn("open folder failed:", e);
        }
      }
      await openFile(target.path, baseNameOfPath(target.path));
    }
  }
  try {
    await appWindow?.show();
    await appWindow?.setFocus();
  } catch {}
}

function compareVersions(a: string, b: string): number {
  const pa = a.split("-")[0].split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split("-")[0].split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

let updateCheckRunning = false;
async function checkForUpdates(manual = false) {
  if (updateCheckRunning) return;
  updateCheckRunning = true;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(
      "https://api.github.com/repos/hanlinhtethanlinhtet926-ai/Akkhara_Editor/releases/latest",
      {
        headers: { Accept: "application/vnd.github+json" },
        signal: controller.signal,
      },
    );
    if (!res.ok) {
      if (manual) showToast(tr("You are up to date"));
      return;
    }
    const data: any = await res.json();
    const latest = String(data?.tag_name || data?.name || "")
      .trim()
      .replace(/^v/i, "");
    if (!latest) {
      if (manual) showToast(tr("You are up to date"));
      return;
    }
    if (compareVersions(latest, APP_VERSION) > 0) {
      showToast(tr("Update available:") + " " + latest, 5000);
    } else if (manual) {
      showToast(tr("You are up to date"));
    }
  } catch {
    if (manual) showToast(tr("Could not check for updates"));
  } finally {
    window.clearTimeout(timer);
    updateCheckRunning = false;
  }
}

async function initSystemFeatures() {
  try {
    trayAvailable = await invoke<boolean>("has_tray");
  } catch {
    trayAvailable = false;
  }
  void listen("tray-new-file", () => {
    void newUntitledFile();
  });
  void listen("tray-open-folder", () => {
    void openFolder();
  });
  void listen<string>("tray-open-recent", (e) => {
    if (typeof e.payload === "string" && e.payload)
      void openRecentFolder(e.payload);
  });
  void listen("tray-quit", () => {
    void requestQuitFromTray();
  });
  void listen<LaunchTarget[]>("cli-open", (e) => {
    void openLaunchTargets(Array.isArray(e.payload) ? e.payload : []);
  });
  try {
    const targets = await invoke<LaunchTarget[]>("get_launch_targets");
    if (Array.isArray(targets) && targets.length) {
      await openLaunchTargets(targets);
    }
  } catch {}
  void syncTrayRecent();
}

// Initial
(async () => {
  try {
    await restoreWindowLayout();
  } catch {}
  try {
    await restoreSavedFolder();
  } catch {}
  renderSidebar("explorer");
  renderProblemsPanel();
  await initTerminal();
  refreshAppLanguageUI();
  try {
    await restoreSavedTabs();
  } catch {}
  layoutReady = true;
  void persistWindowLayout();
  await initSystemFeatures();
  void checkForUpdates(false);
})();
