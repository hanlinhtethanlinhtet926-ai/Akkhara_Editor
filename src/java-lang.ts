import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['class','interface','enum','extends','implements','public','private','protected','static','final','abstract','void','return','if','else','for','while','do','switch','case','break','continue','new','this','super','import','package','try','catch','finally','throw','throws','instanceof','null','true','false']);

const types = new Set(['int','long','short','byte','float','double','char','boolean','String','Object','List','Map','Set','ArrayList','HashMap']);

const parser = {
  name: 'java',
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
    if (stream.match(/\/\//)) { stream.skipToEnd(); return 'comment'; }
    if (stream.match(/\/\*/)) { state.inBlockComment = true; return 'comment'; }
    const ch = stream.peek();
    if (ch === '"' || ch === "'") { state.inString = stream.next(); return 'string'; }
    if (/[0-9]/.test(ch)) {
      stream.match(/^[0-9]*\.?[0-9]+([eE][+-]?[0-9]+)?[fFdDlL]?/);
      return 'number';
    }
    if (/[A-Za-z_$]/.test(ch)) {
      const m = stream.match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
      const word = m ? m[0] : stream.next();
      if (keywords.has(word)) return 'keyword';
      if (types.has(word)) return 'typeName';
      return null;
    }
    if ('=<>!+-*/%&|^~'.includes(ch)) { stream.next(); return 'operator'; }
    if ('(){}[],:;.'.includes(ch)) { stream.next(); return null; }
    stream.next();
    return null;
  }
};

export const javaLanguage = StreamLanguage.define(parser);

export const javaHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.typeName, color: '#4EC9B0' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.operator, color: '#D4D4D4' },
]);

export const javaHighlighting = syntaxHighlighting(javaHighlight);