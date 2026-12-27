import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['if','elseif','else','for','while','break','continue','function','return','end','do','begin','let','const','global','local','module','using','import','export','struct','mutable','abstract','primitive','type','macro','quote','try','catch','finally','throw','in','isa','where','true','false','nothing']);

const types = new Set(['Int','Int8','Int16','Int32','Int64','UInt','UInt8','UInt16','UInt32','UInt64','Float16','Float32','Float64','Bool','Char','String','Any','Nothing','Missing','Vector','Matrix','Array','Dict','Set','Tuple','NamedTuple','Complex','Rational']);

const parser = {
  name: 'julia',
  startState() { return { inBlockComment: false, inString: null as string | null, inCmd: false }; },
  token(stream: any, state: any) {
    if (state.inBlockComment) {
      if (stream.match(/=#/)) { state.inBlockComment = false; return 'comment'; }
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
    if (stream.match(/#=/)) { state.inBlockComment = true; return 'comment'; }
    if (stream.peek() === '#') { stream.skipToEnd(); return 'comment'; }
    const ch = stream.peek();
    if (ch === '"' || ch === "'") { state.inString = stream.next(); return 'string'; }
    if (ch === '`') { state.inString = stream.next(); return 'string'; }
    if (/[0-9]/.test(ch)) {
      stream.match(/^[0-9][0-9_]*(\.[0-9_]+)?([eE][+-]?[0-9_]+)?[fF]?/);
      return 'number';
    }
    if (/[A-Za-z_!]/.test(ch)) {
      const m = stream.match(/^[A-Za-z_!][A-Za-z0-9_!]*/);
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

export const juliaLanguage = StreamLanguage.define(parser);

export const juliaHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.typeName, color: '#4EC9B0' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.operator, color: '#D4D4D4' },
]);

export const juliaHighlighting = syntaxHighlighting(juliaHighlight);