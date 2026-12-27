import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const parser = {
  name: 'css',
  startState() { return { inBlockComment: false, inString: null as string | null }; },
  token(stream: any, state: any) {
    if (state.inBlockComment) {
      if (stream.match(/\*\//)) { state.inBlockComment = false; return 'comment'; }
      stream.next();
      return 'comment';
    }
    if (state.inString) {
      if (stream.peek() === '\\') { stream.next(); stream.next(); return 'string'; }
      if (stream.peek() === state.inString) { stream.next(); state.inString = null; return 'string'; }
      stream.next();
      return 'string';
    }
    if (stream.eol()) { stream.next(); return null; }
    if (/^\\s/.test(stream.peek())) { stream.match(/^\\s+/); return null; }
    if (stream.match(/\/\*/)) { state.inBlockComment = true; return 'comment'; }
    const ch = stream.peek();
    if (ch === '"' || ch === "'") { state.inString = stream.next(); return 'string'; }
    if (ch === '{' || ch === '}' || ch === ';' || ch === ':' || ch === ',' ) { stream.next(); return 'punctuation'; }
    if (/[0-9]/.test(ch)) {
      stream.match(/^[0-9]*\.?[0-9]+(px|em|rem|%|vh|vw|s|ms)?/);
      return 'number';
    }
    if (ch === '#') {
      if (stream.match(/^#[0-9a-fA-F]{3,8}/)) return 'string';
    }
    if (/[A-Za-z_-]/.test(ch)) {
      stream.match(/^[A-Za-z_-][A-Za-z0-9_-]*/);
      return 'propertyName';
    }
    stream.next();
    return null;
  }
};

export const cssLanguage = StreamLanguage.define(parser);

export const cssHighlight = HighlightStyle.define([
  { tag: tags.propertyName, color: '#9CDCFE' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.tagName, color: '#D7BA7D' },
  { tag: tags.punctuation, color: '#D4D4D4' },
]);

export const cssHighlighting = syntaxHighlighting(cssHighlight);