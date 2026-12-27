import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['let','rec','mutable','match','with','if','then','else','elif','for','while','do','done','in','of','type','module','open','namespace','fun','function','try','with','finally','raise','failwith','assert','new','inherit','base','override','member','static','val','mutable','abstract','interface','class','struct','enum','exception','default','lazy','use','yield','async','return','and','or','not','true','false','null']);

const types = new Set(['int','int64','float','double','decimal','string','char','bool','unit','list','array','seq','option','Result','Map','Set','ResizeArray','Task']);

const parser = {
  name: 'fsharp',
  startState() { return { inBlockComment: false, inString: null as string | null }; },
  token(stream: any, state: any) {
    if (state.inBlockComment) {
      if (stream.match(/\*\)/)) { state.inBlockComment = false; return 'comment'; }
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
    if (stream.match(/\(\*/)) { state.inBlockComment = true; return 'comment'; }
    const ch = stream.peek();
    if (ch === '"' || ch === "'") { state.inString = stream.next(); return 'string'; }
    if (/[0-9]/.test(ch)) {
      stream.match(/^[0-9]*\.?[0-9]+([eE][+-]?[0-9]+)?[uU]?[sS]?[lL]?[yY]?/);
      return 'number';
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = stream.match(/^[A-Za-z_][A-Za-z0-9_']*/);
      const word = m ? m[0] : stream.next();
      if (keywords.has(word)) return 'keyword';
      if (types.has(word)) return 'typeName';
      return null;
    }
    if (ch === '|' && stream.peek() === '>') { stream.next(); stream.next(); return 'operator'; }
    if ('=<>!+-*/%&|^~'.includes(ch)) { stream.next(); return 'operator'; }
    if ('(){}[],:;.'.includes(ch)) { stream.next(); return null; }
    stream.next();
    return null;
  }
};

export const fsharpLanguage = StreamLanguage.define(parser);

export const fsharpHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.typeName, color: '#4EC9B0' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.operator, color: '#D4D4D4' },
]);

export const fsharpHighlighting = syntaxHighlighting(fsharpHighlight);