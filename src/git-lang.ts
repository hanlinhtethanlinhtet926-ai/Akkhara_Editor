import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const parser = {
  name: 'git',
  startState() { return {}; },
  token(stream: any, _state: any) {
    if (stream.eol()) { stream.next(); return null; }
    if (/^\\s/.test(stream.peek())) { stream.match(/^\\s+/); return null; }
    if (stream.peek() === '#') { stream.skipToEnd(); return 'comment'; }
    if (stream.peek() === '!') { stream.next(); return 'keyword'; }
    if (stream.match(/^\\[.+\\]$/)) return 'tagName';
    // section header like [core]
    if (stream.peek() === '[') {
      stream.next();
      while (!stream.eol() && stream.peek() !== ']') stream.next();
      if (stream.peek() === ']') stream.next();
      return 'tagName';
    }
    const ch = stream.peek();
    if (ch === '"' || ch === "'") {
      let q = stream.next();
      while (!stream.eol() && stream.peek() !== q) stream.next();
      if (stream.peek() === q) stream.next();
      return 'string';
    }
    if (/[A-Za-z0-9_.*?/]/.test(ch)) {
      stream.match(/^[A-Za-z0-9_.*?/\-]+/);
      return null;
    }
    stream.next();
    return null;
  }
};

export const gitLanguage = StreamLanguage.define(parser);

export const gitHighlight = HighlightStyle.define([
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.keyword, color: '#C586C0' },
  { tag: tags.tagName, color: '#569CD6' },
  { tag: tags.string, color: '#CE9178' },
]);

export const gitHighlighting = syntaxHighlighting(gitHighlight);