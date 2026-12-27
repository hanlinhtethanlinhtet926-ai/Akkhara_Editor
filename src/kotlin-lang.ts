import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['fun','val','var','class','object','interface','enum','sealed','data','abstract','open','final','override','private','protected','public','internal','companion','init','constructor','if','else','when','for','while','do','break','continue','return','throw','try','catch','finally','is','as','in','!in','as?','null','true','false','this','super','typeof','package','import','typealias','where','by','get','set','field','property','receiver','param','setparam','delegate','dynamic','suspend','tailrec','operator','infix','external','annotation','crossinline','noinline','reified','expect','actual','const','lateinit','lazy']);

const types = new Set(['Int','Long','Short','Byte','Float','Double','Char','Boolean','String','Unit','Any','Nothing','Array','List','Map','Set','MutableList','MutableMap','MutableSet','Pair','Triple','Result']);

const parser = {
  name: 'kotlin',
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
      if (stream.peek() === '$') {
        stream.next();
        if (stream.peek() === '{') {
          stream.next();
          let depth = 1;
          while (!stream.eol() && depth > 0) {
            const c = stream.next();
            if (c === '{') depth++;
            else if (c === '}') depth--;
          }
          return 'variableName';
        }
        stream.match(/^[A-Za-z_][A-Za-z0-9_]*/);
        return 'variableName';
      }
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
      stream.match(/^[0-9][0-9_]*(\.[0-9_]+)?([eE][+-]?[0-9_]+)?[uU]?[lL]?[fF]?/);
      return 'number';
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = stream.match(/^[A-Za-z_][A-Za-z0-9_]*/);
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

export const kotlinLanguage = StreamLanguage.define(parser);

export const kotlinHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.typeName, color: '#4EC9B0' },
  { tag: tags.variableName, color: '#9CDCFE' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.operator, color: '#D4D4D4' },
]);

export const kotlinHighlighting = syntaxHighlighting(kotlinHighlight);