import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['def','class','if','elif','else','for','while','return','import','from','as','try','except','finally','with','pass','break','continue','lambda','yield','in','not','and','or','True','False','None','global','nonlocal','raise','assert','del','is']);

const builtins = new Set(['print','len','range','int','str','float','bool','list','dict','set','tuple','open','input','sum','min','max','abs','round','sorted','enumerate','zip','map','filter']);

const parser = {
  name: 'python',
  startState() { return { inString: null as string | null, triple: false }; },
  token(stream: any, state: any) {
    if (stream.eol()) { state.inString = null; state.triple = false; stream.next(); return null; }
    if (/^\\s/.test(stream.peek())) { stream.match(/^\\s+/); return null; }
    if (stream.peek() === '#') { stream.skipToEnd(); return 'comment'; }
    // strings
    const ch = stream.peek();
    if (ch === '"' || ch === "'") {
      // triple quote
      const quote = ch;
      if (stream.match(quote + quote + quote)) {
        // read until closing triple
        while (!stream.eol()) {
          if (stream.match(quote + quote + quote)) break;
          stream.next();
        }
        return 'string';
      }
      state.inString = quote;
      stream.next();
      while (!stream.eol()) {
        const c = stream.next();
        if (c === '\\\\') { stream.next(); continue; }
        if (c === state.inString) { state.inString = null; break; }
      }
      return 'string';
    }
    // numbers
    if (/[0-9]/.test(ch)) {
      stream.match(/^[0-9]*\\.?[0-9]+([eE][+-]?[0-9]+)?/);
      return 'number';
    }
    // identifiers
    if (/[A-Za-z_]/.test(ch)) {
      const m = stream.match(/^[A-Za-z_][A-Za-z0-9_]*/);
      const word = m ? m[0] : stream.next();
      if (keywords.has(word)) return 'keyword';
      if (builtins.has(word)) return 'labelName';
      return null;
    }
    // operators
    if ('=<>!+-*/%&|^~'.includes(ch)) { stream.next(); return 'operator'; }
    if ('(){}[],:.;'.includes(ch)) { stream.next(); return null; }
    stream.next();
    return null;
  }
};

export const pyLanguage = StreamLanguage.define(parser);

export const pyHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.labelName, color: '#DCDCAA' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.operator, color: '#D4D4D4' },
]);

export const pyHighlighting = syntaxHighlighting(pyHighlight);