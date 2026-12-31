// Live Akkhara syntax checks for the editor.
// The parser and lexer live in akkhara-lexer.ts / akkhara-parser.ts.

import { parseAkkhara } from "./akkhara-parser.ts";
export type { AkkharaLiveProblem } from "./akkhara-parser.ts";

export function checkAkkhara(text: string) {
  return parseAkkhara(text);
}
