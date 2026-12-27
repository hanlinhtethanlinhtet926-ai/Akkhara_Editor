import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const parser = {
  name: 'html',
  startState() { return { inTag: false, inComment: false, inString: null as string | null }; },
  token(stream: any, state: any) {
    if (state.inComment) {
      if (stream.match(/-->/)) { state.inComment = false; return 'comment'; }
      stream.next();
      return 'comment';
    }
    if (state.inString) {
      if (stream.peek() === state.inString) { stream.next(); state.inString = null; return 'string'; }
      stream.next();
      return 'string';
    }
    if (stream.match(/<!--/)) { state.inComment = true; return 'comment'; }
    if (stream.peek() === '<') {
      state.inTag = true;
      stream.next();
      if (stream.match(/^[A-Za-z][A-Za-z0-9-]*/)) return 'tagName';
      return 'tagName';
    }
    if (state.inTag) {
      if (stream.peek() === '>') { stream.next(); state.inTag = false; return 'tagName'; }
      if (stream.match(/^\\s+/)) return null;
      if (stream.match(/^[A-Za-z-]+/)) return 'attributeName';
      const ch = stream.peek();
      if (ch === '"' || ch === "'") { state.inString = stream.next(); return 'string'; }
      stream.next();
      return 'tagName';
    }
    stream.next();
    return null;
  }
};

export const htmlLanguage = StreamLanguage.define(parser);

export const htmlHighlight = HighlightStyle.define([
  { tag: tags.tagName, color: '#569CD6' },
  { tag: tags.attributeName, color: '#9CDCFE' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.comment, color: '#6A9955' },
]);

export const htmlHighlighting = syntaxHighlighting(htmlHighlight);