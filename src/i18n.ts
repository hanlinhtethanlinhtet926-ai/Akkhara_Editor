export type AppLanguage = "en" | "my";

type Dict = Record<string, string>;

const MY: Dict = {
  // Window and static chrome
  File: "ဖိုင်",
  Edit: "တည်းဖြတ်",
  Selection: "ရွေးချယ်မှု",
  View: "မြင်ကွင်း",
  Go: "သွား",
  Terminal: "တာမီနယ်",
  Help: "အကူအညီ",
  Minimize: "လျှော့ချ",
  Maximize: "ချဲ့",
  Close: "ပိတ်",
  "Mobile toolbar": "မိုဘိုင်းတူးလ်ဘား",
  "Show explorer": "ဖိုင်လေ့လာသူကို ပြ",
  "Open folder": "ဖိုလ်ဒါဖွင့်",
  "Save file": "ဖိုင်သိမ်း",
  "Split editor": "တည်းဖြတ်ကို ခွဲ",
  Explorer: "ဖိုင်လေ့လာသူ",
  Search: "ရှာဖွေ",
  "Source Control": "ရင်းမြစ်ထိန်းချုပ်",
  Debug: "အမှားရှာ",
  Settings: "ဆက်တင်",
  More: "ပို",
  Split: "ခွဲ",
  Files: "ဖိုင်များ",
  Open: "ဖွင့်",
  Save: "သိမ်း",
  Problems: "ပြဿနာများ",
  Shell: "ရှဲလ်",
  Default: "မူလ",
  "Custom...": "စိတ်ကြိုက်...",
  hide: "ဖျောက်",
  show: "ပြ",
  Alert: "သတိပေးချက်",

  // Explorer
  "No folder opened.": "ဖိုလ်ဒါမဖွင့်ထားပါ။",
  "Welcome to Akkhara Editor": "Akkhara Editor မှ ကြိုဆိုပါသည်",
  "Recent Folders": "နောက်ဆုံးဖွင့်ခဲ့သော ဖိုလ်ဒါများ",
  "Open failed": "ဖွင့်၍ မရပါ",
  "Open Folder": "ဖိုလ်ဒါဖွင့်",
  "Filter files…": "ဖိုင်များစစ်ထုတ်…",
  "Open another folder": "အခြားဖိုလ်ဒါဖွင့်",
  "New file in root folder": "အမြစ်ဖိုလ်ဒါတွင် ဖိုင်အသစ်",
  "New folder in root folder": "အမြစ်ဖိုလ်ဒါတွင် ဖိုလ်ဒါအသစ်",
  "Refresh explorer": "ဖိုင်လေ့လာသူကို ပြန်စ",
  "Collapse all folders": "ဖိုလ်ဒါအားလုံးကို ခေါက်",
  "Reveal active file": "လက်ရှိဖိုင်ကို ပြ",
  "Run active file": "လက်ရှိဖိုင်ကို လုပ်",
  "Build active file": "လက်ရှိဖိုင်ကို တည်ဆောက်",
  "▶ Run": "▶ လုပ်",
  Build: "တည်ဆောက်",
  "+ File": "+ ဖိုင်",
  "+ Folder": "+ ဖိုလ်ဒါ",

  // Search
  "Search in files...": "ဖိုင်များထဲ ရှာဖွေ...",
  "Search file names and content...": "ဖိုင်အမည်နှင့် အကြောင်းအရာ ရှာဖွေ...",
  "Search files": "ဖိုင်များရှာဖွေ",
  "Search command history...": "အမိန့်မှတ်တမ်းကို ရှာဖွေ...",
  "No matching command": "ကိုက်ညီသော အမိန့်မရှိပါ",
  "Type to search.": "ရှာရန် စာရိုက်ပါ။",
  "Open a folder first.": "အရင်ဆုံး ဖိုလ်ဒါဖွင့်ပါ။",
  "Searching...": "ရှာဖွေနေ...",
  "No results.": "ရလဒ်မရှိပါ။",
  "result": "ရလဒ်",
  "results": "ရလဒ်",

  // Git
  "Git error:": "Git အမှား-",
  "Stage a file first.": "အရင်ဆုံး ဖိုင်တစ်ခုကို စီစဉ်ပါ။",
  "Commit message:": "ကွန်မစ်မက်ဆေ့ချ်-",
  "Remote URL (for example https://github.com/user/repo.git):":
    "အဝေးလိပ်စာ (ဥပမာ https://github.com/user/repo.git)-",
  "Push failed:": "ပို့ရန်မအောင်မြင်ပါ-",
  "Pull failed:": "ဆွဲရန်မအောင်မြင်ပါ-",
  "Refresh status": "အခြေအနေပြန်စစ်",
  "✓ No changes": "✓ ပြောင်းလဲမှုမရှိ",
  "Staged Changes": "စီစဉ်ထားသော ပြောင်းလဲမှုများ",
  Changes: "ပြောင်းလဲမှုများ",
  Unstage: "စီစဉ်မှုဖယ်",
  Stage: "စီစဉ်",
  "Discard Changes": "ပြောင်းလဲမှုဖျက်",
  "Copy Path": "လမ်းကြောင်းကူး",
  "Reveal in Explorer": "ဖိုင်လေ့လာသူတွင် ပြ",
  "Message (Ctrl+Enter to commit)": "မက်ဆေ့ချ် (ကွန်မစ်ရန် Ctrl+Enter)",
  "✓ Commit": "✓ ကွန်မစ်",
  "Stage All": "အားလုံးစီစဉ်",
  "Unstage All": "အားလုံးစီစဉ်မှုဖယ်",
  "Refresh": "ပြန်စ",
  "⇣ Pull": "⇣ ဆွဲ",
  "⇡ Push": "⇡ ပို့",
  Log: "မှတ်တမ်း",
  "(no commits)": "(ကွန်မစ်မရှိ)",
  "No commit history yet.": "ကွန်မစ်မှတ်တမ်း မရှိသေးပါ။",
  Commits: "ကွန်မစ်များ",
  Modified: "ပြောင်းထား",
  Added: "ထည့်ထား",
  Deleted: "ဖျက်ထား",
  Renamed: "အမည်ပြောင်းထား",
  Copied: "ကူးထား",
  Conflict: "ထိပ်တိုက်တွေ့",
  Untracked: "မခြေရာခံ",
  Ignored: "လျစ်လျူရှု",
  "Type changed": "အမျိုးအစားပြောင်း",
  Changed: "ပြောင်းထား",

  // Debug
  "Open a .akk file first.": "အရင်ဆုံး .akk ဖိုင်ဖွင့်ပါ။",
  "Debug run failed:": "အမှားရှာလုပ်ရန် မအောင်မြင်ပါ-",
  "Open a .akk file to debug.": "အမှားရှာရန် .akk ဖိုင်ဖွင့်ပါ။",
  Untitled: "အမည်မရှိ",
  "▶ Debug Run": "▶ အမှားရှာလုပ်",
  "Save and run the file in the terminal": "ဖိုင်ကိုသိမ်းပြီး တာမီနယ်တွင် လုပ်ပါ",
  "■ Stop": "■ ရပ်",
  "Send Ctrl+C to the terminal": "တာမီနယ်သို့ Ctrl+C ပို့",
  "✓ No problems in this file": "✓ ဤဖိုင်တွင် ပြဿနာမရှိ",
  Watch: "စောင့်ကြည့်",
  "Remove watch": "စောင့်ကြည့်မှုဖယ်",
  Value: "တန်ဖိုး",
  "Value is not available yet": "တန်ဖိုး မရရှိသေးပါ",
  "No watch expressions.": "စောင့်ကြည့်ဖော်ပြချက်မရှိပါ။",
  "Add watch, e.g. x + 1": "စောင့်ကြည့်ရန် ထည့်ပါ၊ ဥပမာ x + 1",
  "+ Watch": "+ စောင့်ကြည့်",
  "Last run:": "နောက်ဆုံးလုပ်ခဲ့သည်-",
  "Click to jump to line": "လိုင်းသို့ သွားရန် နှိပ်ပါ",
  "line": "လိုင်း",
  "error": "အမှား",
  "errors": "အမှား",
  "warning": "သတိပေးချက်",
  "warnings": "သတိပေးချက်",

  // Settings
  "Language": "ဘာသာစကား",
  "App Language": "အက်ပ်ဘာသာစကား",
  English: "English",
  "မြန်မာ": "မြန်မာ",
  "Color Theme": "အရောင်အပြင်အဆင်",
  "Accent Color": "အရောင်အသားပေါ်",
  "Akkhara Compiler": "Akkhara ကွန်ပိုင်လာ",
  "Editor Font Size": "တည်းဖြတ်စာလုံးအရွယ်",
  "Editor Font Family": "တည်းဖြတ်စာလုံးအမျိုးအစား",
  "Editor Line Height": "တည်းဖြတ်လိုင်းအမြင့်",
  "Editor Letter Spacing (px)": "တည်းဖြတ်စာလုံးခြားအကွာအဝေး (px)",
  "Terminal Font Size": "တာမီနယ်စာလုံးအရွယ်",
  "Editor Settings": "တည်းဖြတ်ဆက်တင်",
  "Code Suggestions": "ကုဒ်အကြံပြုချက်",
  "Terminal Settings": "တာမီနယ်ဆက်တင်",
  "Terminal Suggestions": "တာမီနယ်အကြံပြုချက်",
  "Show code suggestions": "ကုဒ်အကြံပြုချက်များပြ",
  "My words (one per line)": "ကျွန်ုပ်၏စကားလုံးများ (တစ်လိုင်းတစ်လုံး)",
  "Tab size": "Tab အရွယ်",
  "Word wrap": "စာလုံးစီ",
  "Line numbers": "လိုင်းနံပါတ်များ",
  "Auto save": "အလိုအလျောက်သိမ်း",
  "Auto save delay (ms)": "အလိုအလျောက်သိမ်း စောင့်ချိန် (ms)",
  "UI animations": "UI လှုပ်ရှားမှုများ",
  Moved: "ရွှေ့ပြီး",
  "Update available:": "ဗားရှင်းအသစ် ရနိုင်သည်-",
  "You are up to date": "ဗားရှင်းအသစ်ဆုံးဖြစ်သည်",
  "Could not check for updates": "အပ်ဒိတ်စစ်မရပါ",
  "Auto close brackets": "ကွင်းများအလိုအလျောက်ပိတ်",
  "Bracket colorization": "ကွင်းအရောင်ခွဲ",
  "Highlight active line": "လက်ရှိလိုင်းကို မီးမောင်း",
  "Cursor blink": "ကာဆာမှိတ်တုတ်",
  "Smooth scroll": "ချောမွေ့စွာဆွဲ",
  "Show whitespace": "နေရာလွတ်များပြ",
  "Indent guides": "အင်ဒင့်လမ်းညွှန်",
  "Minimap": "မင်နီမက်",
  "Minimap width": "မင်နီမက်အကျယ်",
  "Minimap side": "မင်နီမက်ဘက်",
  "Right": "ညာ",
  "Left": "ဘယ်",
  "Code folding": "ကုဒ်ခေါက်",
  "Auto indent": "အလိုအလျောက်အင်ဒင့်",
  "Format on save": "သိမ်းချိန်ဖော်မတ်",
  "Check Akkhara on save (runs akk)": "သိမ်းချိန် Akkhara စစ် (akk ကို လုပ်ဆောင်)",
  "Cursor style": "ကာဆာပုံစံ",
  "Line": "လိုင်း",
  "Block": "ဘလောက်",
  "Underline": "အောက်လိုင်း",
  "Smooth caret": "ချောမွေ့ကာရက်",
  "Caret color": "ကာရက်အရောင်",
  "Selection color": "ရွေးချယ်ရောင်အရောင်",
  "Bell": "ခေါင်းလောင်း",
  "Line height": "လိုင်းအမြင့်",
  "Scrollback (lines)": "ပြန်ဆွဲလိုင်းများ",
  "Font family": "စာလုံးအမျိုးအစား",
  "Copy on select": "ရွေးချယ်ရင်ကူး",
  "Right-click paste": "ညာကလစ်နှိပ်ပြီးကူး",
  "Default shell": "မူလရှဲလ်",
  "Show terminal suggestions": "တာမီနယ်အကြံပြုချက်များပြ",
  "Commands with passwords or tokens are not saved. Suggestions never run automatically.":
    "စကားဝှက် သို့မဟုတ် တိုကင်ပါသောအမိန့်များကို မသိမ်းပါ။ အကြံပြုချက်များသည် အလိုအလျောက်မလုပ်ဆောင်ပါ။",
  "No custom terminal suggestions.": "စိတ်ကြိုက်တာမီနယ်အကြံပြုချက်မရှိပါ။",
  "New command": "အမိန့်အသစ်",
  Command: "အမိန့်",
  Add: "ထည့်",
  Delete: "ဖျက်",
  "All shells": "ရှဲလ်အားလုံး",
  "pwsh": "pwsh",
  "Windows PowerShell": "Windows PowerShell",
  cmd: "cmd",
  bash: "bash",
  zsh: "zsh",
  fish: "fish",
  sh: "sh",
  "Do not save commands with passwords or tokens.":
    "စကားဝှက် သို့မဟုတ် တိုကင်ပါသောအမိန့်များကို မသိမ်းပါ။",
  Blue: "အပြာ",
  Purple: "ခရမ်း",
  Green: "အစိမ်း",
  Orange: "လိမ္မော်",
  Pink: "ပန်းရောင်",
  Cyan: "စျန်",
  Reset: "ပြန်လည်သတ်မှတ်",

  // Terminal
  "Type a command and press Enter": "အမိန့်ရိုက်ပြီး Enter နှိပ်ပါ",
  "New terminal": "တာမီနယ်အသစ်",
  "Close terminal": "တာမီနယ်ပိတ်",
  "Clear Terminal": "တာမီနယ်ရှင်း",
  Copy: "ကူး",
  Paste: "ကူးထည့်",
  "Terminal 1": "တာမီနယ် 1",
  "Terminal 2": "တာမီနယ် 2",
  "Terminal 3": "တာမီနယ် 3",
  "Terminal 4": "တာမီနယ် 4",
  "Terminal 5": "တာမီနယ် 5",
  "Terminal 6": "တာမီနယ် 6",
  "Terminal 7": "တာမီနယ် 7",
  "Terminal 8": "တာမီနယ် 8",
  "Terminal 9": "တာမီနယ် 9",

  // Menus and common actions
  "Save File (Ctrl+S)": "ဖိုင်သိမ်း (Ctrl+S)",
  "Save All Files (Ctrl+K)": "ဖိုင်အားလုံးသိမ်း (Ctrl+K)",
  "New Text File (Ctrl+N)": "စာသားဖိုင်အသစ် (Ctrl+N)",
  "Toggle Split Editor": "တည်းဖြတ်ခွဲကို ဖွင့်/ပိတ်",
  "Toggle Explorer": "ဖိုင်လေ့လာသူကို ဖွင့်/ပိတ်",
  "New Terminal": "တာမီနယ်အသစ်",
  "Ln 1, Col 1": "လိုင်း 1၊ ကော်လံ 1",
  "Stage every changed file": "ပြောင်းလဲထားသော ဖိုင်အားလုံးကို စီစဉ်",
  "Unstage every file": "ဖိုင်အားလုံးကို စီစဉ်မှုဖယ်",
  Pull: "ဆွဲ",
  Push: "ပို့",
  "Show recent commits": "နောက်ဆုံးကွန်မစ်များပြ",
  OK: "အိုကေ",
  Saved: "သိမ်းပြီး",
  Cut: "ဖြတ်",
  "New name": "အမည်အသစ်",
  Cancel: "ပယ်ဖျက်",
  "Don't Save": "မသိမ်းပါ",
  "Unsaved changes": "မသိမ်းရသေးသော ပြောင်းလဲမှုများ",
  "has unsaved changes. Save before closing?":
    "မသိမ်းရသေးသော ပြောင်းလဲမှုများ ရှိသည်။ မပိတ်မီ သိမ်းမလား။",
  "files have unsaved changes. Save before closing?":
    "ဖိုင်များတွင် မသိမ်းရသေးသော ပြောင်းလဲမှုများ ရှိသည်။ မပိတ်မီ သိမ်းမလား။",
  "1 item": "1 ခု",
  items: "ခု",
};

let current: AppLanguage = "en";
try {
  const saved = localStorage.getItem("appLanguage");
  if (saved === "my" || saved === "en") current = saved;
} catch {}

export function getLanguage(): AppLanguage {
  return current;
}

export function setLanguage(lang: AppLanguage): void {
  current = lang === "my" ? "my" : "en";
  try {
    localStorage.setItem("appLanguage", current);
  } catch {}
  if (typeof document !== "undefined") {
    document.documentElement.lang = current === "my" ? "my" : "en";
    applyStaticLanguage();
  }
}

export function tr(text: string): string {
  if (current === "en") return text;
  return MY[text] || text;
}

export function applyStaticLanguage(): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = current === "my" ? "my" : "en";
  document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n") || "";
    if (key) el.textContent = tr(key);
  });
  document.querySelectorAll<HTMLElement>("[data-i18n-title]").forEach((el) => {
    const key = el.getAttribute("data-i18n-title") || "";
    if (!key) return;
    const text = tr(key);
    el.title = text;
    if (el.hasAttribute("aria-label")) el.setAttribute("aria-label", text);
    const img = el.querySelector("img[alt]");
    if (img) img.setAttribute("alt", text);
  });
  document
    .querySelectorAll<HTMLInputElement>("[data-i18n-placeholder]")
    .forEach((el) => {
      const key = el.getAttribute("data-i18n-placeholder") || "";
      if (key) el.placeholder = tr(key);
    });
}

if (typeof document !== "undefined") {
  document.documentElement.lang = current === "my" ? "my" : "en";
  applyStaticLanguage();
}
