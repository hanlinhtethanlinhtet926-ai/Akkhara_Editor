import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const parser = {
  name: 'json',
  startState() { return { inString: false }; },
  token(stream: any, state: any) {
    if (state.inString) {
      if (stream.peek() === '\\') { stream.next(); stream.next(); return 'string'; }
      if (stream.peek() === '"') { stream.next(); state.inString = false; return 'string'; }
      stream.next();
      return 'string';
    }
    if (stream.eol()) { stream.next(); return null; }
    if (/^\\s/.test(stream.peek())) { stream.match(/^\\s+/); return null; }
    const ch = stream.peek();
    if (ch === '"') { state.inString = true; stream.next(); return 'string'; }
    if (/[0-9-]/.test(ch)) {
      stream.match(/^-?[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?/);
      return 'number';
    }
    if (/[A-Za-z]/.test(ch)) {
      const m = stream.match(/^[A-Za-z]+/);
      const word = m ? m[0] : stream.next();
      if (word === 'true' || word === 'false') return 'bool';
      if (word === 'null') return 'null';
      return null;
    }
    if ('{}[],:'.includes(ch)) { stream.next(); return 'punctuation'; }
    stream.next();
    return null;
  }
};

export const jsonLanguage = StreamLanguage.define(parser);

export const jsonHighlight = HighlightStyle.define([
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.bool, color: '#569CD6' },
  { tag: tags.null, color: '#569CD6' },
  { tag: tags.punctuation, color: '#D4D4D4' },
]);

export const jsonHighlighting = syntaxHighlighting(jsonHighlight);