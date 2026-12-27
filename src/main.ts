import { getCurrentWindow } from '@tauri-apps/api/window';
import { open as openDialog, confirm as confirmDialog } from '@tauri-apps/plugin-dialog';
import { readTextFile, writeTextFile, readDir, mkdir, remove, rename, watch } from '@tauri-apps/plugin-fs';
import { open as openPath } from '@tauri-apps/plugin-shell';
import { Command } from '@tauri-apps/plugin-shell';
import { EditorView } from 'codemirror';
import { highlightActiveLine, lineNumbers, keymap, ViewPlugin, Decoration, highlightWhitespace } from '@codemirror/view';
import { EditorState, EditorSelection, RangeSetBuilder } from '@codemirror/state';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { akkharaLanguage, akkharaHighlighting } from './akkhara-lang';
import { htmlLanguage, htmlHighlighting } from './html-lang';
import { pyLanguage, pyHighlighting } from './py-lang';
import { jsLanguage, jsHighlighting } from './js-lang';
import { cssLanguage, cssHighlighting } from './css-lang';
import { rsLanguage, rsHighlighting } from './rs-lang';
import { javaLanguage, javaHighlighting } from './java-lang';
import { phpLanguage, phpHighlighting } from './php-lang';
import { cppLanguage, cppHighlighting } from './cpp-lang';
import { csharpLanguage, csharpHighlighting } from './csharp-lang';
import { shLanguage, shHighlighting } from './sh-lang';
import { ps1Language, ps1Highlighting } from './ps1-lang';
import { batLanguage, batHighlighting } from './bat-lang';
import { dartLanguage, dartHighlighting } from './dart-lang';
import { fsharpLanguage, fsharpHighlighting } from './fsharp-lang';
import { goLanguage, goHighlighting } from './go-lang';
import { gitLanguage, gitHighlighting } from './git-lang';
import { fortranLanguage, fortranHighlighting } from './fortran-lang';
import { kotlinLanguage, kotlinHighlighting } from './kotlin-lang';
import { juleLanguage, juleHighlighting } from './jule-lang';
import { nimLanguage, nimHighlighting } from './nim-lang';
import { luaLanguage, luaHighlighting } from './lua-lang';
import { luauLanguage, luauHighlighting } from './luau-lang';
import { jsonLanguage, jsonHighlighting } from './json-lang';
import { juliaLanguage, juliaHighlighting } from './julia-lang';
import { perlLanguage, perlHighlighting } from './perl-lang';
import { ocamlLanguage, ocamlHighlighting } from './ocaml-lang';
import { THEMES, applyTheme } from './themes';
import { indentWithTab, insertNewlineAndIndent, undo, redo, selectAll, addCursorAbove, addCursorBelow, selectLine, selectParentSyntax, selectMatchingBracket, cursorDocStart, cursorDocEnd, cursorMatchingBracket } from '@codemirror/commands';
import { indentUnit } from '@codemirror/language';
import { openSearchPanel, selectNextOccurrence, selectSelectionMatches, search, searchKeymap } from '@codemirror/search';
import fileIconUrl from './assets/file.svg';

import { autocompletion, acceptCompletion, completionKeymap, closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';

const fileIconModules = import.meta.glob('./assets/Files_icon/*.svg', { eager: true, import: 'default' }) as Record<string, string>;
const folderIconModules = import.meta.glob('./assets/Folder_icon/*.svg', { eager: true, import: 'default' }) as Record<string, string>;

const fileIconByBase: Record<string, string> = {};
for (const [p, url] of Object.entries(fileIconModules)) {
  const base = p.split('/').pop()!.replace(/\.svg$/i, '').toLowerCase();
  fileIconByBase[base] = url;
}
const folderIconByBase: Record<string, string> = {};
for (const [p, url] of Object.entries(folderIconModules)) {
  const base = p.split('/').pop()!.replace(/\.svg$/i, '').toLowerCase();
  folderIconByBase[base] = url;
}

const EXT_TO_ICON: Record<string, string> = {
  js: 'js', jsx: 'js', ts: 'typescript', tsx: 'typescript', json: 'json', md: 'markdown',
  py: 'python', rs: 'rust', html: 'html', htm: 'html', css: 'css', go: 'go', java: 'java',
  c: 'c', h: 'c', cpp: 'cplusplus', cc: 'cplusplus', cxx: 'cplusplus', hpp: 'cplusplus',
  cs: 'csharp', php: 'php', rb: 'ruby', swift: 'swift', kt: 'kotlin', kts: 'kotlin',
  lua: 'lua', sh: 'bash', bash: 'bash', bat: 'batchfile', cmd: 'batchfile', ps1: 'powershell',
  akk: 'akk', doc: 'doc', docx: 'doc',
};

function pathSep(p: string) { return p.indexOf('\\') >= 0 ? '\\' : '/'; }
function joinPath(dir: string, name: string) { return dir.replace(/[\\/]+$/, '') + pathSep(dir) + name; }

function iconForEntry(name: string, isDir: boolean): string {
  if (isDir) return 'emoji:📁';
  const lower = name.toLowerCase();
  // git-related files use the uploaded git icon
  if (lower.startsWith('.git') || lower === 'gitignore' || lower === 'gitattributes' || lower === 'gitmodules') {
    if (fileIconByBase['git']) return fileIconByBase['git'];
  }
  const ext = (name.split('.').pop() || '').toLowerCase();
  // toml files use the settings emoji
  if (ext === 'toml') return 'emoji:⚙️';
  const baseName = EXT_TO_ICON[ext];
  if (baseName && fileIconByBase[baseName]) return fileIconByBase[baseName];
  if (fileIconByBase[ext]) return fileIconByBase[ext];
  return fileIconUrl;
}

let appWindow: ReturnType<typeof getCurrentWindow> | null = null;
try { appWindow = getCurrentWindow(); } catch {}

// Apply the saved theme before the first paint
try { applyTheme(localStorage.getItem('theme') || 'dark'); } catch { applyTheme('dark'); }
try { const fs = localStorage.getItem('editorFontSize'); if (fs) document.documentElement.style.setProperty('--editor-font-size', fs + 'px'); } catch {}
try { const ts = localStorage.getItem('termFontSize'); if (ts) document.documentElement.style.setProperty('--term-font-size', ts + 'px'); } catch {}
try { applyTermSettings(); } catch {}

document.getElementById('btn-min')?.addEventListener('click', () => appWindow?.minimize());
document.getElementById('btn-max')?.addEventListener('click', () => appWindow?.toggleMaximize());
document.getElementById('btn-close')?.addEventListener('click', () => appWindow?.close());

// Activity bar switching
const activityTitles: Record<string,string> = {
  explorer: 'Explorer', search: 'Search', git: 'Source Control',
  debug: 'Debug', terminal: 'Terminal', settings: 'Settings'
};
document.querySelectorAll('.act-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.act-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const act = (btn as HTMLElement).dataset.act || 'explorer';
    const title = document.getElementById('sidebar-title');
    if (title) title.textContent = activityTitles[act] || act;
    renderSidebar(act);
  });
});

function renderSidebar(act: string) {
  const c = document.getElementById('sidebar-content');
  if (!c) return;
  c.innerHTML = '';
  if (act === 'explorer') renderExplorer(c);
  else if (act === 'search') renderSearch(c);
  else if (act === 'git') renderGit(c);
  else if (act === 'debug') renderDebug(c);
  else if (act === 'settings') renderSettings(c);
  else c.textContent = act;
}

// Resizers (sidebar width, terminal height, problems width)
const resizer = document.getElementById('resizer-vs');
const sidebar = document.getElementById('sidebar');
const activitybar = document.getElementById('activitybar');
const editorColumn = document.getElementById('editor-column');
const mainEl = document.getElementById('main');
const bottomRow = document.getElementById('bottom-row');
const problemsPanel = document.getElementById('problems-panel');
const resizerH = document.getElementById('resizer-h');
const resizerHP = document.getElementById('resizer-hp');

type DragKind = 'sidebar' | 'terminal' | 'problems' | null;
let dragKind: DragKind = null;
let dragStartX = 0;
let dragStartY = 0;
let dragStartSize = 0;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}
function applySidebarWidth(w: number) {
  if (!sidebar) return;
  const mainW = mainEl ? mainEl.clientWidth : window.innerWidth;
  const actW = activitybar ? activitybar.getBoundingClientRect().width : 115;
  const max = Math.max(180, mainW - actW - 400);
  sidebar.style.width = clamp(w, 180, max) + 'px';
}
function applyTerminalHeight(h: number) {
  if (!bottomRow || !editorColumn) return;
  const max = Math.max(110, editorColumn.clientHeight - 220);
  bottomRow.style.height = clamp(h, 110, max) + 'px';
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
  const max = Math.max(110, (editorColumn ? editorColumn.clientHeight : 400) - 220);
  applyTerminalHeight(clamp(desired, 110, max));
}
function applyProblemsWidth(w: number) {
  if (!problemsPanel || !bottomRow) return;
  const max = Math.max(130, bottomRow.clientWidth - 248);
  problemsPanel.style.width = clamp(w, 130, max) + 'px';
}

function startDrag(kind: DragKind, e: MouseEvent) {
  dragKind = kind;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  if (kind === 'sidebar' && sidebar) dragStartSize = sidebar.getBoundingClientRect().width;
  if (kind === 'terminal' && bottomRow) dragStartSize = bottomRow.getBoundingClientRect().height;
  if (kind === 'problems' && problemsPanel) dragStartSize = problemsPanel.getBoundingClientRect().width;
  document.body.style.cursor = kind === 'terminal' ? 'row-resize' : 'col-resize';
  document.body.style.userSelect = 'none';
  e.preventDefault();
}

resizer?.addEventListener('mousedown', (e) => startDrag('sidebar', e));
resizerH?.addEventListener('mousedown', (e) => startDrag('terminal', e));
resizerHP?.addEventListener('mousedown', (e) => startDrag('problems', e));

window.addEventListener('mousemove', (e) => {
  if (dragKind === 'sidebar') applySidebarWidth(dragStartSize + (e.clientX - dragStartX));
  else if (dragKind === 'terminal') applyTerminalHeight(dragStartSize - (e.clientY - dragStartY));
  else if (dragKind === 'problems') applyProblemsWidth(dragStartSize - (e.clientX - dragStartX));
});
window.addEventListener('mouseup', () => {
  if (!dragKind) return;
  dragKind = null;
  document.body.style.cursor = '';
  document.body.style.userSelect = '';
});

// Keep manually resized panels inside the window when the window is resized
window.addEventListener('resize', () => {
  if (sidebar && sidebar.style.width) applySidebarWidth(parseFloat(sidebar.style.width));
  if (bottomRow && bottomRow.style.height) applyTerminalHeight(parseFloat(bottomRow.style.height));
  if (problemsPanel && problemsPanel.style.width) applyProblemsWidth(parseFloat(problemsPanel.style.width));
});

// ---- State ----
let rootPath: string | null = null;
let unwatchFolder: (() => void) | null = null;
let refreshTimer: number | null = null;

function scheduleRefreshTree() {
  if (refreshTimer !== null) return;
  refreshTimer = window.setTimeout(async () => {
    refreshTimer = null;
    const tree = document.getElementById('file-tree');
    if (tree && rootPath) await renderTree(tree, rootPath);
  }, 400);
}

async function startWatchingFolder(path: string) {
  if (unwatchFolder) { try { unwatchFolder(); } catch {} unwatchFolder = null; }
  if (!path) return;
  try {
    unwatchFolder = await watch(path, () => scheduleRefreshTree(), { recursive: true, delayMs: 300 });
  } catch (e) {
    console.warn('watch failed:', e);
  }
}

export async function stopWatchingFolder() {
  if (unwatchFolder) { try { unwatchFolder(); } catch {} unwatchFolder = null; }
  if (refreshTimer !== null) { clearTimeout(refreshTimer); refreshTimer = null; }
}
interface OpenFile { path: string; name: string; content: string; dirty: boolean; }
const openFiles = new Map<string, OpenFile>();
let activePath: string | null = null;
const selectedPaths = new Set<string>();
let selectionAnchorPath: string | null = null;
let draggedPaths: string[] = [];
let editorView: EditorView | null = null;

// ---- Explorer ----
async function renderExplorer(c: HTMLElement) {
  c.innerHTML = '';
  const toolbar = document.createElement('div');
  toolbar.className = 'explorer-toolbar';
  const addTool = (label: string, fn: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.className = 'tool-btn';
    b.addEventListener('click', fn);
    toolbar.appendChild(b);
  };
  addTool('Open Folder', openFolder);
  addTool('New File', newFile);
  addTool('▶ Run', runFile);
  addTool('Build', buildFile);
  c.appendChild(toolbar);
  const tree = document.createElement('div');
  tree.id = 'file-tree';
  tree.addEventListener('dragover', (ev) => {
    ev.preventDefault();
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
    const target = (ev.target as HTMLElement)?.closest?.('.tree-item') as HTMLElement | null;
    document.querySelectorAll('.tree-item.drag-over').forEach(el => el.classList.remove('drag-over'));
    if (target && target.classList.contains('tree-folder')) target.classList.add('drag-over');
  });
  tree.addEventListener('dragleave', (ev) => {
    if (ev.target === tree) document.querySelectorAll('.tree-item.drag-over').forEach(el => el.classList.remove('drag-over'));
  });
  tree.addEventListener('drop', async (ev) => {
    ev.preventDefault();
    document.querySelectorAll('.tree-item.drag-over').forEach(el => el.classList.remove('drag-over'));
    const target = (ev.target as HTMLElement)?.closest?.('.tree-item') as HTMLElement | null;
    if (!target || !target.classList.contains('tree-folder')) return;
    const dest = target.dataset.path;
    if (!dest) return;
    let paths = draggedPaths.length ? draggedPaths : [];
    if (paths.length === 0) {
      const t = ev.dataTransfer?.getData('text/plain');
      if (t) paths = [t];
    }
    await movePaths(paths, dest);
    draggedPaths = [];
    selectedPaths.clear();
    if (rootPath) { const t = document.getElementById('file-tree'); if (t) await renderTree(t, rootPath); }
    renderTabs();
  });
  c.appendChild(tree);
  if (rootPath) {
    await renderTree(tree, rootPath);
    const pathEl = document.createElement('div');
    pathEl.className = 'sidebar-path';
    pathEl.textContent = rootPath;
    c.insertBefore(pathEl, tree);
  } else tree.textContent = 'No folder opened.';
}

async function openFolder() {
  const sel = await openDialog({ directory: true, multiple: false, recursive: true });
  if (!sel || Array.isArray(sel)) return;
  const newPath = sel as string;
  const oldPath = rootPath;
  rootPath = newPath;
  try { localStorage.setItem('lastRootPath', newPath); } catch {}
  try { await invoke('set_workspace', { path: newPath }); } catch {}
  const tree = document.getElementById('file-tree');
  if (tree) await renderTree(tree, rootPath);
  let pathEl = document.querySelector('.sidebar-path') as HTMLElement | null;
  if (!pathEl) {
    pathEl = document.createElement('div');
    pathEl.className = 'sidebar-path';
    if (tree && tree.parentElement) tree.parentElement.insertBefore(pathEl, tree);
  }
  if (pathEl) pathEl.textContent = rootPath || '';
  await startWatchingFolder(newPath);
  if (oldPath !== newPath) {
    if (activeTerminal) await restartTerminalSession(activeTerminal, newPath);
  }
}

async function renderTree(container: HTMLElement, dir: string) {
  container.innerHTML = '';
  let entries: any[] = [];
  try { entries = await readDir(dir); } catch (e) { container.textContent = String(e); return; }
  entries.sort((a,b) => (a.isDirectory ? 0 : 1) - (b.isDirectory ? 0 : 1) || a.name.localeCompare(b.name));
  for (const e of entries) {
    const sep = dir.indexOf('\\') >= 0 ? '\\' : '/';
    const full = dir.replace(/[\\/]+$/,'') + sep + e.name;
    const item = document.createElement('div');
    item.className = 'tree-item' + (e.isDirectory ? ' tree-folder' : '') + (selectedPaths.has(full) ? ' selected' : '');
    item.dataset.path = full;
    item.textContent = '';
    const iconVal = iconForEntry(e.name, !!e.isDirectory);
    if (iconVal.startsWith('emoji:')) {
      const span = document.createElement('span');
      span.className = 'tree-icon-emoji';
      span.textContent = iconVal.slice(6);
      item.appendChild(span);
    } else {
      const icon = document.createElement('img');
      icon.src = iconVal;
      icon.style.width = '16px';
      icon.style.height = '16px';
      icon.style.verticalAlign = 'middle';
      item.appendChild(icon);
    }
    item.appendChild(document.createTextNode(' ' + e.name));
    item.addEventListener('click', async (ev) => {
      const allItems = Array.from(document.querySelectorAll('.tree-item')) as HTMLElement[];
      const idx = allItems.indexOf(item);
      if (ev.ctrlKey || ev.metaKey) {
        if (selectedPaths.has(full)) selectedPaths.delete(full); else selectedPaths.add(full);
        item.classList.toggle('selected', selectedPaths.has(full));
        selectionAnchorPath = full;
        return;
      }
      if (ev.shiftKey) {
        let anchorIdx = selectionAnchorPath ? allItems.findIndex(it => it.dataset.path === selectionAnchorPath) : -1;
        if (anchorIdx < 0) anchorIdx = idx;
        const start = Math.min(anchorIdx, idx);
        const end = Math.max(anchorIdx, idx);
        selectedPaths.clear();
        document.querySelectorAll('.tree-item.selected').forEach(el => el.classList.remove('selected'));
        for (let i = start; i <= end; i++) {
          const it = allItems[i];
          const p = it?.dataset?.path;
          if (p) { selectedPaths.add(p); it.classList.add('selected'); }
        }
        return;
      }
      selectedPaths.clear();
      document.querySelectorAll('.tree-item.selected').forEach(el => el.classList.remove('selected'));
      selectedPaths.add(full);
      item.classList.add('selected');
      selectionAnchorPath = full;
      if (e.isDirectory) {
        // toggle children
        let child = item.nextElementSibling as HTMLElement | null;
        if (child && child.classList.contains('tree-children')) {
          child.remove();
        } else {
          const ch = document.createElement('div');
          ch.className = 'tree-children';
          item.after(ch);
          await renderTree(ch, full);
        }
      } else {
        await openFile(full, e.name);
      }
    });
    // context menu via right click
    item.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      showContextMenu(ev as MouseEvent, full, !!e.isDirectory);
    });
    // drag and drop
    item.draggable = true;
    item.addEventListener('dragstart', (ev) => {
      draggedPaths = selectedPaths.has(full) && selectedPaths.size > 1 ? [...selectedPaths] : [full];
      try { ev.dataTransfer?.setData('text/plain', full); } catch {}
      if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'move';
    });
    item.addEventListener('dragover', (ev) => {
      if (!e.isDirectory) return;
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
      item.classList.add('drag-over');
    });
    item.addEventListener('dragleave', () => item.classList.remove('drag-over'));
    item.addEventListener('drop', async (ev) => {
      if (!e.isDirectory) return;
      ev.preventDefault();
      ev.stopPropagation();
      item.classList.remove('drag-over');
      await movePaths(draggedPaths.length ? draggedPaths : [full], full);
      draggedPaths = [];
      selectedPaths.clear();
      if (rootPath) { const t = document.getElementById('file-tree'); if (t) await renderTree(t, rootPath); }
      renderTabs();
    });
    item.addEventListener('dragend', () => {
      draggedPaths = [];
      document.querySelectorAll('.tree-item.drag-over').forEach(el => el.classList.remove('drag-over'));
    });
    container.appendChild(item);
  }
}

async function openFile(path: string, name: string) {
  if (openFiles.has(path)) { activateTab(path); return; }
  let content = '';
  try { content = await readTextFile(path); } catch (e) { alert('Cannot read: ' + e); return; }
  openFiles.set(path, { path, name, content, dirty: false });
  activateTab(path);
  renderTabs();
}

function activateTab(path: string) {
  activePath = path;
  renderTabs();
  renderEditor();
}

function renderTabs() {
  const host = document.getElementById('editor-tabs');
  if (!host) return;
  host.innerHTML = '';
  for (const [p, f] of openFiles) {
    const tab = document.createElement('div');
    tab.className = 'tab' + (p === activePath ? ' active' : '');
    tab.innerHTML = `${f.name}${f.dirty ? '<span class="unsaved">●</span>' : ''}<span style="margin-left:8px;cursor:pointer" data-close>✕</span>`;
    tab.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).dataset.close !== undefined) {
        closeFile(p); return;
      }
      activateTab(p);
    });
    tab.addEventListener('contextmenu', (e) => { e.preventDefault(); showTabContextMenu(e as MouseEvent, p); });
    host.appendChild(tab);
  }
}

async function closeFile(path: string) {
  const f = openFiles.get(path);
  if (f && f.dirty && !(await confirmDialog('Discard unsaved changes?'))) return;
  openFiles.delete(path);
  if (activePath === path) {
    activePath = openFiles.size ? [...openFiles.keys()][0] : null;
  }
  renderTabs();
  renderEditor();
}

async function saveFile(p: string) {
  const f = openFiles.get(p);
  if (!f) return;
  let content = (p === activePath && editorView) ? editorView.state.doc.toString() : f.content;
  const original = content;
  content = formatContent(content);
  if (p === activePath && editorView && content !== original) {
    editorView.dispatch({ changes: { from: 0, to: editorView.state.doc.length, insert: content } });
  }
  try { await writeTextFile(p, content); f.content = content; f.dirty = false; renderTabs(); } catch (e) { alert('Save failed: ' + e); }
}

async function closeOthers(keep: string) {
  for (const p of [...openFiles.keys()]) {
    if (p === keep) continue;
    const f = openFiles.get(p);
    if (f && f.dirty && !(await confirmDialog('Discard unsaved changes for ' + f.name + '?'))) continue;
    openFiles.delete(p);
  }
  if (!openFiles.has(activePath || '')) activePath = openFiles.has(keep) ? keep : (openFiles.size ? [...openFiles.keys()][0] : null);
  renderTabs(); renderEditor();
}

async function closeAllFiles() {
  for (const p of [...openFiles.keys()]) {
    const f = openFiles.get(p);
    if (f && f.dirty && !(await confirmDialog('Discard unsaved changes for ' + f.name + '?'))) continue;
    openFiles.delete(p);
  }
  activePath = openFiles.size ? [...openFiles.keys()][0] : null;
  renderTabs(); renderEditor();
}

const keywordList = ['ကို','က','လုပ်ငန်း','နည်းလမ်း','ပြီး','တစ်ခုစီ','အလုပ်','ပုံသေ','နည်းပညာများ','မဟုတ်လျှင်','ဖြစ်ရင်','မဖြစ်ရင်','ဖြစ်နေရင်','မဖြစ်နေရင်','သည်','(သို့)','သို့','၏','ဖြင့်','အတွက်','ထဲမှ','လုပ်ပါ','လုပ်ရန်','ဖော်ပြပါ','မေးပါ','ပြောင်းပါ','သုံးပါ','fn','if','else'];

function collectNames(doc: string) {
  const vars: string[] = [], fns: string[] = [], cls: string[] = [];
  for (const line of doc.split('\n')) {
    const t = line.trim();
    let m = t.match(/^(\S+)\s+(ကို|သည်)(?=\s|$)/);
    if (m) vars.push(m[1]);
    m = t.match(/^လုပ်ငန်း\s+(\S+)/);
    if (m) fns.push(m[1]);
    m = t.match(/^နည်းလမ်း\s+(\S+)/);
    if (m) cls.push(m[1]);
  }
  return { vars, fns, cls };
}

function akkharaCompletion(context: any) {
  const word = context.matchBefore(/[\p{L}\p{N}\p{M}_(]+/u);
  if (!word || word.from === word.to) return null;
  const typed = word.text;
  const doc = context.state.doc.toString();
  const { vars, fns, cls } = collectNames(doc);
  const names = [...vars, ...fns, ...cls];
  const opts: any[] = [];
  const seen = new Set<string>();
  const add = (label: string) => {
    if (label === typed || seen.has(label)) return;
    seen.add(label);
    opts.push({ label });
  };
  // ကို first
  if ('ကို'.startsWith(typed) && typed !== 'ကို') add('ကို');
  // names from file
  for (const n of names) {
    if (n.startsWith(typed)) add(n);
  }
  // other keywords in list order
  for (const k of keywordList) {
    if (k === 'ကို') continue;
    // (သို့) is offered only after typing '(' and at least 'သ'
    if (k === '(သို့)' && !(typed.startsWith('(') && typed.length >= 2)) continue;
    if (k.startsWith(typed)) add(k);
  }
  if (opts.length === 0) return null;
  return { from: word.from, options: opts };
}

const editorTheme = EditorView.theme({
  '&': { color: 'var(--text)', backgroundColor: 'var(--panel)' },
  '.cm-gutters': { backgroundColor: 'var(--panel)', color: 'var(--muted-2)', border: 'none' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--text)' },
  '.cm-content': { caretColor: 'var(--caret)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, .cm-content ::selection': { backgroundColor: 'var(--selection)', color: 'var(--sel-text)' },
  '.cm-tooltip': { backgroundColor: 'var(--tooltip-bg)', color: 'var(--text)', border: '1px solid var(--tool-border)', borderRadius: '6px' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: 'var(--selection)', color: 'var(--sel-text)' },
});

async function renderEditor() {
  const host = document.getElementById('editor-host');
  if (!host) return;
  if (editorView) { editorView.destroy(); editorView = null; }
  host.innerHTML = '';
  if (!activePath) { host.textContent = 'Open a file to edit.'; updateStatusBar(); return; }
  try { await (document as any).fonts.load('14px Padauk'); await (document as any).fonts.ready; } catch {}
  const f = openFiles.get(activePath)!;
  function smartEnter(view: EditorView): boolean {
  const state = view.state;
  const sel = state.selection.main;
  if (!sel.empty) return insertNewlineAndIndent(view);
  if (!editorSettings.autoIndent) {
    view.dispatch(state.update({ changes: { from: sel.head, insert: '\n' }, selection: { anchor: sel.head + 1 } }));
    return true;
  }
  const pos = sel.head;
  const prev = state.doc.sliceString(pos - 1, pos);
  const next = state.doc.sliceString(pos, pos + 1);
  const pairs: Record<string, string> = { '{': '}', '[': ']', '(': ')' };
  if (pairs[prev] && pairs[prev] === next) {
    const line = state.doc.lineAt(pos);
    const indent = (line.text.match(/^\s*/) || [''])[0];
    const child = indent + '  ';
    const insert = '\n' + child + '\n' + indent;
    view.dispatch(state.update({ changes: { from: pos, insert }, selection: EditorSelection.cursor(pos + 1 + child.length) }));
    return true;
  }
  return insertNewlineAndIndent(view);
}

const bracketColorPlugin = ViewPlugin.fromClass(class {
  decorations: any;
  constructor(view: EditorView) { this.decorations = this.build(view); }
  update(update: any) { if (update.docChanged || update.viewportChanged) this.decorations = this.build(update.view); }
  build(view: EditorView) {
    const builder = new RangeSetBuilder<Decoration>();
    // Build depth map over whole doc for consistent nesting
    const text = view.state.doc.toString();
    const depthAt = new Array(text.length).fill(-1);
    let depth = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '(' || ch === '{' || ch === '[') {
        depthAt[i] = depth % 3;
        depth++;
      } else if (ch === ')' || ch === '}' || ch === ']') {
        depth = Math.max(0, depth - 1);
        depthAt[i] = depth % 3;
      }
    }
    for (const { from, to } of view.visibleRanges) {
      for (let i = from; i < to; i++) {
        const d = depthAt[i];
        if (d >= 0) {
          builder.add(i, i + 1, Decoration.mark({ class: 'bracket-depth-' + d }));
        }
      }
    }
    return builder.finish();
  }
}, { decorations: (v: any) => v.decorations });

   const isHtml = /\.html?$/i.test(f.name || activePath || '');
   const isPy = /\.py$/i.test(f.name || activePath || '');
   const isJs = /\.js$/i.test(f.name || activePath || '');
   const isTs = /\.ts$/i.test(f.name || activePath || '');
   const isCss = /\.css$/i.test(f.name || activePath || '');
   const isRs = /\.rs$/i.test(f.name || activePath || '');
   const isJar = /\.jar$/i.test(f.name || activePath || '');
   const isPhp = /\.php$/i.test(f.name || activePath || '');
   const isCpp = /\.(cpp|cc|cxx|hpp|h)$/i.test(f.name || activePath || '');
   const isC = /\.c$/i.test(f.name || activePath || '');
   const isCs = /\.cs$/i.test(f.name || activePath || '');
   const isSh = /\.(sh|bash)$/i.test(f.name || activePath || '');
   const isPs1 = /\.ps(m?1|d1)$/i.test(f.name || activePath || '');
   const isBat = /\.(bat|cmd)$/i.test(f.name || activePath || '');
   const isDart = /\.dart$/i.test(f.name || activePath || '');
   const isFs = /\.fs(x|i)?$/i.test(f.name || activePath || '');
   const isGo = /\.go$/i.test(f.name || activePath || '');
   const isGit = /(^|[\\/])\.git(ignore|attributes|config)$/i.test(f.name || activePath || '') || /COMMIT_EDITMSG$/i.test(f.name || activePath || '');
   const isFortran = /\.(f|for|f90|f95|f03|f08|fpp)$/i.test(f.name || activePath || '');
   const isKotlin = /\.kt(s)?$/i.test(f.name || activePath || '');
   const isJule = /\.jule$/i.test(f.name || activePath || '');
   const isNim = /\.nim(s|ble)?$/i.test(f.name || activePath || '');
   const isLua = /\.lua$/i.test(f.name || activePath || '');
   const isLuau = /\.luau$/i.test(f.name || activePath || '');
   const isJson = /\.json$/i.test(f.name || activePath || '');
   const isJulia = /\.jl$/i.test(f.name || activePath || '');
   const isPerl = /\.(pl|pm|t)$/i.test(f.name || activePath || '');
   const isOcaml = /\.mli?$/i.test(f.name || activePath || '');
   const langExt = isHtml ? htmlLanguage : isPy ? pyLanguage : (isJs || isTs) ? jsLanguage : isCss ? cssLanguage : isRs ? rsLanguage : isJar ? javaLanguage : isPhp ? phpLanguage : (isCpp || isC) ? cppLanguage : isCs ? csharpLanguage : isSh ? shLanguage : isPs1 ? ps1Language : isBat ? batLanguage : isDart ? dartLanguage : isFs ? fsharpLanguage : isGo ? goLanguage : isGit ? gitLanguage : isFortran ? fortranLanguage : isKotlin ? kotlinLanguage : isJule ? juleLanguage : isNim ? nimLanguage : isLua ? luaLanguage : isLuau ? luauLanguage : isJson ? jsonLanguage : isJulia ? juliaLanguage : isPerl ? perlLanguage : isOcaml ? ocamlLanguage : akkharaLanguage;
   const hlExt = isHtml ? htmlHighlighting : isPy ? pyHighlighting : (isJs || isTs) ? jsHighlighting : isCss ? cssHighlighting : isRs ? rsHighlighting : isJar ? javaHighlighting : isPhp ? phpHighlighting : (isCpp || isC) ? cppHighlighting : isCs ? csharpHighlighting : isSh ? shHighlighting : isPs1 ? ps1Highlighting : isBat ? batHighlighting : isDart ? dartHighlighting : isFs ? fsharpHighlighting : isGo ? goHighlighting : isGit ? gitHighlighting : isFortran ? fortranHighlighting : isKotlin ? kotlinHighlighting : isJule ? juleHighlighting : isNim ? nimHighlighting : isLua ? luaHighlighting : isLuau ? luauHighlighting : isJson ? jsonHighlighting : isJulia ? juliaHighlighting : isPerl ? perlHighlighting : isOcaml ? ocamlHighlighting : akkharaHighlighting;
   const exts: any[] = [editorTheme, langExt, hlExt, autocompletion({ override: [akkharaCompletion] }), search(), keymap.of([...completionKeymap, ...closeBracketsKeymap, ...searchKeymap, { key: 'Tab', run: acceptCompletion }, { key: 'Enter', run: smartEnter }, indentWithTab]), EditorView.updateListener.of((u) => { if (u.selectionSet || u.docChanged) updateStatusBar(); })];
   if (editorSettings.autoCloseBrackets) exts.push(closeBrackets());
   if (editorSettings.bracketColorization) exts.push(bracketColorPlugin);
   if (editorSettings.lineNumbers) exts.push(lineNumbers());
   if (editorSettings.highlightActiveLine) exts.push(highlightActiveLine());
   if (editorSettings.showWhitespace) exts.push(highlightWhitespace());
   if (editorSettings.wordWrap) exts.push(EditorView.lineWrapping);
   exts.push(EditorState.tabSize.of(editorSettings.tabSize));
   exts.push(indentUnit.of(' '.repeat(Math.max(1, editorSettings.tabSize))));
   const state = EditorState.create({ doc: f.content, extensions: exts });
  editorView = new EditorView({ state, parent: host });
  editorView.dom.classList.toggle('no-cursor-blink', !editorSettings.cursorBlink);
  editorView.dom.classList.toggle('smooth-scroll', editorSettings.smoothScroll);
  editorView.dom.addEventListener('input', () => {
    if (!activePath) return;
    const cur = editorView!.state.doc.toString();
    const of = openFiles.get(activePath)!;
    if (cur !== of.content) { of.dirty = true; of.content = cur; renderTabs(); }
  });
  updateStatusBar();
}

function updateStatusBar() {
  const el = document.getElementById('status-bar');
  if (!el) return;
  if (!editorView) { el.textContent = 'Ln 1, Col 1'; return; }
  const pos = editorView.state.selection.main.head;
  const line = editorView.state.doc.lineAt(pos);
  const col = pos - line.from + 1;
  el.textContent = `Ln ${line.number}, Col ${col}`;
}

function formatContent(text: string): string {
  if (!editorSettings.formatOnSave) return text;
  return text.split('\n').map(l => l.replace(/[ \t]+$/, '')).join('\n');
}
async function saveActive() {
  if (!activePath) return;
  const f = openFiles.get(activePath)!;
  const original = editorView ? editorView.state.doc.toString() : f.content;
  let content = formatContent(original);
  if (editorView && content !== original) {
    editorView.dispatch({ changes: { from: 0, to: editorView.state.doc.length, insert: content } });
  }
  try {
    await writeTextFile(activePath, content);
    f.content = content;
    f.dirty = false;
    renderTabs();
  } catch (e) { alert('Save failed: ' + e); }
}

// Menu: File -> Save
document.querySelectorAll('.menu-btn').forEach(b => {
  if (b.textContent === 'File') {
    b.addEventListener('click', () => {
      // simple: save on click
      saveActive();
    });
  }
  if (b.textContent === 'Edit') {
    b.addEventListener('click', (e) => { e.preventDefault(); showEditMenu(e as MouseEvent); });
  }
  if (b.textContent === 'Selection') {
    b.addEventListener('click', (e) => { e.preventDefault(); showSelectionMenu(e as MouseEvent); });
  }
  if (b.textContent === 'View') {
    b.addEventListener('click', (e) => { e.preventDefault(); showViewMenu(e as MouseEvent); });
  }
  if (b.textContent === 'Go') {
    b.addEventListener('click', (e) => { e.preventDefault(); showGoMenu(e as MouseEvent); });
  }
  if (b.textContent === 'Help') {
    b.addEventListener('click', (e) => { e.preventDefault(); showHelpMenu(e as MouseEvent); });
  }
  if (b.textContent === 'Terminal') {
    b.addEventListener('click', (e) => { e.preventDefault(); showTerminalMenu(e as MouseEvent); });
  }
});

// Terminal show/hide
let terminalVisible = true;
let terminalRunning = false;
async function setTerminalVisible(v: boolean) {
  if (v && activeTerminal && !activeTerminal.running) {
    await restartTerminalSession(activeTerminal, rootPath || undefined);
  }
  terminalVisible = v;
  const bottomRow = document.getElementById('bottom-row');
  if (bottomRow) bottomRow.style.display = v ? '' : 'none';
  const t = document.getElementById('term-toggle');
  if (t) t.textContent = v ? 'hide' : 'show';
  if (v) termInput?.focus();
}
document.getElementById('term-toggle')?.addEventListener('click', async () => { await setTerminalVisible(!terminalVisible); });
const termShellSel = document.getElementById('term-shell') as HTMLSelectElement | null;
termShellSel?.addEventListener('change', async () => {
  const v = termShellSel.value;
  if (v === 'custom') {
    const p = await askInput('Shell executable path:');
    if (!p) { termShellSel.value = selectedShell || ''; return; }
    selectedShell = p;
  } else {
    selectedShell = v || null;
  }
  if (terminalVisible && activeTerminal) await restartTerminalSession(activeTerminal, rootPath || undefined, selectedShell || undefined);
});

// Keyboard shortcut Ctrl+S
window.addEventListener('keydown', async (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    saveActive();
  }
  if (e.key === 'F5') {
    e.preventDefault();
    runFile();
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
    e.preventDefault();
    buildFile();
  }
  if (e.key === 'Delete') {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    if (editorView && editorView.hasFocus) return;
    if (selectedPaths.size === 0) return;
    e.preventDefault();
    try { await deleteSelected(); } catch (err) { console.error(err); }
  }
});
document.getElementById('run-btn')?.addEventListener('click', () => runFile());
document.getElementById('build-btn')?.addEventListener('click', () => buildFile());

function showMenu(ev: MouseEvent, items: { label: string; fn: () => void }[]) {
  document.querySelectorAll('.ctx-menu').forEach(m => m.remove());
  const m = document.createElement('div');
  m.className = 'ctx-menu';
  m.style.position = 'fixed';
  m.style.left = ev.clientX + 'px';
  m.style.top = ev.clientY + 'px';
  m.style.zIndex = '10000';
  m.style.background = 'var(--panel)';
  m.style.border = '1px solid var(--border)';
  m.style.borderRadius = '6px';
  m.style.padding = '4px 0';
  m.style.minWidth = '160px';
  m.style.boxShadow = '0 6px 16px rgba(0,0,0,0.5)';
  for (const it of items) {
    const row = document.createElement('div');
    row.textContent = it.label;
    row.style.padding = '6px 14px';
    row.style.cursor = 'pointer';
    row.style.color = 'var(--text)';
    row.style.fontSize = '13px';
    row.addEventListener('mouseenter', () => { row.style.background = 'var(--active)'; });
    row.addEventListener('mouseleave', () => { row.style.background = ''; });
    row.addEventListener('click', (e) => { e.stopPropagation(); m.remove(); try { it.fn(); } catch (err) { console.error(err); } });
    m.appendChild(row);
  }
  document.body.appendChild(m);
  const rect = m.getBoundingClientRect();
  if (rect.right > window.innerWidth) m.style.left = Math.max(4, ev.clientX - rect.width) + 'px';
  if (rect.bottom > window.innerHeight) m.style.top = Math.max(4, ev.clientY - rect.height) + 'px';
  const close = (e: MouseEvent) => {
    if (e.button === 0 && !m.contains(e.target as Node)) {
      m.remove();
      document.removeEventListener('click', close);
      document.removeEventListener('contextmenu', close);
    }
  };
  setTimeout(() => {
    document.addEventListener('click', close);
    document.addEventListener('contextmenu', close);
  }, 0);
}

// Context menu
function showContextMenu(ev: MouseEvent, path: string, isDir: boolean) {
  // remove existing
  const items: {label:string, fn:()=>void}[] = [];
  if (isDir) {
    items.push({ label: 'New File', fn: async () => {
      const name = await askInput('File name:'); if (!name) return;
      const full = joinPath(path, name);
      await writeTextFile(full, '');
      if (rootPath) { const t = document.getElementById('file-tree'); if (t) await renderTree(t, rootPath); }
    }});
    items.push({ label: 'New Folder', fn: async () => {
      const name = await askInput('Folder name:'); if (!name) return;
      await mkdir(joinPath(path, name));
      if (rootPath) { const t = document.getElementById('file-tree'); if (t) await renderTree(t, rootPath); }
    }});
  }
  items.push({ label: 'Rename', fn: async () => {
    const cleanP = path.replace(/[\\\/]+$/, '');
    const name = await askInput('New name:', cleanP.split(/[\\\/]/).pop() || ''); if (!name) return;
    const idx = Math.max(cleanP.lastIndexOf('/'), cleanP.lastIndexOf('\\'));
    const parent = cleanP.substring(0, idx);
    const newPath = joinPath(parent, name);
    if (newPath === cleanP) return;
    try { await rename(cleanP, newPath); } catch (e) { alert('Rename failed: ' + e); return; }
    // remap open files
    const sep = pathSep(cleanP);
    const oldPrefix = cleanP + sep;
    const affected = [...openFiles.keys()].filter(k => k === cleanP || (isDir && k.startsWith(oldPrefix)));
    for (const k of affected) {
      const f = openFiles.get(k)!;
      const rel = k === cleanP ? '' : k.slice(oldPrefix.length);
      const nk = rel ? (newPath + sep + rel) : newPath;
      openFiles.delete(k);
      f.path = nk;
      f.name = nk.split(/[\\\/]/).pop()!;
      openFiles.set(nk, f);
      if (activePath === k) activePath = nk;
    }
    if (rootPath) { const t = document.getElementById('file-tree'); if (t) await renderTree(t, rootPath); }
    renderTabs();
    renderEditor();
  }});
  items.push({ label: 'Delete', fn: async () => {
    if (!(await confirmDialog('Delete ' + path + '?'))) return;
    try { await remove(path, { recursive: true }); } catch (e) { alert('Delete failed: ' + e); return; }
    removeOpenFilesUnder(path);
    if (activePath === path || (activePath && activePath.startsWith(path.replace(/[\\/]+$/, '') + pathSep(path)))) {
      activePath = openFiles.size ? [...openFiles.keys()][0] : null;
      renderEditor();
    }
    renderTabs();
    if (rootPath) { const t = document.getElementById('file-tree'); if (t) await renderTree(t, rootPath); }
  }});
  showMenu(ev, items);
}


function showTabContextMenu(ev: MouseEvent, path: string) {
  const items: {label:string, fn:()=>void}[] = [
    { label: 'Close', fn: async () => { await closeFile(path); } },
    { label: 'Close Others', fn: async () => { await closeOthers(path); } },
    { label: 'Close All', fn: async () => { await closeAllFiles(); } },
    { label: 'Save', fn: async () => { await saveFile(path); } },
    { label: 'Save All', fn: async () => { for (const p of [...openFiles.keys()]) await saveFile(p); } },
    { label: 'Reveal in Explorer', fn: async () => { try { const idx = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')); const parent = idx >= 0 ? path.substring(0, idx) : '.'; await openPath(parent || '.'); } catch (e) { alert('Reveal failed: ' + e); } } },
    { label: 'Copy Path', fn: async () => { try { await navigator.clipboard.writeText(path); } catch {} } },
    { label: 'Rename', fn: async () => {
      const cleanP = path;
      const name = await askInput('New name:', cleanP.split(/[\\\/]/).pop() || ''); if (!name) return;
      const idx = Math.max(cleanP.lastIndexOf('/'), cleanP.lastIndexOf('\\'));
      const parent = cleanP.substring(0, idx);
      const newPath = joinPath(parent, name);
      if (newPath === cleanP) return;
      try { await rename(cleanP, newPath); } catch (e) { alert('Rename failed: ' + e); return; }
      const f = openFiles.get(cleanP);
      if (f) { openFiles.delete(cleanP); f.path = newPath; f.name = name; openFiles.set(newPath, f); if (activePath === cleanP) activePath = newPath; }
      renderTabs(); renderEditor();
      if (rootPath) { const t = document.getElementById('file-tree'); if (t) await renderTree(t, rootPath); }
    } },
  ];
  showMenu(ev, items);
}

function showEditMenu(ev: MouseEvent) {
  const items: {label:string, fn:()=>void}[] = [
    { label: 'Undo', fn: () => { if (editorView) undo(editorView); } },
    { label: 'Redo', fn: () => { if (editorView) redo(editorView); } },
    { label: 'Cut', fn: async () => {
      if (!editorView) return;
      const sel = editorView.state.selection.main;
      const text = editorView.state.sliceDoc(sel.from, sel.to);
      try { await navigator.clipboard.writeText(text); } catch {}
      editorView.dispatch(editorView.state.update({ changes: { from: sel.from, to: sel.to, insert: '' } }));
    } },
    { label: 'Copy', fn: async () => {
      if (!editorView) return;
      const sel = editorView.state.selection.main;
      const text = editorView.state.sliceDoc(sel.from, sel.to);
      try { await navigator.clipboard.writeText(text); } catch {}
    } },
    { label: 'Paste', fn: async () => {
      if (!editorView) return;
      try {
        const text = await navigator.clipboard.readText();
        const pos = editorView.state.selection.main.head;
        editorView.dispatch(editorView.state.update({ changes: { from: pos, insert: text }, selection: { anchor: pos + text.length } }));
      } catch {}
    } },
    { label: 'Find', fn: () => { if (editorView) openSearchPanel(editorView); } },
    { label: 'Replace', fn: () => { if (editorView) openSearchPanel(editorView); } },
    { label: 'Select All', fn: () => { if (editorView) selectAll(editorView); } },
  ];
  showMenu(ev, items);
}

function showSelectionMenu(ev: MouseEvent) {
  const items: {label:string, fn:()=>void}[] = [
    { label: 'Select All', fn: () => { if (editorView) selectAll(editorView); } },
    { label: 'Select Line', fn: () => { if (editorView) selectLine(editorView); } },
    { label: 'Select Parent', fn: () => { if (editorView) selectParentSyntax(editorView); } },
    { label: 'Add Cursor Above', fn: () => { if (editorView) addCursorAbove(editorView); } },
    { label: 'Add Cursor Below', fn: () => { if (editorView) addCursorBelow(editorView); } },
    { label: 'Select Next Occurrence', fn: () => { if (editorView) selectNextOccurrence(editorView); } },
    { label: 'Select All Occurrences', fn: () => { if (editorView) selectSelectionMatches(editorView); } },
    { label: 'Select Matching Bracket', fn: () => { if (editorView) selectMatchingBracket(editorView); } },
  ];
  showMenu(ev, items);
}

function showViewMenu(ev: MouseEvent) {
  const items: {label:string, fn:()=>void}[] = [
    { label: 'Toggle Sidebar', fn: () => { const el = document.querySelector('aside.activitybar') as HTMLElement; if (el) el.style.display = el.style.display === 'none' ? '' : 'none'; } },
    { label: 'Toggle Terminal', fn: async () => { await setTerminalVisible(!terminalVisible); } },
    { label: 'Toggle Problems', fn: () => { const el = document.getElementById('problems-panel'); if (el) el.style.display = el.style.display === 'none' ? '' : 'none'; } },
    { label: 'Toggle Status Bar', fn: () => { const el = document.getElementById('status-bar'); if (el) el.style.display = el.style.display === 'none' ? '' : 'none'; } },
    { label: 'Toggle Activity Bar', fn: () => { const el = document.querySelector('aside.activitybar') as HTMLElement; if (el) el.style.display = el.style.display === 'none' ? '' : 'none'; } },
    { label: 'Toggle Word Wrap', fn: () => { const host = document.getElementById('editor-host'); if (host) host.classList.toggle('word-wrap'); } },
    { label: 'Toggle Full Screen', fn: async () => { if (!document.fullscreenElement) await document.documentElement.requestFullscreen(); else await document.exitFullscreen(); } },
    { label: 'Reset Layout', fn: () => { document.querySelectorAll('aside.activitybar, #problems-panel, #status-bar').forEach((el:any) => el.style.display = ''); const host = document.getElementById('editor-host'); if (host) host.classList.remove('word-wrap'); } },
  ];
  showMenu(ev, items);
}

function showGoMenu(ev: MouseEvent) {
  const items: {label:string, fn:()=>void}[] = [
    { label: 'Go to Line', fn: () => {
      if (!editorView) return;
      const n = parseInt(prompt('Line number:') || '', 10);
      if (!n || n < 1) return;
      const line = editorView.state.doc.line(Math.min(n, editorView.state.doc.lines));
      editorView.dispatch({ selection: { anchor: line.from }, scrollIntoView: true });
      editorView.focus();
    } },
    { label: 'Go to File', fn: async () => {
      const p = await askInput('File path:'); if (!p) return;
      const name = p.split(/[\\\/]/).pop() || p;
      await openFile(p, name);
    } },
    { label: 'Go to Start', fn: () => { if (editorView) { cursorDocStart(editorView); editorView.focus(); } } },
    { label: 'Go to End', fn: () => { if (editorView) { cursorDocEnd(editorView); editorView.focus(); } } },
    { label: 'Go to Matching Bracket', fn: () => { if (editorView) { cursorMatchingBracket(editorView); editorView.focus(); } } },
    { label: 'Go to Definition', fn: () => { if (editorView) editorView.focus(); } },
    { label: 'Go Back', fn: () => {
      const keys = [...openFiles.keys()];
      if (!activePath || keys.length < 2) return;
      const i = keys.indexOf(activePath);
      const prev = keys[(i - 1 + keys.length) % keys.length];
      activateTab(prev); renderEditor();
    } },
    { label: 'Go Forward', fn: () => {
      const keys = [...openFiles.keys()];
      if (!activePath || keys.length < 2) return;
      const i = keys.indexOf(activePath);
      const next = keys[(i + 1) % keys.length];
      activateTab(next); renderEditor();
    } },
  ];
  showMenu(ev, items);
}

function showHelpMenu(ev: MouseEvent) {
  const items: {label:string, fn:()=>void}[] = [
    { label: 'Welcome', fn: () => { alert('Welcome to Akkhara Editor'); } },
    { label: 'Documentation', fn: async () => { try { await openPath('https://akkhara-editor.local'); } catch {} } },
    { label: 'Keyboard Shortcuts', fn: () => { alert('Ctrl+S Save, Ctrl+B Build, F5 Run, Delete Delete files'); } },
    { label: 'Report Issue', fn: async () => { try { await openPath('https://github.com/akkhara/editor/issues'); } catch {} } },
    { label: 'Toggle Developer Tools', fn: () => { /* no-op in web view */ alert('Developer tools not available'); } },
    { label: 'Check for Updates', fn: () => { alert('You are up to date'); } },
    { label: 'Open Log', fn: () => { alert('No log file'); } },
    { label: 'About', fn: () => { alert('Akkhara Editor'); } },
  ];
  showMenu(ev, items);
}

function closeTerminalSession(sess: TermSession) {
  try { invoke('pty_kill', { id: sess.id }); } catch {}
  sess.running = false;
  sess.container.remove();
  sess.tab.remove();
  terminals = terminals.filter(t => t !== sess);
  if (activeTerminal === sess) {
    if (terminals.length > 0) {
      switchTerminal(terminals[terminals.length - 1]);
    } else {
      activeTerminal = null;
      termOutput = null; termInput = null;
      const host = document.getElementById('terminal-host');
      if (host) host.innerHTML = '';
    }
  }
}

function showTerminalMenu(ev: MouseEvent) {
  const items: {label:string, fn:()=>void}[] = [
    { label: 'New Terminal', fn: async () => {
      const sess = createTerminalSession();
      if (!sess) return;
      switchTerminal(sess);
      await setTerminalVisible(true);
      await restartTerminalSession(sess, rootPath || undefined, selectedShell || undefined);
      sess.input.focus();
    } },
    { label: 'Split Terminal', fn: async () => {
      const sess = createTerminalSession();
      if (!sess) return;
      switchTerminal(sess);
      await setTerminalVisible(true);
      await restartTerminalSession(sess, rootPath || undefined, selectedShell || undefined);
      sess.input.focus();
    } },
    { label: 'Clear Terminal', fn: async () => {
      if (!activeTerminal) return;
      activeTerminal.state.lines = [[]];
      activeTerminal.state.cursor = { row: 0, col: 0 };
      termState = activeTerminal.state;
      renderTerminal();
      if (termOutput) { fitTerminalCanvas(); termOutput.scrollTop = 0; }
    } },
    { label: 'Restart Terminal', fn: async () => {
      if (!activeTerminal) return;
      await restartTerminalSession(activeTerminal, rootPath || undefined, selectedShell || undefined);
      activeTerminal.input.focus();
    } },
    { label: 'Toggle Terminal', fn: async () => { await setTerminalVisible(!terminalVisible); } },
    { label: 'Next Terminal', fn: () => {
      if (terminals.length < 2 || !activeTerminal) return;
      const i = terminals.indexOf(activeTerminal);
      const next = terminals[(i + 1) % terminals.length];
      switchTerminal(next);
    } },
    { label: 'Previous Terminal', fn: () => {
      if (terminals.length < 2 || !activeTerminal) return;
      const i = terminals.indexOf(activeTerminal);
      const prev = terminals[(i - 1 + terminals.length) % terminals.length];
      switchTerminal(prev);
    } },
    { label: 'Close Terminal', fn: () => {
      if (!activeTerminal) return;
      closeTerminalSession(activeTerminal);
    } },
  ];
  showMenu(ev, items);
}

function removeOpenFilesUnder(path: string) {
  const sep = pathSep(path);
  const prefix = path.replace(/[\\/]+$/, '') + sep;
  for (const p of [...openFiles.keys()]) {
    if (p === path || p.startsWith(prefix)) openFiles.delete(p);
  }
}

async function deleteSelected() {
  if (selectedPaths.size === 0) return;
  if (!(await confirmDialog('Delete ' + selectedPaths.size + ' selected item(s)?'))) return;
  const deleted = [...selectedPaths];
  for (const p of deleted) {
    try {
      await remove(p, { recursive: true });
    } catch (e) {
      console.error('Delete failed:', p, e);
      continue;
    }
    removeOpenFilesUnder(p);
  }
  if (activePath && deleted.some(p => activePath === p || activePath!.startsWith(p.replace(/[\\/]+$/, '') + pathSep(p)))) {
    activePath = openFiles.size ? [...openFiles.keys()][0] : null;
    renderEditor();
  }
  selectedPaths.clear();
  if (rootPath) {
    const t = document.getElementById('file-tree');
    if (t) await renderTree(t, rootPath);
  }
  renderTabs();
}

async function movePaths(paths: string[], destFolder: string) {
  const sep = pathSep(destFolder);
  const dest = destFolder.replace(/[\\/]+$/, '');
  for (const p of paths) {
    const cleanP = p.replace(/[\\/]+$/, '');
    if (cleanP === dest || dest.startsWith(cleanP + sep)) continue; // avoid moving into itself/descendant
    const name = cleanP.split(/[\\/]/).pop()!;
    const newPath = dest + sep + name;
    if (newPath === cleanP) continue;
    try { await rename(cleanP, newPath); } catch (e) { console.error('Move failed:', e); continue; }
    // remap open files
    const oldPrefix = cleanP + sep;
    const affected = [...openFiles.keys()].filter(k => k === cleanP || k.startsWith(oldPrefix));
    for (const k of affected) {
      const f = openFiles.get(k)!;
      const rel = k === cleanP ? '' : k.slice(oldPrefix.length);
      const nk = rel ? (newPath + sep + rel) : newPath;
      openFiles.delete(k);
      f.path = nk;
      f.name = nk.split(/[\\/]/).pop()!;
      openFiles.set(nk, f);
      if (activePath === k) activePath = nk;
    }
  }
}

function askInput(message: string, defaultValue = ''): Promise<string | null> {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    const box = document.createElement('div');
    box.className = 'modal-box';
    const label = document.createElement('div');
    label.textContent = message;
    const input = document.createElement('input');
    input.type = 'text';
    input.value = defaultValue;
    const actions = document.createElement('div');
    actions.className = 'modal-actions';
    const ok = document.createElement('button');
    ok.textContent = 'OK';
    const cancel = document.createElement('button');
    cancel.textContent = 'Cancel';
    actions.append(cancel, ok);
    box.append(label, input, actions);
    backdrop.appendChild(box);
    document.body.appendChild(backdrop);
    input.focus();
    input.select();
    const cleanup = () => backdrop.remove();
    ok.addEventListener('click', () => { cleanup(); resolve(input.value); });
    cancel.addEventListener('click', () => { cleanup(); resolve(null); });
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) { cleanup(); resolve(null); } });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { cleanup(); resolve(input.value); }
      else if (e.key === 'Escape') { cleanup(); resolve(null); }
    });
  });
}

async function newFile() {
  if (!rootPath) { alert('Open a folder first.'); return; }
      const name = await askInput('File name:'); if (!name) return;
  const full = joinPath(rootPath!, name);
  await writeTextFile(full, '');
  const t = document.getElementById('file-tree'); if (t) await renderTree(t, rootPath);
  await openFile(full, name);
}

// ---- Run ----
function quotePath(p: string) {
  return '"' + p.replace(/"/g, '\\"') + '"';
}
function quoteExe(p: string) {
  return p.includes(' ') ? '"' + p.replace(/"/g, '\\"') + '"' : p;
}

async function runFile() {
  await saveActive();
  clearProblems();
  if (!activePath) return;
  const cmd = quoteExe(akkPath) + ' run ' + quotePath(activePath);
  try { await invoke('pty_write', { id: activeTerminal?.id || 'main', data: cmd + '\r' }); } catch (e) { alert('Run failed: ' + e); }
}

async function buildFile() {
  await saveActive();
  clearProblems();
  if (!activePath) return;
  const cmd = quoteExe(akkPath) + ' build ' + quotePath(activePath);
  try { await invoke('pty_write', { id: activeTerminal?.id || 'main', data: cmd + '\r' }); } catch (e) { alert('Build failed: ' + e); }
}

// ---- Search/Git/Debug/Settings stubs ----
function renderSearch(c: HTMLElement) {
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = 'Search in files';
  input.style.width = '100%';
  input.style.boxSizing = 'border-box';
  const results = document.createElement('div');
  results.style.marginTop = '8px';
  results.style.fontSize = '12px';
  results.style.overflow = 'auto';
  results.style.maxHeight = 'calc(100% - 40px)';
  c.append(input, results);
  let timer: any = null;
  input.addEventListener('input', () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => doSearch(input.value.trim(), results), 300);
  });
  results.textContent = rootPath ? 'Type to search.' : 'Open a folder first.';
}

async function walkFiles(dir: string, out: string[]) {
  try {
    const entries = await readDir(dir);
    for (const e of entries) {
      const full = joinPath(dir, e.name);
      if (e.isDirectory) {
        if (e.name === 'node_modules' || e.name === '.git' || e.name === 'dist' || e.name === 'build') continue;
        await walkFiles(full, out);
      } else {
        out.push(full);
      }
    }
  } catch {}
}

async function doSearch(q: string, results: HTMLElement) {
  results.innerHTML = '';
  if (!rootPath) { results.textContent = 'Open a folder first.'; return; }
  if (!q) { results.textContent = 'Type to search.'; return; }
  const files: string[] = [];
  await walkFiles(rootPath, files);
  const matches: { path: string; line: number; text: string }[] = [];
  const lower = q.toLowerCase();
  for (const f of files) {
    if (matches.length >= 200) break;
    let content = '';
    try { content = await readTextFile(f); } catch { continue; }
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].toLowerCase().includes(lower)) {
        matches.push({ path: f, line: i + 1, text: lines[i].trim().slice(0, 200) });
        if (matches.length >= 200) break;
      }
    }
  }
  if (matches.length === 0) { results.textContent = 'No results.'; return; }
  for (const m of matches) {
    const item = document.createElement('div');
    item.className = 'search-result';
    item.style.cursor = 'pointer';
    item.style.padding = '4px 0';
    item.style.borderBottom = '1px solid var(--border)';
    item.style.whiteSpace = 'nowrap';
    item.style.overflow = 'hidden';
    item.style.textOverflow = 'ellipsis';
    const rel = m.path.startsWith(rootPath) ? m.path.slice(rootPath.length).replace(/^[\\/]+/, '') : m.path;
    item.textContent = rel + ':' + m.line + '  ' + m.text;
    item.onclick = async () => {
      const name = m.path.split(/[\\\/]/).pop() || '';
      await openFile(m.path, name);
      jumpToLine(m.line);
    };
    results.appendChild(item);
  }
}
function renderGit(c: HTMLElement) {
  if (!rootPath) { c.textContent = 'Open a folder first.'; return; }
  const btnRow = document.createElement('div');
  btnRow.style.display = 'flex';
  btnRow.style.gap = '6px';
  btnRow.style.marginBottom = '8px';
  const out = document.createElement('pre');
  out.style.whiteSpace = 'pre-wrap';
  out.style.fontSize = '12px';
  out.style.overflow = 'auto';
  out.style.maxHeight = 'calc(100% - 40px)';
  out.textContent = 'Loading...';
  async function runGit(args: string[]) {
    out.textContent = 'Running git ' + args.join(' ') + '...';
    try {
      const cmd = Command.create('git', args);
      const result = await cmd.execute();
      const text = (result.stdout || '') + (result.stderr ? '\n' + result.stderr : '');
      out.textContent = text.trim() || '(no output)';
    } catch (e) {
      out.textContent = 'Git error: ' + e;
    }
  }
  const mkBtn = (label: string, args: string[]) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.className = 'tool-btn';
    b.addEventListener('click', () => runGit(args));
    return b;
  };
  btnRow.append(mkBtn('Status', ['status', '--short']), mkBtn('Log', ['log', '--oneline', '-15']), mkBtn('Branch', ['branch', '--show-current']), mkBtn('Diff', ['diff', '--stat']));
  c.append(btnRow, out);
  runGit(['status', '--short']);
}
function renderDebug(c: HTMLElement) { c.textContent = 'Debug (placeholder)'; }

function collectProblems(chunk: string, file?: string) {
  problemBuffer += chunk;
  const parts = problemBuffer.split(/\r?\n/);
  problemBuffer = parts.pop() || '';
  let changed = false;
  for (const rawLine of parts) {
    const line = rawLine.replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '').replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '').replace(/\x1b./g, '').trim();
    const m = line.match(/([EW]\d{3})\s+လိုင်း\s+(\d+)/);
    if (m) {
      const code = m[1];
      const ln = parseInt(m[2], 10);
      if (!problems.some(p => p.code === code && p.line === ln && p.text === line.trim())) {
        problems.push({ code, line: ln, text: line.trim(), file });
        changed = true;
      }
    }
  }
  if (changed) renderProblemsPanel();
}

function renderProblemsPanel() {
  const list = document.getElementById('problems-list');
  if (!list) return;
  list.innerHTML = '';
  for (const p of problems) {
    const item = document.createElement('div');
    item.className = 'problem-item';
    item.textContent = (p.file ? p.file.split(/[\\\/]/).pop() + ': ' : '') + p.text;
    item.style.cursor = 'pointer';
    item.onclick = async () => {
      if (p.file) {
        const name = p.file.split(/[\\\/]/).pop() || '';
        await openFile(p.file, name);
      }
      jumpToLine(p.line);
    };
    item.setAttribute('role', 'button');
    item.tabIndex = 0;
    list.appendChild(item);
  }
}

function jumpToLine(lineNumber: number) {
  if (!editorView) return;
  try {
    const line = editorView.state.doc.line(lineNumber);
    editorView.dispatch({ selection: { anchor: line.from }, scrollIntoView: true });
    editorView.focus();
    updateStatusBar();
  } catch {}
}

function clearProblems() {
  problems.length = 0;
  problemBuffer = '';
  renderProblemsPanel();
}
function renderSettings(c: HTMLElement) {
  const current = document.documentElement.getAttribute('data-theme') || 'dark';
  const title = document.createElement('div');
  title.className = 'settings-section-title';
  title.textContent = 'Color Theme';
  c.appendChild(title);
  const grid = document.createElement('div');
  grid.className = 'theme-grid';
  for (const t of THEMES) {
    const card = document.createElement('button');
    card.className = 'theme-card' + (t.id === current ? ' active' : '');
    card.type = 'button';
    card.dataset.themeId = t.id;
    const sw = document.createElement('span');
    sw.className = 'theme-swatch';
    sw.style.background = t.preview.bg;
    const p1 = document.createElement('span');
    p1.className = 'sw-panel'; p1.style.background = t.preview.panel;
    const p2 = document.createElement('span');
    p2.className = 'sw-accent'; p2.style.background = t.preview.accent;
    const p3 = document.createElement('span');
    p3.className = 'sw-text'; p3.style.background = t.preview.text;
    sw.append(p1, p2, p3);
    const name = document.createElement('span');
    name.className = 'theme-name'; name.textContent = t.label;
    const check = document.createElement('span');
    check.className = 'theme-check'; check.textContent = t.id === current ? '✓' : '';
    card.append(sw, name, check);
    card.addEventListener('click', () => {
      applyTheme(t.id);
      grid.querySelectorAll('.theme-card').forEach(el => {
        const on = (el as HTMLElement).dataset.themeId === t.id;
        el.classList.toggle('active', on);
        const ck = el.querySelector('.theme-check');
        if (ck) ck.textContent = on ? '✓' : '';
      });
      syncTerminalTheme();
    });
    grid.appendChild(card);
  }
  c.appendChild(grid);

  const akkTitle = document.createElement('div');
  akkTitle.className = 'settings-section-title';
  akkTitle.textContent = 'Akkhara Compiler';
  c.appendChild(akkTitle);
  const akkRow = document.createElement('div');
  akkRow.style.display = 'flex';
  akkRow.style.gap = '8px';
  const akkInput = document.createElement('input');
  akkInput.type = 'text';
  akkInput.value = akkPath;
  akkInput.style.flex = '1';
  akkInput.style.background = 'var(--panel)';
  akkInput.style.color = 'var(--text)';
  akkInput.style.border = '1px solid var(--border)';
  akkInput.style.padding = '4px 6px';
  const akkSave = document.createElement('button');
  akkSave.textContent = 'Save';
  akkSave.className = 'tool-btn';
  akkSave.addEventListener('click', () => {
    akkPath = akkInput.value.trim() || 'akk';
    try { localStorage.setItem('akkPath', akkPath); } catch {}
    akkSave.textContent = 'Saved';
    setTimeout(() => akkSave.textContent = 'Save', 1000);
  });
  akkRow.append(akkInput, akkSave);
  c.appendChild(akkRow);

  const fontTitle = document.createElement('div');
  fontTitle.className = 'settings-section-title';
  fontTitle.textContent = 'Editor Font Size';
  c.appendChild(fontTitle);
  const fontRow = document.createElement('div');
  fontRow.style.display = 'flex';
  fontRow.style.gap = '8px';
  const fontInput = document.createElement('input');
  fontInput.type = 'number';
  fontInput.min = '8'; fontInput.max = '40';
  const savedSize = localStorage.getItem('editorFontSize') || '14';
  fontInput.value = savedSize;
  fontInput.style.flex = '1';
  fontInput.style.background = 'var(--panel)';
  fontInput.style.color = 'var(--text)';
  fontInput.style.border = '1px solid var(--border)';
  fontInput.style.padding = '4px 6px';
  const fontSave = document.createElement('button');
  fontSave.textContent = 'Save';
  fontSave.className = 'tool-btn';
  fontSave.addEventListener('click', () => {
    const n = parseInt(fontInput.value, 10);
    const size = (isNaN(n) || n < 8) ? 14 : Math.min(40, n);
    try { localStorage.setItem('editorFontSize', String(size)); } catch {}
    document.documentElement.style.setProperty('--editor-font-size', size + 'px');
    fontSave.textContent = 'Saved';
    setTimeout(() => fontSave.textContent = 'Save', 1000);
  });
  fontRow.append(fontInput, fontSave);
  c.appendChild(fontRow);

  const termFontTitle = document.createElement('div');
  termFontTitle.className = 'settings-section-title';
  termFontTitle.textContent = 'Terminal Font Size';
  c.appendChild(termFontTitle);
  const termFontRow = document.createElement('div');
  termFontRow.style.display = 'flex';
  termFontRow.style.gap = '8px';
  const termFontInput = document.createElement('input');
  termFontInput.type = 'number';
  termFontInput.min = '8'; termFontInput.max = '40';
  const savedTermSize = localStorage.getItem('termFontSize') || '15';
  termFontInput.value = savedTermSize;
  termFontInput.style.flex = '1';
  termFontInput.style.background = 'var(--panel)';
  termFontInput.style.color = 'var(--text)';
  termFontInput.style.border = '1px solid var(--border)';
  termFontInput.style.padding = '4px 6px';
  const termFontSave = document.createElement('button');
  termFontSave.textContent = 'Save';
  termFontSave.className = 'tool-btn';
  termFontSave.addEventListener('click', () => {
    const n = parseInt(termFontInput.value, 10);
    const size = (isNaN(n) || n < 8) ? 15 : Math.min(40, n);
    try { localStorage.setItem('termFontSize', String(size)); } catch {}
    document.documentElement.style.setProperty('--term-font-size', size + 'px');
    termFontSave.textContent = 'Saved';
    setTimeout(() => termFontSave.textContent = 'Save', 1000);
  });
  termFontRow.append(termFontInput, termFontSave);
  c.appendChild(termFontRow);

  const edTitle = document.createElement('div');
  edTitle.className = 'settings-section-title';
  edTitle.textContent = 'Editor Settings';
  c.appendChild(edTitle);

  const makeCheckbox = (label: string, key: keyof EditorSettings, onChange?: () => void) => {
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.gap = '8px';
    row.style.padding = '4px 0';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !!editorSettings[key];
    const lbl = document.createElement('label');
    lbl.textContent = label;
    lbl.style.color = 'var(--text)';
    cb.addEventListener('change', () => {
      (editorSettings as any)[key] = cb.checked;
      saveEditorSettings();
      if (onChange) onChange();
      if (activePath) renderEditor();
    });
    row.append(cb, lbl);
    c.appendChild(row);
  };

  const makeNumber = (label: string, key: keyof EditorSettings, min: number, max: number) => {
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.gap = '8px';
    row.style.padding = '4px 0';
    const lbl = document.createElement('label');
    lbl.textContent = label;
    lbl.style.color = 'var(--text)';
    lbl.style.flex = '1';
    const inp = document.createElement('input');
    inp.type = 'number';
    inp.min = String(min); inp.max = String(max);
    inp.value = String(editorSettings[key]);
    inp.style.width = '60px';
    inp.style.background = 'var(--panel)';
    inp.style.color = 'var(--text)';
    inp.style.border = '1px solid var(--border)';
    inp.style.padding = '2px 4px';
    const save = document.createElement('button');
    save.textContent = 'Save';
    save.className = 'tool-btn';
    save.addEventListener('click', () => {
      const n = parseInt(inp.value, 10);
      const v = isNaN(n) ? (editorSettings as any)[key] : Math.max(min, Math.min(max, n));
      (editorSettings as any)[key] = v;
      inp.value = String(v);
      saveEditorSettings();
      save.textContent = 'Saved';
      setTimeout(() => save.textContent = 'Save', 800);
      if (activePath) renderEditor();
    });
    row.append(lbl, inp, save);
    c.appendChild(row);
  };

  makeNumber('Tab size', 'tabSize', 1, 8);
  makeCheckbox('Word wrap', 'wordWrap');
  makeCheckbox('Line numbers', 'lineNumbers');
  makeCheckbox('Auto save', 'autoSave');
  makeCheckbox('Auto close brackets', 'autoCloseBrackets');
  makeCheckbox('Bracket colorization', 'bracketColorization');
  makeCheckbox('Highlight active line', 'highlightActiveLine');
  makeCheckbox('Cursor blink', 'cursorBlink');
  makeCheckbox('Smooth scroll', 'smoothScroll');
  makeCheckbox('Show whitespace', 'showWhitespace');
  makeCheckbox('Auto indent', 'autoIndent');
  makeCheckbox('Format on save', 'formatOnSave');

  const termSettingsTitle = document.createElement('div');
  termSettingsTitle.className = 'settings-section-title';
  termSettingsTitle.textContent = 'Terminal Settings';
  c.appendChild(termSettingsTitle);

  const makeTermCheckbox = (label: string, key: keyof TermSettings) => {
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.gap = '8px';
    row.style.padding = '4px 0';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !!termSettings[key];
    const lbl = document.createElement('label');
    lbl.textContent = label;
    lbl.style.color = 'var(--text)';
    cb.addEventListener('change', () => {
      (termSettings as any)[key] = cb.checked;
      saveTermSettings();
      applyTermSettings();
    });
    row.append(cb, lbl);
    c.appendChild(row);
  };

  const makeTermNumber = (label: string, key: keyof TermSettings, min: number, max: number, step = 1) => {
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.gap = '8px';
    row.style.padding = '4px 0';
    const lbl = document.createElement('label');
    lbl.textContent = label;
    lbl.style.color = 'var(--text)';
    lbl.style.flex = '1';
    const inp = document.createElement('input');
    inp.type = 'number';
    inp.min = String(min); inp.max = String(max); inp.step = String(step);
    inp.value = String(termSettings[key]);
    inp.style.width = '80px';
    inp.style.background = 'var(--panel)';
    inp.style.color = 'var(--text)';
    inp.style.border = '1px solid var(--border)';
    inp.style.padding = '2px 4px';
    const save = document.createElement('button');
    save.textContent = 'Save';
    save.className = 'tool-btn';
    save.addEventListener('click', () => {
      const n = parseFloat(inp.value);
      const v = isNaN(n) ? (termSettings as any)[key] : Math.max(min, Math.min(max, n));
      (termSettings as any)[key] = v;
      inp.value = String(v);
      saveTermSettings();
      applyTermSettings();
      save.textContent = 'Saved';
      setTimeout(() => save.textContent = 'Save', 800);
    });
    row.append(lbl, inp, save);
    c.appendChild(row);
  };

  const makeTermText = (label: string, key: keyof TermSettings) => {
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.gap = '8px';
    row.style.padding = '4px 0';
    const lbl = document.createElement('label');
    lbl.textContent = label;
    lbl.style.color = 'var(--text)';
    lbl.style.flex = '1';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.value = String(termSettings[key] ?? '');
    inp.style.flex = '1';
    inp.style.background = 'var(--panel)';
    inp.style.color = 'var(--text)';
    inp.style.border = '1px solid var(--border)';
    inp.style.padding = '4px 6px';
    const save = document.createElement('button');
    save.textContent = 'Save';
    save.className = 'tool-btn';
    save.addEventListener('click', () => {
      (termSettings as any)[key] = inp.value;
      saveTermSettings();
      applyTermSettings();
      save.textContent = 'Saved';
      setTimeout(() => save.textContent = 'Save', 800);
    });
    row.append(lbl, inp, save);
    c.appendChild(row);
  };

  makeTermCheckbox('Cursor blink', 'cursorBlink');
  makeTermCheckbox('Bell', 'bell');
  makeTermNumber('Line height', 'lineHeight', 1, 3, 0.1);
  makeTermNumber('Scrollback (lines)', 'scrollback', 100, 10000, 100);
  makeTermText('Font family', 'fontFamily');
  makeTermCheckbox('Copy on select', 'copyOnSelect');
  makeTermCheckbox('Right-click paste', 'rightClickPaste');
  makeTermText('Default shell', 'shellDefault');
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
}
let terminals: TermSession[] = [];
let activeTerminal: TermSession | null = null;
let termGeneration = 0;

// ---- DOM terminal ----
interface Cell { ch: string; fg: string; bg: string; bold: boolean; }
interface TermState {
  lines: Cell[][];
  cursor: { row: number; col: number };
  style: { fg: string; bg: string; bold: boolean };
}
function termDefaultFg(): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--term-fg').trim();
  return v || '#e3e3e3';
}
let oldTermFg = termDefaultFg();
let termState: TermState = { lines: [[]], cursor: { row: 0, col: 0 }, style: { fg: termDefaultFg(), bg: '', bold: false } };
let termOutput: HTMLElement | null = null;
let termInput: HTMLInputElement | null = null;
let termHistory: string[] = [];
let clearSuppressUntil = 0;
interface Problem { code: string; line: number; text: string; file?: string; }
const problems: Problem[] = [];
let problemBuffer = '';
let akkPath = (typeof localStorage !== 'undefined' && localStorage.getItem('akkPath')) || 'akk';
interface EditorSettings {
  tabSize: number;
  wordWrap: boolean;
  lineNumbers: boolean;
  autoSave: boolean;
  autoCloseBrackets: boolean;
  bracketColorization: boolean;
  highlightActiveLine: boolean;
  cursorBlink: boolean;
  smoothScroll: boolean;
  showWhitespace: boolean;
  autoIndent: boolean;
  formatOnSave: boolean;
}
const defaultEditorSettings: EditorSettings = {
  tabSize: 2, wordWrap: false, lineNumbers: true, autoSave: false,
  autoCloseBrackets: true, bracketColorization: true, highlightActiveLine: true,
  cursorBlink: true, smoothScroll: true, showWhitespace: false, autoIndent: true, formatOnSave: false,
};
function loadEditorSettings(): EditorSettings {
  try {
    const raw = localStorage.getItem('editorSettings');
    if (raw) return { ...defaultEditorSettings, ...JSON.parse(raw) };
  } catch {}
  return { ...defaultEditorSettings };
}
let editorSettings: EditorSettings = loadEditorSettings();
function saveEditorSettings() {
  try { localStorage.setItem('editorSettings', JSON.stringify(editorSettings)); } catch {}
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
}
const defaultTermSettings: TermSettings = {
  cursorBlink: true, bell: true, lineHeight: 1.8, scrollback: 1000,
  fontFamily: 'Padauk, "Noto Sans Myanmar", sans-serif', copyOnSelect: false,
  rightClickPaste: true, shellDefault: '',
};
function loadTermSettings(): TermSettings {
  try {
    const raw = localStorage.getItem('termSettings');
    if (raw) return { ...defaultTermSettings, ...JSON.parse(raw) };
  } catch {}
  return { ...defaultTermSettings };
}
let termSettings: TermSettings = loadTermSettings();
function saveTermSettings() {
  try { localStorage.setItem('termSettings', JSON.stringify(termSettings)); } catch {}
}
function applyTermSettings() {
  try {
    document.documentElement.style.setProperty('--term-line-height', String(termSettings.lineHeight));
    document.documentElement.style.setProperty('--term-font-family', termSettings.fontFamily);
  } catch {}
  if (termSettings.shellDefault) selectedShell = termSettings.shellDefault;
}
let histIdx = -1;

const ANSI_COLORS: Record<number, string> = {
  30: '#000', 31: '#cc3333', 32: '#33cc33', 33: '#cccc33', 34: '#3366cc', 35: '#cc33cc', 36: '#33cccc', 37: 'default',
  90: '#666', 91: '#ff5555', 92: '#55ff55', 93: '#ffff55', 94: '#5555ff', 95: '#ff55ff', 96: '#55ffff', 97: '#fff',
};

function ensureRow(r: number) {
  while (termState.lines.length <= r) termState.lines.push([]);
  if (!termState.lines[r]) termState.lines[r] = [];
}
function ensureCol(r: number, c: number) {
  ensureRow(r);
  const line = termState.lines[r];
  while (line.length <= c) line.push({ ch: ' ', fg: termState.style.fg, bg: '', bold: false });
}

function handleSGR(params: string) {
  const codes = params === '' ? [0] : params.split(';').map(x => (x === '' ? 0 : parseInt(x, 10)));
  let i = 0;
  while (i < codes.length) {
    const c = codes[i];
    if (c === 0) { termState.style = { fg: termDefaultFg(), bg: '', bold: false }; }
    else if (c === 1) { termState.style.bold = true; }
    else if (c === 22) { termState.style.bold = false; }
    else if (c === 39) { termState.style.fg = termDefaultFg(); }
    else if (c === 49) { termState.style.bg = ''; }
    else if (ANSI_COLORS[c]) { termState.style.fg = ANSI_COLORS[c] === 'default' ? termDefaultFg() : ANSI_COLORS[c]; }
    else if (c >= 40 && c <= 47) { termState.style.bg = ANSI_COLORS[c - 10] || ''; }
    else if (c >= 100 && c <= 107) { termState.style.bg = ANSI_COLORS[c - 60] || ''; }
    i++;
  }
}

function processOutput(data: string) {
  let i = 0;
  const chars = Array.from(data);
  while (i < chars.length) {
    const ch = chars[i];
    if (ch === '\u001b') {
      // ESC sequence
      if (chars[i + 1] === '[') {
        // CSI
        let j = i + 2;
        let params = '';
        while (j < chars.length && /[0-9;?]/.test(chars[j])) { params += chars[j]; j++; }
        const final = chars[j] || '';
        j++;
        if (final === 'm') { handleSGR(params); }
        else if (final === 'J') {
          const n = params === '' ? 0 : parseInt(params, 10);
          if (n === 2 || n === 3) { termState.lines = [[]]; termState.cursor = { row: 0, col: 0 }; }
          else if (n === 0) {
            // erase from cursor to end of screen
            const r = termState.cursor.row;
            ensureRow(r);
            termState.lines[r] = termState.lines[r].slice(0, termState.cursor.col);
            for (let rr = r + 1; rr < termState.lines.length; rr++) termState.lines[rr] = [];
          }
        }
        else if (final === 'K') {
          const n = params === '' ? 0 : parseInt(params, 10);
          ensureRow(termState.cursor.row);
          const line = termState.lines[termState.cursor.row];
          if (n === 0) { termState.lines[termState.cursor.row] = line.slice(0, termState.cursor.col); }
          else if (n === 1) { for (let c = 0; c < termState.cursor.col && c < line.length; c++) line[c] = { ch: ' ', fg: termState.style.fg, bg: '', bold: false }; }
          else if (n === 2) { termState.lines[termState.cursor.row] = []; }
        }
        else if (final === 'H' || final === 'f') {
          const parts = params.split(';');
          const r = (parts[0] ? parseInt(parts[0], 10) : 1) - 1;
          const c = (parts[1] ? parseInt(parts[1], 10) : 1) - 1;
          termState.cursor.row = Math.max(0, r);
          termState.cursor.col = Math.max(0, c);
          ensureRow(termState.cursor.row);
        }
        else if (final === 'A') { const n = params === '' ? 1 : parseInt(params, 10); termState.cursor.row = Math.max(0, termState.cursor.row - n); ensureRow(termState.cursor.row); }
        else if (final === 'B') { const n = params === '' ? 1 : parseInt(params, 10); termState.cursor.row += n; ensureRow(termState.cursor.row); }
        else if (final === 'C') { const n = params === '' ? 1 : parseInt(params, 10); termState.cursor.col += n; }
        else if (final === 'D') { const n = params === '' ? 1 : parseInt(params, 10); termState.cursor.col = Math.max(0, termState.cursor.col - n); }
        else if (final === 'G') { const n = params === '' ? 1 : parseInt(params, 10); termState.cursor.col = Math.max(0, n - 1); }
        else if (final === 'd') { const n = params === '' ? 1 : parseInt(params, 10); termState.cursor.row = Math.max(0, n - 1); ensureRow(termState.cursor.row); }
        // ignore others
        i = j;
        continue;
      } else if (chars[i + 1] === ']') {
        // OSC: until BEL or ESC \
        let j = i + 2;
        while (j < chars.length && chars[j] !== '\u0007') {
          if (chars[j] === '\u001b' && chars[j + 1] === '\\') { j += 2; break; }
          j++;
        }
        if (chars[j] === '\u0007') j++;
        i = j;
        continue;
      } else {
        // other ESC: skip next char
        i += 2;
        continue;
      }
    }
    if (ch === '\r') {
      termState.cursor.col = 0;
      ensureRow(termState.cursor.row);
      i++;
      continue;
    }
    if (ch === '\n') {
      termState.cursor.row++;
      termState.cursor.col = 0;
      ensureRow(termState.cursor.row);
      i++;
      continue;
    }
    if (ch === '\b') {
      if (termState.cursor.col > 0) termState.cursor.col--;
      i++;
      continue;
    }
    if (ch === '\t') {
      termState.cursor.col += 4;
      i++;
      continue;
    }
    if (ch === '\u0007') {
      if (termSettings.bell) {
        try {
          const ctx = new (window as any).AudioContext();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain); gain.connect(ctx.destination);
          osc.frequency.value = 880; gain.gain.value = 0.05;
          osc.start(); osc.stop(ctx.currentTime + 0.08);
        } catch {}
      }
      i++; continue;
    }
    // printable
    ensureRow(termState.cursor.row);
    ensureCol(termState.cursor.row, termState.cursor.col);
    const line = termState.lines[termState.cursor.row];
    line[termState.cursor.col] = { ch, fg: termState.style.fg, bg: termState.style.bg, bold: termState.style.bold };
    termState.cursor.col++;
    i++;
  }
  if (termSettings.scrollback > 0 && termState.lines.length > termSettings.scrollback) {
    const excess = termState.lines.length - termSettings.scrollback;
    termState.lines.splice(0, excess);
    termState.cursor.row = Math.max(0, termState.cursor.row - excess);
  }
  renderTerminal();
}

function renderTerminal() {
  if (!termOutput) return;
  termOutput.innerHTML = '';
  for (const line of termState.lines) {
    const div = document.createElement('div');
    div.className = 'term-line';
    // group consecutive cells with same style
    let run = '';
    let curStyle: { fg: string; bg: string; bold: boolean } | null = null;
    const flush = () => {
      if (run === '' && curStyle === null) return;
      if (run === '') { curStyle = null; return; }
      const span = document.createElement('span');
      if (curStyle) {
        span.style.color = curStyle.fg;
        if (curStyle.bg) span.style.backgroundColor = curStyle.bg;
        if (curStyle.bold) span.style.fontWeight = 'bold';
      }
      span.textContent = run;
      div.appendChild(span);
      run = '';
    };
    for (const cell of line) {
      const cs = { fg: cell.fg, bg: cell.bg, bold: cell.bold };
      if (!curStyle || curStyle.fg !== cs.fg || curStyle.bg !== cs.bg || curStyle.bold !== cs.bold) {
        flush();
        curStyle = cs;
      }
      run += cell.ch === '' ? ' ' : cell.ch;
    }
    // trim trailing spaces in run? keep for overwrite accuracy; render as-is
    flush();
    if (div.childNodes.length === 0) div.innerHTML = '&nbsp;';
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

function createTerminalSession() {
  const host = document.getElementById('terminal-host');
  if (!host) return null;
  const container = document.createElement('div');
  container.className = 'term-session';
  container.style.display = 'none';
  const output = document.createElement('div');
  output.className = 'term-output';
  const inputRow = document.createElement('div');
  inputRow.className = 'term-input-row';
  const prompt = document.createElement('span');
  prompt.className = 'term-prompt';
  prompt.textContent = '›';
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = 'Type a command and press Enter';
  input.autocomplete = 'off';
  input.spellcheck = false;
  inputRow.append(prompt, input);
  container.append(output, inputRow);
  inputRow.addEventListener('mousedown', (e) => {
    if (e.target !== input) { e.preventDefault(); input.focus(); }
  });
  host.appendChild(container);
  container.addEventListener('contextmenu', async (e) => {
    if (!termSettings.rightClickPaste) return;
    e.preventDefault();
    try {
      const text = await navigator.clipboard.readText();
      await invoke('pty_write', { id: sess?.id || 'main', data: text });
    } catch {}
  });
  const sess: TermSession = {
    id: 'Terminal ' + (terminals.length + 1),
    state: { lines: [[]], cursor: { row: 0, col: 0 }, style: { fg: termDefaultFg(), bg: '', bold: false } },
    output,
    input,
    generation: 0,
    running: false,
    history: [],
    histIdx: -1,
    oldFg: termDefaultFg(),
    container,
    tab: document.createElement('button'),
  };
  const tab = sess.tab;
  tab.className = 'tool-btn';
  tab.textContent = sess.id;
  tab.addEventListener('click', () => switchTerminal(sess));
  const tabBar = document.getElementById('term-tabs');
  if (tabBar) {
    // insert before plus button
    const plus = tabBar.querySelector('#term-new');
    if (plus) tabBar.insertBefore(tab, plus); else tabBar.appendChild(tab);
  }
  terminals.push(sess);
  return sess;
}

function switchTerminal(sess: TermSession) {
  if (activeTerminal) {
    activeTerminal.container.style.display = 'none';
    activeTerminal.tab.classList.remove('active');
  }
  activeTerminal = sess;
  termState = sess.state;
  termOutput = sess.output;
  termInput = sess.input;
  termGeneration = sess.generation;
  terminalRunning = sess.running;
  termHistory.length = 0; termHistory.push(...sess.history);
  histIdx = sess.histIdx;
  oldTermFg = sess.oldFg;
  sess.container.style.display = '';
  sess.tab.classList.add('active');
  renderTerminal();
  try { sess.input.focus(); } catch {}
}

async function restartTerminalSession(sess: TermSession, cwd?: string, shell?: string) {
  const sh = shell ?? selectedShell;
  try { await invoke('pty_kill', { id: sess.id }); } catch {}
  sess.state.lines = [[]];
  sess.state.cursor = { row: 0, col: 0 };
  sess.state.style.fg = termDefaultFg();
  sess.state.style.bg = '';
  sess.oldFg = sess.state.style.fg;
  if (activeTerminal === sess) { termState = sess.state; oldTermFg = sess.oldFg; renderTerminal(); }
  try {
    const gen = await invoke('pty_spawn', { id: sess.id, rows: 24, cols: 80, cwd: cwd || null, shell: sh || null });
    sess.generation = gen as number;
    sess.running = true;
    if (activeTerminal === sess) { termGeneration = sess.generation; terminalRunning = true; }
  } catch (e) { if (sess.output) sess.output.textContent = 'PTY error: ' + e; sess.running = false; }
}

async function initTerminal() {
  try { await (document as any).fonts.load('16px Padauk'); await (document as any).fonts.load('bold 16px Padauk'); await (document as any).fonts.ready; } catch {}
  const host = document.getElementById('terminal-host');
  if (!host) return;
  host.innerHTML = '';
  const tabBar = document.getElementById('term-tabs');
  if (tabBar) tabBar.innerHTML = '';

  // plus button
  const plus = document.createElement('button');
  plus.id = 'term-new';
  plus.className = 'tool-btn';
  plus.textContent = '+';
  plus.addEventListener('click', async () => {
    const sess = createTerminalSession();
    if (!sess) return;
    switchTerminal(sess);
    await restartTerminalSession(sess, rootPath || undefined, selectedShell || undefined);
    sess.input.focus();
  });
  if (tabBar) tabBar.appendChild(plus);

  listen('pty-output', (e: any) => {
    const sess = terminals.find(t => t.id === e.payload?.id && t.generation === e.payload?.generation);
    if (!sess || !e.payload) return;
    const prevActive = activeTerminal;
    if (Date.now() < clearSuppressUntil) {
      // Ignore clear/cls output so the terminal stays tiny and at the top.
      return;
    }
    try {
      activeTerminal = sess;
      termState = sess.state; termOutput = sess.output; termInput = sess.input; termGeneration = sess.generation; terminalRunning = sess.running; termHistory.length = 0; termHistory.push(...sess.history); histIdx = sess.histIdx; oldTermFg = sess.oldFg;
      collectProblems(e.payload.data, activePath || undefined);
      processOutput(e.payload.data);
      sess.state = termState; sess.output = termOutput!; sess.input = termInput!; sess.generation = termGeneration; sess.running = terminalRunning; sess.history = [...termHistory]; sess.histIdx = histIdx; sess.oldFg = oldTermFg;
    } finally {
      if (prevActive && prevActive !== sess) {
        activeTerminal = prevActive;
        termState = prevActive.state; termOutput = prevActive.output; termInput = prevActive.input; termGeneration = prevActive.generation; terminalRunning = prevActive.running; termHistory.length = 0; termHistory.push(...prevActive.history); histIdx = prevActive.histIdx; oldTermFg = prevActive.oldFg;
      }
      if (activeTerminal === sess) renderTerminal();
    }
  });
  listen('pty-exit', (e: any) => {
    const sess = terminals.find(t => t.id === e.payload?.id && t.generation === e.payload?.generation);
    if (!sess) return;
    sess.running = false;
    if (activeTerminal === sess) terminalRunning = false;
  });

  const sess = createTerminalSession();
  if (sess) {
    switchTerminal(sess);
    await restartTerminalSession(sess, rootPath || undefined);
    sess.input.focus();
  }

  termInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const val = termInput!.value;
      termHistory.unshift(val);
      histIdx = -1;
      invoke('pty_write', { id: activeTerminal?.id || 'main', data: val + '\r' });
      termInput!.value = '';
      const cmd = val.trim().toLowerCase();
      if (cmd === 'exit') {
        terminalRunning = false;
        setTimeout(() => setTerminalVisible(false), 300);
      }
      if (cmd === 'clear' || cmd === 'cls') {
        clearSuppressUntil = Date.now() + 500;
        const sess = activeTerminal;
        if (sess) {
          sess.state.lines = [[]];
          sess.state.cursor = { row: 0, col: 0 };
          if (activeTerminal === sess) {
            termState = sess.state;
            renderTerminal();
            if (termOutput) { fitTerminalCanvas(); termOutput.scrollTop = 0; }
          }
        }
      }
      e.preventDefault();
    } else if (e.key === 'c' && (e.ctrlKey || e.metaKey)) {
      invoke('pty_write', { id: activeTerminal?.id || 'main', data: '\u0003' });
      e.preventDefault();
    } else if (e.key === 'ArrowUp') {
      if (termHistory.length === 0) return;
      if (histIdx < termHistory.length - 1) histIdx++;
      termInput!.value = termHistory[histIdx] || '';
      e.preventDefault();
    } else if (e.key === 'ArrowDown') {
      if (histIdx > 0) { histIdx--; termInput!.value = termHistory[histIdx] || ''; }
      else { histIdx = -1; termInput!.value = ''; }
      e.preventDefault();
    }
  });
}

// Initial
(async () => {
  try {
    const saved = localStorage.getItem('lastRootPath');
    if (saved) {
      rootPath = saved;
      try { await invoke('set_workspace', { path: saved }); } catch {}
      await startWatchingFolder(saved);
    }
  } catch {}
  renderSidebar('explorer');
  renderProblemsPanel();
  await initTerminal();
  setInterval(() => {
    if (!editorSettings.autoSave || !activePath) return;
    const f = openFiles.get(activePath);
    if (f && f.dirty) saveActive();
  }, 2000);
})();