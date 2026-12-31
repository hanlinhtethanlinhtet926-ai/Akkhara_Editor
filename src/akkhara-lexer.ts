// Tokenizer for Akkhara source. Positions are 0-based UTF-16 offsets inside a
// line, matching CodeMirror line offsets.

export type TokenType =
  | "identifier"
  | "number"
  | "string"
  | "operator"
  | "punctuation"
  | "terminator"
  | "eof";

export interface Token {
  type: TokenType;
  text: string;
  line: number;
  from: number;
  to: number;
}

export interface LexResult {
  tokens: Token[];
  unterminatedStrings: Token[];
  lastLine: number;
}

function isMyanmarLetter(c: string): boolean {
  const code = c.charCodeAt(0);
  if (code >= 0x104a && code <= 0x104f) return false;
  if (code === 0x10fb) return false;
  return (
    (code >= 0x1000 && code <= 0x109f) ||
    (code >= 0xaa60 && code <= 0xaa7f) ||
    (code >= 0xa9e0 && code <= 0xa9ff)
  );
}

function isIdentStart(c: string): boolean {
  return /[A-Za-z_]/.test(c) || isMyanmarLetter(c);
}

function isIdentPart(c: string): boolean {
  return /[A-Za-z0-9_]/.test(c) || isMyanmarLetter(c);
}

function isDigit(c: string): boolean {
  return /[0-9]/.test(c) || (c >= "၀" && c <= "၉");
}

// Myanmar combining marks, signs, and the extension "၍" (U+104D) continue a
// word that already has a letter. So "အကယ်၍" is one token, not "အကယ်" + "၍".
function isMyanmarContinuation(c: string): boolean {
  const code = c.charCodeAt(0);
  return (
    (code >= 0x102b && code <= 0x103e) ||
    code === 0x104d ||
    (code >= 0x105e && code <= 0x1060) ||
    (code >= 0x1082 && code <= 0x108d)
  );
}

function isWordSign(c: string): boolean {
  const code = c.charCodeAt(0);
  return code === 0x104b || code === 0x104a || code === 0x104c;
}

const TWO_CHAR_OPERATORS = new Set([
  "==",
  "!=",
  "<=",
  ">=",
  "**",
  "//",
  "->",
  "&&",
  "||",
  "+=",
  "-=",
  "*=",
  "/=",
]);

export function lexAkkhara(text: string): LexResult {
  const tokens: Token[] = [];
  const unterminatedStrings: Token[] = [];
  let line = 1;
  let col = 0;
  let i = 0;
  const n = text.length;

  while (i < n) {
    const ch = text[i];
    if (ch === "\r") {
      i++;
      continue;
    }
    if (ch === "\n") {
      i++;
      line++;
      col = 0;
      continue;
    }
    if (ch === " " || ch === "\t" || ch === "\u00a0") {
      i++;
      col++;
      continue;
    }
    if (ch === "#") {
      while (i < n && text[i] !== "\n" && text[i] !== "\r") {
        i++;
        col++;
      }
      continue;
    }

    const start = i;
    const startCol = col;

    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      col++;
      while (i < n && text[i] !== quote && text[i] !== "\n" && text[i] !== "\r") {
        if (
          text[i] === "\\" &&
          i + 1 < n &&
          text[i + 1] !== "\n" &&
          text[i + 1] !== "\r"
        ) {
          i += 2;
          col += 2;
        } else {
          i++;
          col++;
        }
      }
      const closed = i < n && text[i] === quote;
      if (closed) {
        i++;
        col++;
      }
      const token: Token = {
        type: "string",
        text: text.slice(start, i),
        line,
        from: startCol,
        to: col,
      };
      tokens.push(token);
      if (!closed) unterminatedStrings.push(token);
      continue;
    }

    if (isDigit(ch)) {
      i++;
      col++;
      while (i < n && isDigit(text[i])) {
        i++;
        col++;
      }
      if (text[i] === "." && isDigit(text[i + 1] || "")) {
        i++;
        col++;
        while (i < n && isDigit(text[i])) {
          i++;
          col++;
        }
      }
      tokens.push({
        type: "number",
        text: text.slice(start, i),
        line,
        from: startCol,
        to: col,
      });
      continue;
    }

    if (isIdentStart(ch)) {
      const origStart = start;
      i++;
      col++;
      while (i < n && isIdentPart(text[i])) {
        i++;
        col++;
      }
      // Myanmar marks and signs continue a word that already has a letter:
      // "အကယ်၍" must be one token, not "အကယ်" + "၍".
      while (i < n && isMyanmarContinuation(text[i])) {
        i++;
        col++;
      }
      // Action verbs are written with the Myanmar section sign: "ဖော်ပြပါ။".
      // Keep the verb token as "ဖော်ပြပါ" so verbs match without the sign.
      let end = i;
      while (end > start && isWordSign(text[end - 1])) end--;
      // A leading "၏" (U+104F) is its own possessive token: "ဖြစ်၏" → "ဖြစ်" + "၏".
      let wordStart = start;
      let wordEnd = end;
      while (wordStart < wordEnd && isWordSign(text[wordStart])) {
        tokens.push({
          type: "punctuation",
          text: text[wordStart],
          line,
          from: startCol + (wordStart - origStart),
          to: startCol + (wordStart - origStart) + 1,
        });
        wordStart++;
      }
      if (wordStart < wordEnd) {
        tokens.push({
          type: "identifier",
          text: text.slice(wordStart, wordEnd),
          line,
          from: startCol + (wordStart - origStart),
          to: startCol + (wordEnd - origStart),
        });
      }
      continue;
    }

    if (ch === ";" || ch === "။") {
      i++;
      col++;
      tokens.push({
        type: "terminator",
        text: ch,
        line,
        from: startCol,
        to: col,
      });
      continue;
    }

    const two = text.slice(i, i + 2);
    if (TWO_CHAR_OPERATORS.has(two)) {
      i += 2;
      col += 2;
      tokens.push({
        type: "operator",
        text: two,
        line,
        from: startCol,
        to: col,
      });
      continue;
    }

    if ("+-*/%<>=!&|".includes(ch)) {
      i++;
      col++;
      tokens.push({
        type: "operator",
        text: ch,
        line,
        from: startCol,
        to: col,
      });
      continue;
    }

    if ("(){}[],.:?".includes(ch)) {
      i++;
      col++;
      tokens.push({
        type: "punctuation",
        text: ch,
        line,
        from: startCol,
        to: col,
      });
      continue;
    }

    // Unknown character: keep it as punctuation so positions stay aligned.
    i++;
    col++;
    tokens.push({
      type: "punctuation",
      text: ch,
      line,
      from: startCol,
      to: col,
    });
  }

  tokens.push({
    type: "eof",
    text: "",
    line,
    from: col,
    to: col,
  });
  return { tokens, unterminatedStrings, lastLine: line };
}
