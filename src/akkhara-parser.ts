// Live Akkhara syntax checker.
// Phase 1: statement terminators (E002).
// Phase 2: unterminated strings (E003) and bracket pairs (E004).
// Phase 3: Myanmar statement syntax (E006–E029, E097–E099).
// Phase 4: call/library/English/typed forms (E068–E077, E084, E093–E095,
// E100–E118, E137, E150–E158, E180).

import { lexAkkhara, type Token } from "./akkhara-lexer.ts";
import { errorMessage } from "./akkhara-errors.ts";

export interface AkkharaLiveProblem {
  code: string;
  line: number;
  from: number;
  to: number;
  message: string;
}

const BLOCK_PREFIXES = new Set([
  "စမ်းရန်",
  "အကယ်၍",
  "အခြေအနေ",
  "အလုပ်",
  "ပုံသေ",
  "လုပ်ငန်း",
  "နည်းလမ်း",
  "နည်း",
  "ဖြစ်ရင်",
  "မဖြစ်ရင်",
  "မဟုတ်လျှင်",
  "ဖြစ်နေရင်",
  "မဖြစ်နေရင်",
  "နောက်ဆုံးတွင်",
  "if",
  "else",
  "while",
  "for",
  "fn",
  "function",
  "class",
  "switch",
  "match",
  "try",
  "catch",
  "finally",
]);

const BLOCK_SUFFIXES = [
  "ဖြစ်လျှင်",
  "ဖြစ်နေစဉ်",
  "ဖြစ်ရင်",
  "မဖြစ်ရင်",
  "ဖြစ်နေရင်",
  "မဖြစ်နေရင်",
  "ဖြင့်",
  "သည်",
  "စမ်းရန်",
  "နောက်ဆုံးတွင်",
];

const TYPE_NAMES = new Set(["int", "float", "str", "bool"]);

// Action verbs that take a value with "ကို" (E006).
const ACTION_VERBS = new Set(["ဖော်ပြပါ", "ပြပါ", "မေးပါ", "ပြောင်းပါ", "သုံးပါ"]);
const BUILTINS = new Set([
  "print",
  "len",
  "abs",
  "min",
  "max",
  "sqrt",
  "floor",
  "ceil",
  "round",
  "str",
  "int",
  "float",
  "bool",
  "range",
  "push",
  "append",
  "reverse",
  "pop",
  "insert",
  "remove",
  "sort",
  "contains",
  "join",
  "split",
  "find",
  "index_of",
  "starts_with",
  "ends_with",
  "replace",
  "enumerate",
  "trim",
  "upper",
  "lower",
  "sleep",
  "random",
  "color",
]);

const OPEN_BRACKETS = new Set(["(", "[", "{"]);
const CLOSE_BRACKETS = new Set([")", "]", "}"]);
const CONTINUATION_END = new Set(["{", "}", ":", ",", ";", "။"]);
const CLOSER_ONLY = new Set([")", "]", "}", ",", ";", "။"]);
const COMPARISON = new Set(["<", ">", "<=", ">=", "==", "!="]);

function expectedCloser(opener: string): string {
  return opener === "(" ? ")" : opener === "[" ? "]" : "}";
}

// True when the line is a block header that needs no terminator:
// "if (...)", "while (...)", "for (...)", "fn f(...)", "class X", "else".
function isEnglishBlockHeader(lineTokens: Token[]): boolean {
  const first = lineTokens[0];
  if (!first || first.type !== "identifier") return false;
  if (!["if", "while", "for", "fn", "class", "else", "function"].includes(first.text)) {
    return false;
  }
  return !lineTokens.some((t) => t.text === "{");
}

function lineHasNoTerminator(lineTokens: Token[]): boolean {
  const first = lineTokens[0];
  const last = lineTokens[lineTokens.length - 1];
  if (last.type === "terminator") return false;
  if (last.type === "operator") return false;
  if (last.type === "punctuation" && CONTINUATION_END.has(last.text)) {
    return false;
  }
  if (
    lineTokens.every(
      (t) => t.type === "punctuation" && CLOSER_ONLY.has(t.text),
    )
  ) {
    return false;
  }
  if (isEnglishBlockHeader(lineTokens)) return false;
  // Loop header: "i အတွက် တစ်ခုစီ(1, 4)", "x သည် xs ထဲမှ တစ်ခုစီ".
  if (lineTokens.some((t) => t.text === "တစ်ခုစီ")) return false;
  if (first.type === "identifier" && BLOCK_PREFIXES.has(first.text)) {
    return false;
  }
  if (BLOCK_SUFFIXES.some((w) => last.text.endsWith(w))) return false;
  return true;
}

function problem(
  code: string,
  line: number,
  from: number,
  to: number,
  detail?: string,
): AkkharaLiveProblem {
  return {
    code,
    line,
    from,
    to: Math.max(to, from + 1),
    message: errorMessage(code, line, detail),
  };
}

interface Frame {
  open: Token;
  // true when this opener was already reported with its closing problem
  reported: boolean;
}

function findOuter(stack: Frame[], closer: string): number {
  for (let i = stack.length - 2; i >= 0; i--) {
    if (expectedCloser(stack[i].open.text) === closer) return i;
  }
  return -1;
}

interface ConditionGroup {
  open: Token;
  inner: Token[];
  close: Token;
  after: number;
}

// The "(" group that follows a Myanmar header word, e.g. "အကယ်၍ (x > 0)".
function conditionGroup(lineTokens: Token[], start: number): ConditionGroup | null {
  if (lineTokens[start]?.text !== "(") return null;
  let depth = 0;
  for (let j = start; j < lineTokens.length; j++) {
    const c = lineTokens[j];
    if (c.type !== "punctuation") continue;
    if (c.text === "(") depth++;
    else if (c.text === ")") {
      depth--;
      if (depth === 0) {
        return {
          open: lineTokens[start],
          inner: lineTokens.slice(start + 1, j),
          close: c,
          after: j + 1,
        };
      }
    }
  }
  return null;
}

function isWellFormedCondition(inner: Token[]): boolean {
  if (inner.length < 3) return false;
  return inner.some((t) => t.type === "operator" && COMPARISON.has(t.text));
}

// Phase 3: Myanmar statement syntax on one line.
function checkMyanmarStatement(
  lineTokens: Token[],
  out: AkkharaLiveProblem[],
): void {
  const first = lineTokens[0];
  if (!first) return;
  // Function alias checks also apply when the function name is not a name (E075).
  if (
    first.type !== "identifier" &&
    !lineTokens.some((t) => t.text === "အဖြစ်")
  ) {
    return;
  }
  const line = first.line;
  const at = (i: number) => lineTokens[i];

  // "အကယ်၍" — Myanmar if
  if (first.text === "အကယ်၍") {
    if (lineTokens.length === 1) {
      out.push(problem("E011", line, first.from, first.to));
      return;
    }
    const group = conditionGroup(lineTokens, 1);
    if (!group || !isWellFormedCondition(group.inner)) {
      out.push(problem("E012", line, first.from, first.to));
      return;
    }
    const after = at(group.after);
    if (!after || after.text !== "ဖြစ်လျှင်") {
      out.push(problem("E013", line, group.close.from, group.close.to));
    }
    return;
  }

  // "အခြေအနေ" — Myanmar while
  if (first.text === "အခြေအနေ") {
    if (lineTokens.length === 1) {
      out.push(problem("E015", line, first.from, first.to));
      return;
    }
    const group = conditionGroup(lineTokens, 1);
    if (!group || !isWellFormedCondition(group.inner)) {
      out.push(problem("E016", line, first.from, first.to));
      return;
    }
    const after = at(group.after);
    if (!after || after.text !== "ဖြစ်နေစဉ်") {
      out.push(problem("E017", line, group.close.from, group.close.to));
    }
    return;
  }

  // "ပုံသေ" — class
  if (first.text === "ပုံသေ") {
    const name = at(1);
    if (!name || name.type !== "identifier") {
      out.push(problem("E025", line, first.from, first.to));
      return;
    }
    // E095: constructor params must be names: "ပုံသေ P(1) သည်".
    if (at(2)?.text === "(") {
      const group = conditionGroup(lineTokens, 2);
      if (
        group &&
        group.inner.some(
          (t) => t.type === "number" || t.type === "operator",
        )
      ) {
        out.push(problem("E095", line, group.open.from, group.close.to));
      }
    }
    // E026: header needs "သည်" or "။" after the name/constructor.
    const last = lineTokens[lineTokens.length - 1];
    const hasHeaderEnd =
      last.type === "terminator" ||
      (last.type === "identifier" && last.text === "သည်");
    if (!hasHeaderEnd) {
      out.push(problem("E026", line, last.from, last.to));
    }
    return;
  }

  // "အလုပ်" — function
  if (first.text === "အလုပ်") {
    const name = at(1);
    if (!name || name.type !== "identifier") {
      out.push(problem("E018", line, first.from, first.to));
      return;
    }
    // "အလုပ် f အတွက် <params> ဖြင့်" — "အတွက်" must be followed by params.
    if (at(2)?.text === "အတွက်") {
      const param = at(3);
      const end = lineTokens[lineTokens.length - 1];
      if (!param || param.type !== "identifier" || !/^\p{L}/u.test(param.text)) {
        out.push(problem("E019", line, at(2)!.from, at(2)!.to));
      } else if (end.text !== "ဖြင့်" && end.text !== "သည်") {
        // E020: header ends with "ဖြင့်" or "သည်".
        out.push(problem("E020", line, end.from, end.to));
      }
    }
    return;
  }

  // "ကို" alone at the start (E007): "ကို ဖော်ပြပါ။"
  if (first.text === "ကို") {
    const verb = at(1);
    if (verb && verb.type === "identifier" && ACTION_VERBS.has(verb.text)) {
      out.push(problem("E007", line, first.from, first.to));
    }
    return;
  }

  // "အသစ်" (new) form (E029): "အသစ် P();" → use P(...)
  if (first.text === "အသစ်") {
    out.push(problem("E029", line, first.from, first.to));
    return;
  }

  // E006: a value before an action verb without "ကို": "x ဖော်ပြပါ။".
  // Library imports use "သုံးပါ" after a library name; E094 reports a missing "ကို".
  if (
    !ACTION_VERBS.has(first.text) &&
    at(1)?.type === "identifier" &&
    ACTION_VERBS.has(at(1)!.text) &&
    at(1)!.text !== "သုံးပါ" &&
    at(2)?.type === "terminator"
  ) {
    out.push(problem("E006", line, first.from, first.to));
    return;
  }

  // E180: removed import spelling "နည်းပညာများ math ကို သုံးမည်။".
  if (first.text === "နည်းပညာများ") {
    out.push(problem("E180", line, first.from, first.to));
    return;
  }

  // E072: imports must be comma separated: "a, b, ကို သုံးပါ။".
  if (lineTokens.some((t) => t.text === "သုံးပါ")) {
    const libIdx = lineTokens.findIndex((t) => t.text === "ကို");
    if (libIdx > 1) {
      const between = lineTokens
        .slice(1, libIdx)
        .filter((t) => t.type !== "punctuation" || t.text === ",");
      // Tokens between the first library name and "ကို".
      const parts = between.filter((t) => t.text !== "," && t.type === "identifier");
      const commas = between.filter((t) => t.text === ",").length;
      // A trailing comma before "ကို" ("a, b, ကို") is an empty entry.
      const lastPart = between[between.length - 1];
      const trailingComma = lastPart && lastPart.text === ",";
      if (trailingComma || (parts.length > 1 && commas !== parts.length - 1)) {
        out.push(problem("E072", line, first.from, first.to));
        return;
      }
    }
  }

  // E094: library import is missing "ကို": "math သုံးပါ။".
  if (at(1)?.text === "သုံးပါ" || at(1)?.text === "သုံးမည်") {
    out.push(problem("E094", line, first.from, first.to));
    return;
  }

  // E156: Myanmar "ရွေးရန်" form is wrong: "ရွေးရန် x".
  if (first.text === "ရွေးရန်" && lineTokens.length === 2) {
    out.push(problem("E156", line, first.from, first.to));
    return;
  }

  // E093: library alias has no name after "အဖြစ်": "math အဖြစ် ကို သုံးပါ။".
  const aliasIdx = lineTokens.findIndex((t) => t.text === "အဖြစ်");
  if (aliasIdx >= 0) {
    const next = at(aliasIdx + 1);
    const before = at(aliasIdx - 1);
    const isLibImport = lineTokens.some((t) => t.text === "သုံးပါ");
    if (isLibImport) {
      // E093: "LIB အဖြစ် ကို သုံးပါ။"
      if (!next || next.text === "ကို" || next.text === "သုံးပါ") {
        out.push(problem("E093", line, at(aliasIdx)!.from, at(aliasIdx)!.to));
        return;
      }
      return;
    }
    // Function alias form: "<fn> အဖြစ် <alias>".
    if (!before || aliasIdx === 0) {
      // E075: no function name before "အဖြစ်".
      out.push(problem("E075", line, at(aliasIdx)!.from, at(aliasIdx)!.to));
      return;
    }
    // E075: a function name must start with a letter: "1 အဖြစ် a".
    if (!/^\p{L}/u.test(before.text)) {
      out.push(problem("E075", line, at(aliasIdx)!.from, at(aliasIdx)!.to));
      return;
    }
    if (!next) {
      // E076: no alias after "အဖြစ်".
      out.push(problem("E076", line, at(aliasIdx)!.from, at(aliasIdx)!.to));
      return;
    }
    // E077: aliases must be comma separated: "f အဖြစ် a b။".
    const rest = lineTokens.slice(aliasIdx + 1);
    const body = rest.filter((t) => t.type !== "terminator");
    for (let i = 1; i < body.length; i++) {
      const prev = body[i - 1];
      if (body[i].text !== "," && prev.text !== ",") {
        // Two names next to each other.
        if (body[i].type === "identifier" && prev.type === "identifier") {
          out.push(problem("E077", line, at(aliasIdx)!.from, at(aliasIdx)!.to));
          return;
        }
      }
    }
    return;
  }

// E068: assigning call has no variable name: "foo ကို လုပ်ပါ။".
  // A call form is "<fn> ကို လုပ်ပါ။" or "<fn> ကို လုပ်ရန် <arg> ဖြင့်။".
  // When "လုပ်ပါ" starts the line there is no variable name to assign to.
  if (first.text === "လုပ်ပါ" || first.text === "လုပ်ရန်") {
    out.push(problem("E068", line, first.from, first.to));
    return;
  }

  // E022: call form is wrong: "foo လုပ်ပါ။" (no "ကို").
  if (at(1)?.text === "လုပ်ပါ" || at(1)?.text === "လုပ်ရန်") {
    out.push(problem("E022", line, first.from, first.to));
    return;
  }

  // E023 / E024: "foo ကို လုပ်ရန် x" needs "ဖြင့်"; "foo ကို လုပ်ရန် ဖြင့်"
  // has no argument.
  const runIdx = lineTokens.findIndex((t) => t.text === "လုပ်ရန်");
  if (runIdx >= 0) {
    const lastNonTerm = [...lineTokens].reverse().find((t) => t.type !== "terminator");
    const end = lastNonTerm || lineTokens[lineTokens.length - 1];
    const arg = at(runIdx + 1);
    if (arg && arg.text === "ဖြင့်") {
      out.push(problem("E024", line, arg.from, arg.to));
      return;
    }
    if (end.text !== "ဖြင့်") {
      out.push(problem("E023", line, end.from, end.to));
      return;
    }
  }
}

// Phase 4: English, typed, and destructuring statement forms.
function checkEnglishStatement(
  lineTokens: Token[],
  out: AkkharaLiveProblem[],
): void {
  const first = lineTokens[0];
  if (!first) return;
  if (first.type !== "identifier" && first.text !== "[") return;
  const line = first.line;
  const at = (i: number) => lineTokens[i];
  const last = lineTokens[lineTokens.length - 1];
  // A form error and its E002 duplicate would double-underline the line.
  // Report the specific code only when the line looks like the wrong form.

  // Typed declaration: "x :int = 1;" / "pin x :int = 1;" / "x :int = ;".
  const colonIdx = lineTokens.findIndex((t) => t.text === ":");
  if (
    colonIdx >= 0 &&
    at(colonIdx - 1)?.type === "identifier" &&
    at(colonIdx + 1)?.type === "identifier"
  ) {
    const typeTok = at(colonIdx + 1);
    const eqIdx = lineTokens.findIndex((t) => t.text === "=");
    if (typeTok && typeTok.type === "identifier" && !TYPE_NAMES.has(typeTok.text)) {
      out.push(problem("E101", line, typeTok.from, typeTok.to, typeTok.text));
      return;
    }
    if (eqIdx >= 0) {
      const nextToEq = at(eqIdx + 1);
      if (!nextToEq || nextToEq.type === "terminator" || nextToEq.text === ";") {
        out.push(problem("E102", line, at(eqIdx)!.from, at(eqIdx)!.to));
        return;
      }
    }
  }
  // "int x = 1;" — a type word at the start with no ":".
  if (
    TYPE_NAMES.has(first.text) &&
    at(1)?.type === "identifier" &&
    !lineTokens.some((t) => t.text === ":")
  ) {
    out.push(problem("E100", line, first.from, first.to));
    return;
  }

  // E118: "use;" — use form is wrong.
  if (first.text === "use") {
    const rest = lineTokens.slice(1).filter((t) => t.type !== "terminator");
    if (rest.length === 0) {
      out.push(problem("E118", line, first.from, last.to));
      return;
    }
    if (rest[0].type !== "identifier") {
      out.push(problem("E118", line, first.from, last.to));
      return;
    }
    return;
  }

  // E137: "function as;".
  if (first.text === "function" && at(1)?.text === "as" && lineTokens.length <= 3) {
    out.push(problem("E137", line, first.from, last.to));
    return;
  }

  // E109: English block form is wrong: "if 1 > 0 print(1);", "fn x { }".
  if (
    (first.text === "if" ||
      first.text === "while" ||
      first.text === "for" ||
      first.text === "fn" ||
      first.text === "return") &&
    !lineTokens.some((t) => t.text === "{")
  ) {
    // "if (<cond>) { ... }" has braces. Without braces the block form is wrong.
    // A line like "if (x > 0)" that opens a block on the next line is fine.
    if (first.text === "if" || first.text === "while" || first.text === "for") {
      const group = at(1)?.text === "(" ? conditionGroup(lineTokens, 1) : null;
      const after = group ? at(group.after) : undefined;
      if (!group || (after && after.type !== "terminator")) {
        out.push(problem("E109", line, first.from, last.to));
        return;
      }
    }
    if (first.text === "fn") {
      // "fn x { }" is wrong; "fn(<params>) { }" is a lambda.
      // A named block "fn f(x) {" is fine. Missing "{" after "fn" needs help.
      if (lineTokens.length === 2 && at(1)?.type === "identifier") {
        out.push(problem("E109", line, first.from, last.to));
        return;
      }
    }
  }

  // E150: "fn x { }" — lambda form is wrong.
  if (first.text === "fn" && at(1)?.type === "identifier" && lineTokens.some((t) => t.text === "{")) {
    out.push(problem("E150", line, first.from, last.to));
    return;
  }

  // E106: print(...) form is wrong: `print("a" + );`.
  if (first.text === "print" && at(1)?.text === "(") {
    const group = conditionGroup(lineTokens, 1);
    if (group) {
      const inner = group.inner;
      const lastIn = inner[inner.length - 1];
      if (lastIn && lastIn.type === "operator") {
        out.push(problem("E106", line, first.from, last.to));
        return;
      }
    }
  }

  // E153: "switch x { }" — switch needs parentheses.
  if (first.text === "switch" && at(1)?.text !== "(" && at(1)?.text !== "{") {
    if (lineTokens.some((t) => t.text === "{")) {
      out.push(problem("E153", line, first.from, last.to));
      return;
    }
  }

  // E152: destructuring form is wrong: "[a, b = xs;".
  if (
    lineTokens[0]?.text === "[" &&
    lineTokens.some((t) => t.text === "=") &&
    !lineTokens.some((t) => t.text === "]")
  ) {
    out.push(problem("E152", line, first.from, last.to));
    return;
  }
}

// Phase 4: checks that need line context (branch bodies, class bodies).
function checkLineContext(
  lines: Token[][],
  out: AkkharaLiveProblem[],
): void {
  for (let i = 0; i < lines.length; i++) {
    const lineTokens = lines[i];
    const first = lineTokens[0];
    if (!first) continue;
    const line = first.line;
    const last = lineTokens[lineTokens.length - 1];

    // E027: class body holds something other than functions:
    // "ပုံသေ P။ x = 1; ပြီး။" — a statement between the header "။" and the
    // class end "ပြီး။" is not a "လုပ်ငန်း"/"နည်းလမ်း" method.
    if (first.text === "ပုံသေ") {
      let depth = 0;
      let headerEnded = false;
      let bodyStart = -1;
      for (let j = 1; j < lineTokens.length; j++) {
        const t = lineTokens[j];
        if (t.type === "punctuation" && t.text === "{") depth++;
        else if (t.type === "punctuation" && t.text === "}") depth--;
        else if (t.type === "terminator" && depth <= 0) {
          if (!headerEnded) {
            headerEnded = true;
            bodyStart = j + 1;
          }
        }
      }
      if (headerEnded && bodyStart >= 0 && bodyStart < lineTokens.length) {
        const next = lineTokens[bodyStart];
        if (
          next.type !== "identifier" ||
          (next.text !== "ပြီး" && next.text !== "လုပ်ငန်း" && next.text !== "နည်းလမ်း" && next.text !== "နည်း")
        ) {
          // Not a method or the class end: the class body holds a statement.
          out.push(problem("E027", line, first.from, first.to));
        }
      }
    }

    // E084: library call form is wrong: "<lib> ၏ f ...".
    // "ဖြစ်၏" is a Myanmar verb ending, not a library call.
    const libIdx = lineTokens.findIndex((t) => t.text === "၏");
    if (libIdx > 0 && lineTokens[libIdx - 1].text !== "ဖြစ်") {
      const fn = lineTokens[libIdx + 1];
      if (!fn || fn.type !== "identifier" || !lineTokens.some((t) => t.text === "(")) {
        out.push(problem("E084", line, at0(lineTokens, libIdx).from, last.to));
        return;
      }
    }

    // E157: Myanmar ternary form is wrong: "(x) ဖြစ်ရင် 1 မဟုတ်လျှင် 2".
    if (
      first.text === "(" &&
      lineTokens.some((t) => t.text === "ဖြစ်ရင်") &&
      lineTokens.some((t) => t.text === "မဟုတ်လျှင်")
    ) {
      out.push(problem("E157", line, first.from, last.to));
      return;
    }

    // E158: Myanmar destructuring form is wrong: "[a, 1] သည် xs ဖြစ်၏။".
    if (
      first.text === "[" &&
      lineTokens.some((t) => t.text === "သည်") &&
      lineTokens.some((t) => t.text === "၏")
    ) {
      const close = lineTokens.findIndex((t) => t.text === "]");
      const names = close > 0 ? lineTokens.slice(1, close) : [];
      const bad = names.some(
        (t) => t.type === "number" || t.type === "operator",
      );
      if (bad) {
        out.push(problem("E158", line, first.from, last.to));
        return;
      }
    }

    // E151: ternary is missing ":" or the else side: "x > 0 ? 1".
    const qIdx = lineTokens.findIndex((t) => t.text === "?");
    if (qIdx > 0 && !lineTokens.some((t) => t.text === ":")) {
      out.push(problem("E151", line, first.from, last.to));
      return;
    }
  }
}

function at0(lineTokens: Token[], i: number): Token {
  return lineTokens[i];
}

// Names that read as values (not builtins, keywords, libraries, or actions).
const NOT_A_VARIABLE = new Set<string>([
  "print", "println", "true", "false", "null", "none", "nil", "self", "this",
  "if", "else", "while", "for", "return", "fn", "function", "class", "switch",
  "case", "default", "break", "continue", "try", "catch", "finally", "use",
  "as", "let", "var", "const", "def", "import", "from", "in", "and", "or",
  "not", "new", "int", "float", "str", "bool", "pin", "math", "json",
  "string", "http", "request", "random", "time", "os", "file", "sys",
]);
const MYANMAR_KEYWORDS = new Set<string>([
  "ကို", "သည်", "၏", "ဖြစ်", "အတု", "တစ်ခုစီ", "ထဲ", "ထဲမှ", "ဖြစ်ရင်", "ဖြစ်လျှင်", "ဖြစ်နေစဉ်", "ဖြစ်နေရင်",
  "မဖြစ်ရင်", "မဖြစ်နေရင်", "မဟုတ်လျှင်", "နောက်ဆုံးတွင်", "ပြီး", "အကယ်၍",
  "အခြေအနေ", "အလုပ်", "ပုံသေ", "လုပ်ငန်း", "နည်းလမ်း", "နည်း", "စမ်းရန်", "ဖမ်းပါ", "အသစ်",
  "အတွက်", "ဖြင့်", "လုပ်ပါ", "လုပ်ရန်", "အဖြစ်", "သုံးပါ", "ဖော်ပြပါ", "ပြပါ",
  "မေးပါ", "ပြောင်းပါ", "ရွေးရန်", "ဖြစ်၏", "ဖြစ်သည်", "ဖြစ်ပါ", "က",
]);

// E035: underline a name that is read before it is defined.
// Best-effort scope: file level, function params, Myanmar function params,
// and for-loop names. Variables may be defined on a later line.
function checkUndefinedVariables(
  lines: Token[][],
  out: AkkharaLiveProblem[],
): void {
  if (out.some((p) => p.code === "E003")) return;
  const declared = new Set<string>();
  const skipNames = new Set<string>();
  for (const lineTokens of lines) {
    // typed declaration: "x :int = 1;" / "pin x :int = 1;"
    for (let i = 0; i < lineTokens.length; i++) {
      const t = lineTokens[i];
      const prev = lineTokens[i - 1];
      const next = lineTokens[i + 1];
      if (next && next.text === ":" && t.type === "identifier" && prev?.text !== ".") {
        declared.add(t.text);
      }
    }
    // assignment: "x = 1;" / "x += 1;"
    for (let i = 0; i < lineTokens.length; i++) {
      const t = lineTokens[i];
      const next = lineTokens[i + 1];
      const prev = lineTokens[i - 1];
      if (
        t.type === "identifier" &&
        next &&
        next.type === "operator" &&
        ["=", "+=", "-=", "*=", "/="].includes(next.text) &&
        prev?.text !== "." &&
        (i === 0 ||
          ["pin", "let", "var", "const", ";", "။", ","].includes(prev.text))
      ) {
        declared.add(t.text);
      }
    }
    // English declarations: "let x" / "const x" / "var x" / "fn f(...)"
    const first = lineTokens[0];
    // Myanmar value declaration: "<var> က <val>။".
    if (
      first &&
      first.type === "identifier" &&
      lineTokens[1]?.text === "က" &&
      lineTokens[2] &&
      lineTokens[2].type !== "terminator"
    ) {
      declared.add(first.text);
    }
    // Loop variable: "i အတွက် တစ်ခုစီ(1, 4)".
    if (first?.type === "identifier" && lineTokens.some((t) => t.text === "တစ်ခုစီ")) {
      declared.add(first.text);
    }
    // Myanmar assignment call form: "value အတွက် 10, 20 ကို add။"
    if (
      first &&
      first.type === "identifier" &&
      lineTokens[1]?.text === "အတွက်" &&
      lineTokens.some((t) => t.text === "ကို")
    ) {
      declared.add(first.text);
    }
    if (first && ["let", "var", "const"].includes(first.text)) {
      const name = lineTokens[1];
      if (name && name.type === "identifier") declared.add(name.text);
    }
    if (first && ["fn", "function", "class"].includes(first.text)) {
      const name = lineTokens[1];
      if (name && name.type === "identifier") declared.add(name.text);
    }
    // English function params: "fn add(a, b) {"
    if (first && ["fn", "function"].includes(first.text) && lineTokens[1]?.text === "(") {
      let depth = 0;
      for (let j = 1; j < lineTokens.length; j++) {
        const t = lineTokens[j];
        if (t.text === "(") depth++;
        else if (t.text === ")") depth--;
        else if (depth === 1 && t.type === "identifier") {
          const next = lineTokens[j + 1];
          if (!next || next.text === "," || next.text === ")" || next.text === ":")
            declared.add(t.text);
        }
      }
    }
    // Myanmar function params: "အလုပ် f အတွက် x, y ဖြင့်"
    if (first && first.text === "အလုပ်") {
      const name = lineTokens[1];
      if (name && name.type === "identifier") declared.add(name.text);
      const open = lineTokens.findIndex((t) => t.text === "(");
      if (open >= 0) {
        for (let j = open + 1; j < lineTokens.length; j++) {
          const t = lineTokens[j];
          if (t.text === ")") break;
          if (t.type === "identifier") declared.add(t.text);
        }
      }
      const forIdx = lineTokens.findIndex((t) => t.text === "အတွက်");
      if (forIdx >= 0) {
        for (let j = forIdx + 1; j < lineTokens.length; j++) {
          const t = lineTokens[j];
          if (t.text === "ဖြင့်" || t.text === "သည်") break;
          if (t.type === "identifier") declared.add(t.text);
        }
      }
    }
    // Class body: "ပုံသေ Point သည်" — the name is not a variable.
    if (first && first.text === "ပုံသေ") {
      const name = lineTokens[1];
      if (name && name.type === "identifier") declared.add(name.text);
    }
    // Myanmar class methods: "လုပ်ငန်း new(a, b) သည်"
    if (first && (first.text === "လုပ်ငန်း" || first.text === "နည်းလမ်း" || first.text === "နည်း")) {
      const name = lineTokens[1];
      if (name && name.type === "identifier") declared.add(name.text);
      const open = lineTokens.findIndex((t) => t.text === "(");
      if (open >= 0) {
        for (let j = open + 1; j < lineTokens.length; j++) {
          const t = lineTokens[j];
          if (t.text === ")") break;
          if (t.type === "identifier") declared.add(t.text);
        }
      }
    }
    // A condition block header reads variables: "အကယ်၍ (x > 0) ဖြစ်လျှင်".
    if (
      first &&
      (first.text === "အကယ်၍" || first.text === "အခြေအနေ" || first.text === "if" || first.text === "while")
    ) {
      for (const t of lineTokens) {
        if (t.type === "identifier") declared.add(t.text);
      }
    }
    // Library import lines are not variable declarations: "use math;".
    if (first && ["use", "import"].includes(first.text)) {
      for (const t of lineTokens) {
        if (t.type === "identifier") declared.add(t.text);
      }
    }
    // Names used on any line that already has a syntax problem are skipped
    // as definitions too, so one bad line does not cascade into E035.
    if (first && out.some((p) => p.line === first.line)) {
      for (const t of lineTokens) {
        if (t.type === "identifier") {
          declared.add(t.text);
          skipNames.add(t.line + ":" + t.from);
        }
      }
    }
    // A function name called on the same line: "foo ကို လုပ်ပါ။", "f အဖြစ် a".
    const callWord = lineTokens.find((t) => t.text === "လုပ်ပါ" || t.text === "လုပ်ရန်" || t.text === "အဖြစ်" || t.text === "၏");
    if (callWord) {
      for (const t of lineTokens) {
        if (t.type === "identifier") declared.add(t.text);
      }
    }
    // for loops: "for i in ...", "for (let i = 0; ...)"
    if (first && first.text === "for") {
      for (const t of lineTokens) {
        if (t.type === "identifier" && ["i", "j", "k", "n", "x", "item", "key", "val", "value", "index", "idx"].includes(t.text) && lineTokens.some((s) => s.text === "in" || s.text === "of")) {
          declared.add(t.text);
        }
      }
    }
  }
  for (const lineTokens of lines) {
    const first = lineTokens[0];
    if (!first) continue;
    const line = first.line;
    for (let i = 0; i < lineTokens.length; i++) {
      const t = lineTokens[i];
      if (t.type !== "identifier") continue;
      const prev = lineTokens[i - 1];
      const next = lineTokens[i + 1];
      if (prev && (prev.text === "." || prev.text === ":")) continue;
      if (next && (next.text === ":" || next.text === "(")) continue;
      // A name right after a header keyword is a name, not a value:
      // "အကယ်၍ (x > 0) ဖြစ်လျှင်", "အခြေအနေ (x)", "ပုံသေ Point", "foo ကို လုပ်ပါ။",
      // "a, b ကို သုံးပါ။", "E043 ကို ဖမ်းပါ။".
      if (prev && (BLOCK_PREFIXES.has(prev.text) || prev.text === "ကို")) continue;
      // Error code names: "E043 ကို ဖမ်းပါ။".
      if (/^E\d{3}$/.test(t.text)) continue;
      // A library import name right after "ကို" was handled above; a name
      // after "အဖြစ်" is an alias: "f အဖြစ် a, b။".
      if (prev && prev.text === "အဖြစ်") continue;
      // Word after a class header keyword: "ပုံသေ Point သည်".
      if (prev && prev.text === "ပုံသေ") continue;
      if (NOT_A_VARIABLE.has(t.text) || MYANMAR_KEYWORDS.has(t.text)) continue;
      if (BUILTINS.has(t.text)) continue;
      if (TYPE_NAMES.has(t.text)) continue;
      if (declared.has(t.text)) continue;
      // Keyword/marker tokens that a line starts with are not values.
      if (i === 0 && BLOCK_PREFIXES.has(t.text)) continue;
      // Myanmar action words at the end of a line: "... ကို ဖော်ပြပါ။"
      if (ACTION_VERBS.has(t.text)) continue;
      // The word before an action verb is the subject, not a value.
      if (next && (ACTION_VERBS.has(next.text) || next.text === "ကို")) continue;
      if (skipNames.has(line + ":" + t.from)) continue;
      if (lineTokens.some((s) => s.text === "ကို" && s !== t) && lineTokens.some((s) => s.text === "သုံးပါ")) continue;
      out.push(problem("E035", line, t.from, t.to, t.text));
    }
  }
}

// E033: a call gives a user function or class too few or too many values.
// Only names defined once in this file are checked.
const DEF_WORDS = new Set(["အလုပ်", "လုပ်ငန်း", "နည်းလမ်း", "fn", "function"]);

// Splits tokens at the commas that are not inside brackets.
function splitArgs(tokens: Token[]): Token[][] {
  const parts: Token[][] = [[]];
  let depth = 0;
  for (const t of tokens) {
    if (OPEN_BRACKETS.has(t.text)) depth++;
    else if (CLOSE_BRACKETS.has(t.text)) depth--;
    if (t.text === "," && depth === 0) parts.push([]);
    else parts[parts.length - 1].push(t);
  }
  return parts.filter((p) => p.length > 0);
}

// The tokens inside the bracket at "open", or null when it never closes.
function insideParens(tokens: Token[], open: number): Token[] | null {
  let depth = 0;
  for (let i = open; i < tokens.length; i++) {
    if (tokens[i].text === "(") depth++;
    else if (tokens[i].text === ")" && --depth === 0) return tokens.slice(open + 1, i);
  }
  return null;
}

type Arity = { min: number; max: number };

// Parameter count of a definition line, or null when it cannot be counted.
function signature(line: Token[], nameAt: number): Arity | null {
  let params: Token[] = [];
  if (line[nameAt + 1]?.text === "(") {
    const inner = insideParens(line, nameAt + 1);
    if (!inner) return null;
    params = inner;
  } else if (line[nameAt + 1]?.text === "အတွက်") {
    const end = line.findIndex((t) => t.text === "ဖြင့်" || t.text === "သည်");
    params = line.slice(nameAt + 2, end < 0 ? line.length : end);
  }
  if (params.some((t) => t.text === "." || t.text === "*")) return null;
  const parts = splitArgs(params);
  const optional = parts.filter((p) => p.some((t) => t.text === "=")).length;
  return { min: parts.length - optional, max: parts.length };
}

function checkArgCounts(lines: Token[][], out: AkkharaLiveProblem[]): void {
  const known = new Map<string, Arity | null>();
  const define = (name: string, arity: Arity | null) =>
    known.set(name, known.has(name) ? null : arity);
  let classDepth = 0;
  let waiting: string | null = null; // class whose first method is its constructor
  for (const line of lines) {
    const head = line[0]?.text;
    const opens = BLOCK_SUFFIXES.includes(line[line.length - 1]?.text) ||
      line[line.length - 1]?.text === "{";
    if (classDepth > 0) {
      if (waiting && DEF_WORDS.has(head)) {
        define(waiting, signature(line, 1));
        waiting = null;
      }
      if (head === "ပြီး" || head === "}") classDepth--;
      else if (opens) classDepth++;
    } else if (head === "နည်း" && line[1]?.type === "identifier") {
      if (line[2]?.text === "(") define(line[1].text, signature(line, 1));
      else waiting = line[1].text;
      classDepth = 1;
    } else if (DEF_WORDS.has(head) && line[1]?.type === "identifier") {
      define(line[1].text, signature(line, 1));
    }
  }

  const check = (name: Token, args: Token[]) => {
    const arity = known.get(name.text);
    if (!arity || args.some((t) => t.text === "." && t.type === "punctuation")) return;
    const given = splitArgs(args).length;
    if (given >= arity.min && given <= arity.max) return;
    const need = arity.min === arity.max ? `${arity.max}` : `${arity.min} မှ ${arity.max}`;
    out.push(problem("E033", name.line, name.from, name.to,
      `"${name.text}" အလုပ်သည် အချက် ${need} ခု လိုအပ်ပါသည်၊ ${given} ခု ပေးထားပါသည်။`));
  };

  for (const line of lines) {
    const head = line[0]?.text;
    const isDef = DEF_WORDS.has(head) || head === "နည်း";
    // "f(a, b)"
    for (let i = isDef ? 2 : 0; i < line.length; i++) {
      const prev = line[i - 1]?.text;
      if (line[i + 1]?.text !== "(" || prev === "." || prev === "၏") continue;
      const args = insideParens(line, i + 1);
      if (args) check(line[i], args);
    }
    if (isDef) continue;
    const ko = line.findIndex((t) => t.text === "ကို");
    if (ko < 1) continue;
    const from = line.findIndex((t) => t.text === "အတွက်") + 1;
    const verb = line[ko + 1]?.text;
    if (verb === "လုပ်ပါ") check(line[ko - 1], []);
    else if (verb === "လုပ်ရန်") {
      // "f ကို လုပ်ရန် a, b ဖြင့်"
      const end = line.findIndex((t) => t.text === "ဖြင့်");
      if (end > ko) check(line[ko - 1], line.slice(ko + 2, end));
    } else if (line[ko + 1] && (!line[ko + 2] || line[ko + 2].type === "terminator")) {
      // "x အတွက် a, b ကို f။"
      check(line[ko + 1], line.slice(from, ko));
    }
  }
}

// E028: a class block has no constructor ("လုပ်ငန်း new").
function checkClassConstructors(
  lines: Token[][],
  out: AkkharaLiveProblem[],
): void {
  for (let i = 0; i < lines.length; i++) {
    const lineTokens = lines[i];
    const first = lineTokens[0];
    if (!first || first.type !== "identifier" || first.text !== "ပုံသေ") {
      continue;
    }
    const name = lineTokens[1];
    if (!name || name.type !== "identifier") continue;
    // A same-line body error is already reported as E027.
    if (out.some((p) => p.code === "E027" && p.line === first.line)) continue;
    let hasConstructor = false;
    let nested = 0;
    let closed = false;
    // Same-line class: "ပုံသေ P။ ပြီး။".
    const endIdx = lineTokens.findIndex(
      (t) => t.type === "terminator" && t.text === "။",
    );
    if (endIdx >= 0 && lineTokens[endIdx + 1]?.text === "ပြီး") {
      closed = true;
    }
    for (let j = i + 1; j < lines.length && !closed; j++) {
      const t = lines[j];
      const f = t[0];
      if (!f || f.type !== "identifier") continue;
      if (f.text === "ပြီး") {
        if (nested > 0) nested--;
        else closed = true;
        continue;
      }
      if (f.text === "လုပ်ငန်း" || f.text === "နည်းလမ်း" || f.text === "နည်း") {
        if (t[1]?.text === "new") hasConstructor = true;
        const last = t[t.length - 1];
        if (last.type !== "terminator") nested++;
      }
    }
    if (closed && !hasConstructor) {
      out.push(problem("E028", name.line, name.from, name.to));
    }
  }
}

// Statement-form checks that need the whole line (builtins).
function checkStatementForm(
  lineTokens: Token[],
  out: AkkharaLiveProblem[],
): void {
  const first = lineTokens[0];
  if (!first || first.type !== "identifier") return;
  const line = first.line;

  // "<builtin>();" — builtin has no value (E010).
  if (BUILTINS.has(first.text)) {
    const p = lineTokens[1];
    const c = lineTokens[2];
    if (
      p &&
      p.type === "punctuation" &&
      p.text === "(" &&
      c &&
      c.type === "punctuation" &&
      c.text === ")"
    ) {
      out.push(problem("E010", line, p.from, p.to));
    }
  }
}

// Branch order for "ဖြစ်ရင်" / "မဖြစ်ရင်" (E097–E099) across lines.
function checkBranchOrder(lines: Token[][], out: AkkharaLiveProblem[]): void {
  let seenBranch = false;
  for (const lineTokens of lines) {
    const first = lineTokens[0];
    if (!first || first.type !== "identifier") continue;
    const isElse = first.text === "မဖြစ်ရင်" || first.text === "မဟုတ်လျှင်";
    if (isElse) {
      // E098: else with no earlier branch.
      if (!seenBranch) {
        out.push(problem("E098", first.line, first.from, first.to));
      }
      seenBranch = true;
      continue;
    }
    if (first.text === "ဖြစ်ရင်") {
      if (seenBranch) {
        // E099: a branch comes after "မဖြစ်ရင်".
        out.push(problem("E099", first.line, first.from, first.to));
        continue;
      }
      // E097: "ဖြစ်ရင်" at the start with no condition yet.
      if (lineTokens.length > 1) {
        out.push(problem("E097", first.line, first.from, first.to));
      }
      seenBranch = true;
      continue;
    }
    if (first.text === "အကယ်၍") {
      seenBranch = true;
      continue;
    }
    // "ပြီး။" (block end) resets the branch state for the next block.
    if (first.text === "ပြီး") {
      seenBranch = false;
      continue;
    }
    // A terminator-only line also closes a block.
    if (first.text === ";" || first.text === "။") {
      seenBranch = false;
      continue;
    }
  }
}

export function parseAkkhara(text: string): AkkharaLiveProblem[] {
  const { tokens, unterminatedStrings } = lexAkkhara(text);
  const out: AkkharaLiveProblem[] = [];

  // E003: unterminated string literal, range from the opening quote to the end
  // of the line.
  const e3Lines = new Set<number>();
  for (const s of unterminatedStrings) {
    out.push(problem("E003", s.line, s.from, s.to));
    e3Lines.add(s.line);
  }

  // E004: bracket pairs.
  const stack: Frame[] = [];
  for (const t of tokens) {
    if (t.type === "eof") break;
    if (t.type !== "punctuation") continue;
    if (OPEN_BRACKETS.has(t.text)) {
      stack.push({ open: t, reported: false });
      continue;
    }
    if (!CLOSE_BRACKETS.has(t.text)) continue;
    const top = stack[stack.length - 1];
    if (!top) {
      // Extra closer with no opener.
      out.push(problem("E004", t.line, t.from, t.to));
      continue;
    }
    if (expectedCloser(top.open.text) === t.text) {
      stack.pop();
      continue;
    }
    // Wrong closer.
    out.push(problem("E004", t.line, t.from, t.to));
    let outer = -1;
    if (
      stack.length >= 2 &&
      expectedCloser(stack[stack.length - 2].open.text) === t.text
    ) {
      outer = stack.length - 2;
    } else {
      outer = findOuter(stack, t.text);
    }
    if (outer >= 0) {
      if (!stack[stack.length - 1].reported) {
        const open = stack[stack.length - 1].open;
        out.push(problem("E004", open.line, open.from, open.to));
        stack[stack.length - 1].reported = true;
      }
      stack.length = outer;
      continue;
    }
    if (!top.reported) {
      out.push(problem("E004", top.open.line, top.open.from, top.open.to));
      top.reported = true;
    }
  }
  for (const frame of stack) {
    if (frame.reported) continue;
    const open = frame.open;
    out.push(problem("E004", open.line, open.from, open.to));
  }

  // E002: statement terminators, and Phase 3/4 syntax on complete lines.
  const lines: Token[][] = [];
  const complete: Token[][] = [];
  let idx = 0;
  let depth = 0;
  while (idx < tokens.length && tokens[idx].type !== "eof") {
    const line = tokens[idx].line;
    const lineTokens: Token[] = [];
    while (
      idx < tokens.length &&
      tokens[idx].type !== "eof" &&
      tokens[idx].line === line
    ) {
      lineTokens.push(tokens[idx]);
      idx++;
    }
    lines.push(lineTokens);
    const startDepth = depth;
    for (const t of lineTokens) {
      if (t.type !== "punctuation") continue;
      if (OPEN_BRACKETS.has(t.text)) depth++;
      else if (CLOSE_BRACKETS.has(t.text)) depth = Math.max(0, depth - 1);
    }
    if (startDepth > 0) continue; // continuation of a multi-line expression
    if (depth > 0) {
      // E152: unclosed destructuring "[a, b = xs;" opens a bracket with no closer.
      if (
        lineTokens[0]?.text === "[" &&
        lineTokens.some((t) => t.text === "=") &&
        !lineTokens.some((t) => t.text === "]")
      ) {
        out.push(problem("E152", line, lineTokens[0].from, lineTokens[lineTokens.length - 1].to));
      }
      continue; // opens a bracket and continues on the next line
    }
    // A line with an unterminated string already reports E003.
    if (e3Lines.has(line)) continue;

    complete.push(lineTokens);
    checkMyanmarStatement(lineTokens, out);
    checkStatementForm(lineTokens, out);
    checkEnglishStatement(lineTokens, out);

    // Block header lines need no terminator.
    const first = lineTokens[0];
    const last = lineTokens[lineTokens.length - 1];
    if (first.text === "{") continue;
    if (!lineHasNoTerminator(lineTokens)) continue;
    out.push(problem("E002", line, first.from, last.to));
  }
  checkBranchOrder(complete, out);
  checkLineContext(complete, out);
  checkClassConstructors(complete, out);
  checkUndefinedVariables(complete, out);
  checkArgCounts(complete, out);

  out.sort(
    (a, b) => a.line - b.line || a.from - b.from || a.code.localeCompare(b.code),
  );
  return out;
}
