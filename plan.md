# Plan: Highlight all Akkhara syntax errors

## Goal

Show a red wavy underline and a Myanmar message for every Akkhara syntax error
listed in `Error.md` section 4, while the user edits an `.akk` file. Keep the
existing compiler-output diagnostics for type, build, and runtime errors.

## Current state

- `src/akkhara-diag.ts` has a small live check (`checkAkkhara`). It only
  reports `E002` when a statement line has no terminator. The message is
  `E002 လိုင်း N တွင် အဆုံးမသတ် '။' မရှိပါ။`.
- `src/main.ts` has the diagnostics pipeline:
  - `collectProblems` parses compiler output (code, line, `↑` column, hint).
  - `diagnosticsFor` merges compiler problems with live problems and removes
    duplicates by `code:line`.
  - `renderProblemsPanel` shows live entries for the active `.akk` file.
  - `diagnosticRange` maps a problem to an editor range.
- `src/akkhara-lang.ts` is a tokenizer for colors only. It has no AST and
  cannot find syntax errors.
- The `akk` compiler reports only the first error and stops. Example:
  `x = 1\ny = 2` gives one `E002`. It prints a code frame
  (`line N| ...` then `↑`), but not the token width.
- The installed compiler `akk 3.1.15` rejects `x = 1။` with `E002 ... ';'`.
  `Error.md` says `;` or `။` is a valid terminator. The editor follows
  `Error.md` and treats both as valid.

So the editor needs its own live syntax checker to show all errors at once.
The compiler stays the source of truth for semantic, type, and runtime checks.

## Scope

Syntax-error codes in `Error.md` section 4:

| Group | Codes | Examples |
| --- | --- | --- |
| Lexer and statements | `E002`–`E013`, `E015`–`E029` | missing terminator, open string, bracket pair, `if`/`while`/`အလုပ်`/`ပုံသေ` forms, call forms |
| Calls and libraries | `E068`–`E077`, `E084`, `E093`–`E095` | call form, alias list, import `ကို`, class constructor |
| Branch order | `E097`–`E099` | `ဖြစ်ရင်` / `မဖြစ်ရင်` order |
| English and typed forms | `E100`–`E118`, `E137`, `E150`–`E158`, `E180` | typed declaration, ternary, destructuring, `switch`, `fn x { }` |
| Type and build checks | `E181`–`E184` | type mismatch, return type, `match` coverage |
| Warnings (optional) | `W001`, `W009` | unused variable, empty branch |

Out of live syntax scope: runtime errors in section 5 (`E030`–`E067`,
`E078`–`E099`, `E109`–`E136`, `E138`–`E149`, `E178`, `E185`). Those still come
from the compiler and keep the amber/red underline pipeline.

## Design

Use a small hand-written lexer and statement parser in TypeScript. Do not use
one regular expression per line. A token stream gives exact ranges and makes
error recovery possible, so the editor can show several errors in one file.

### 1. Lexer (`src/akkhara-lexer.ts`)

- Token shape: `{ type, text, line, from, to }` with 0-based column offsets.
- Handle Myanmar and English identifiers, numbers (Arabic and Myanmar digits),
  strings `"..."` / `'...'` with escapes, comments `#`, operators, brackets,
  `;`, `။`, `.`, `:`, `?`, `,`, `->`.
- Report lexer errors while scanning:
  - `E003` unterminated string (range: opening quote to end of line).
  - `E004` bracket pair mismatch (stack; underline the bad closer or the
    unclosed opener at end of file).
  - `E047` invalid number literal (optional; runtime code, but lexer-level).

### 2. Parser (`src/akkhara-parser.ts`)

- Parse statements and headers for both Myanmar and English syntax.
- Keep it a recognizer, not a full compiler: no type checking, no value model.
- Report errors with the range of the offending token or the missing position.
- Error recovery: on an error, record it and skip to the next `;`, `။`, `}`,
  or a newline that starts a new statement. Cap at 200 errors per file.
- Cover, in order:
  1. Statement terminator `E002` (generalize the current line check):
     statements must end with `;` or `။`; allow block headers (`စမ်းရန်`,
     `အကယ်၍ ... ဖြစ်လျှင်`, `အခြေအနေ ... ဖြစ်နေစဉ်`, `အလုပ် ... ဖြင့်`,
     `ပုံသေ ... သည်`, `မဟုတ်လျှင်`, `မဖြစ်ရင်`, `နောက်ဆုံးတွင်`, English
     `{`), bracket continuations, comments, and lines ending with an operator.
  2. `E006`–`E010` action verbs: missing `ကို`, missing value, empty `print()`.
  3. `E011`–`E013` Myanmar `if`; `E015`–`E017` Myanmar `while`.
  4. `E018`–`E024` function header and call forms.
  5. `E025`–`E029` `ပုံသေ` class, constructor, `အသစ်` form.
  6. `E068`–`E077`, `E084`, `E093`–`E095` call/library/alias forms.
  7. `E097`–`E099` branch order.
  8. `E100`–`E102`, `E109`, `E118`, `E137`, `E150`–`E158`, `E180` English and
     typed forms.
- `E181`–`E184` need type information. Keep them on the compiler path. A later
  optional phase can add simple constant/literal type checks (for example
  `x :int = "a";` → `E181`/`E103`).

### 3. Message table (`src/akkhara-errors.ts`)

- Map each code to a message template and severity.
- Copy exact Myanmar wording from `Error.md` where it is given. For `E002` use
  the editor wording: `E002 လိုင်း {line} တွင် အဆုံးမသတ် '။' မရှိပါ။`.
- Some rows in `Error.md` give only an English hint (for example `E005`,
  `E021`, `E069`). Do not guess Myanmar text. Keep those codes off until the
  wording is confirmed from the compiler registry, or show the documented
  hint as-is.

### 4. Adapter (`src/akkhara-diag.ts`)

- `checkAkkhara(text)` runs lexer + parser and returns
  `AkkharaLiveProblem[]`: `{ code, line, from, to, message, severity? }`.
- Keep the current public shape so `main.ts` needs few changes.
- Return problems sorted by line and column.

### 5. Editor integration (`src/main.ts`)

- `diagnosticsFor` already merges live and compiler problems per view. Keep
  it. Ensure live problems are computed for both main and split views from each
  view's own document text.
- `renderProblemsPanel` lists live problems for the active file. Add severity
  styling later if warnings are included.
- Deduplicate on `code:line:from` so a compiler `E002` does not double the
  live `E002`; keep the live Myanmar message.
- Debounce parsing on large files (for example 120 ms after the last
  keystroke). Akkhara files are small, so most edits should stay under 10 ms.
- Do not change non-`.akk` files.

## Phases

1. **Phase 1 – Foundation**
   - Add lexer, token types, and message table skeleton.
   - Move current `E002` rule into the parser; add string, comment, bracket,
     and block-header awareness.
   - Add a fixture runner for syntax cases.
2. **Phase 2 – Lexer rules**
   - `E003` unterminated string, `E004` bracket mismatch.
   - Multiple lexical errors in one file with recovery.
3. **Phase 3 – Myanmar statement syntax**
   - `E006`–`E029`, `E097`–`E099`.
   - Exact ranges for missing words (underline the token before or at the
     missing position).
4. **Phase 4 – Call, library, English, and typed forms**
   - `E068`–`E077`, `E084`, `E093`–`E095`.
   - `E100`–`E118`, `E137`, `E150`–`E158`, `E180`.
5. **Phase 5 – Compiler-backed checks and polish**
   - Keep compiler output for `E181`–`E184`, runtime codes, and warnings.
   - Parse library-file paths from compiler output so included files map to the
     right tab.
   - Optional: background `akk` check on save to get type errors before Run.
   - Optional: error count in the status bar; amber underline for warnings.

## Test plan

- Fixture table from `Error.md` section 4: each example source must produce
  the expected code and underlined span. Include the editor `E002` message.
- Multi-error file: `x = 1\ny = 2` shows two `E002` underlines. The compiler
  alone would show only one.
- Valid samples must show no errors:
  `x :int = 1;\nprint(x);`, `x = 1။`, the `စမ်းရန် ... ပြီး။` sample, and
  block headers (`အကယ်၍ ... ဖြစ်လျှင်`, `အလုပ် ... ဖြင့်`, `ပုံသေ ... သည်`).
- Run the app with remote debugging and check: wavy underline, hover tooltip
  text, Problems panel entries, clicking a panel entry jumps to the line, and
  no duplicate entries after Run.
- Confirm `npm run build` passes and the console has no errors.

## Risks and decisions

- **Parser drift:** a TS parser can disagree with the compiler. Keep rules
  conservative: report only when sure; use `Error.md` fixtures; compiler stays
  the final authority for build and run.
- **Missing message text:** `Error.md` has English hints for some codes. Get
  the exact Myanmar wording before enabling those rules.
- **Compiler stops at first error:** live linter is required for showing all
  errors at once.
- **Terminator mismatch:** the installed `akk 3.1.15` rejects `။` for
  `x = 1။`. Decide whether the editor keeps accepting `။` per `Error.md` or
  follows the compiler until the compiler is updated.
- **No new dependency:** keep the checker in plain TypeScript.

## Files

- Add: `src/akkhara-lexer.ts`, `src/akkhara-parser.ts`, `src/akkhara-errors.ts`.
- Update: `src/akkhara-diag.ts`, `src/main.ts` (only if wiring changes).
- Keep updated: `src/styles.css` wavy underline styles.
- Update docs: `knowledge.md` with the linter behavior and test command.
