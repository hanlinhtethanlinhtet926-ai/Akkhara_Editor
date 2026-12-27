import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['const','let','var','function','return','if','else','for','while','do','switch','case','break','continue','new','this','class','extends','import','export','from','default','try','catch','finally','throw','async','await','of','in','typeof','instanceof','null','undefined','true','false']);

const builtins = new Set(['console','Math','JSON','Array','Object','String','Number','Boolean','Promise','setTimeout','setInterval']);

const parser = {
  name: 'javascript',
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
    if (ch === '"' || ch === "'" || ch === '`') { state.inString = stream.next(); return 'string'; }
    if (/[0-9]/.test(ch)) {
      stream.match(/^[0-9]*\.?[0-9]+([eE][+-]?[0-9]+)?/);
      return 'number';
    }
    if (/[A-Za-z_$]/.test(ch)) {
      const m = stream.match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
      const word = m ? m[0] : stream.next();
      if (keywords.has(word)) return 'keyword';
      if (builtins.has(word)) return 'labelName';
      return null;
    }
    if ('=<>!+-*/%&|^~'.includes(ch)) { stream.next(); return 'operator'; }
    if ('(){}[],:;.'.includes(ch)) { stream.next(); return null; }
    stream.next();
    return null;
  }
};

export const jsLanguage = StreamLanguage.define(parser);

export const jsHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.labelName, color: '#DCDCAA' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.operator, color: '#D4D4D4' },
]);

export const jsHighlighting = syntaxHighlighting(jsHighlight);