import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['class','struct','interface','enum','namespace','using','public','private','protected','internal','static','readonly','const','virtual','override','abstract','sealed','partial','async','await','return','if','else','for','foreach','while','do','switch','case','break','continue','new','this','base','true','false','null','var','let','get','set','value','throw','try','catch','finally','delegate','event','property']);

const types = new Set(['int','long','short','byte','float','double','decimal','char','bool','string','object','void','Task','List','Dictionary','IEnumerable','IList','ICollection','DateTime','Guid']);

const parser = {
  name: 'csharp',
  startState() { return { inBlockComment: false, inString: null as string | null, inVerbatim: false }; },
  token(stream: any, state: any) {
    if (state.inBlockComment) {
      if (stream.match(/\*\//)) { state.inBlockComment = false; return 'comment'; }
      stream.next();
      return 'comment';
    }
    if (state.inString) {
      if (state.inVerbatim) {
        if (stream.peek() === '"') {
          stream.next();
          if (stream.peek() === '"') { stream.next(); return 'string'; }
          state.inString = null; state.inVerbatim = false;
          return 'string';
        }
        stream.next();
        return 'string';
      }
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
    if (ch === '@' && stream.match(/^@"([^"]|"")*"/)) {
      // verbatim string handled above? fallback
      return 'string';
    }
    if (ch === '"' || ch === "'") {
      if (ch === '"' && stream.match(/^@"/)) {
        state.inVerbatim = true;
        state.inString = '"';
        stream.next(); stream.next();
        return 'string';
      }
      state.inString = stream.next();
      return 'string';
    }
    if (/[0-9]/.test(ch)) {
      stream.match(/^[0-9]*\.?[0-9]+([eE][+-]?[0-9]+)?[fFdDmMuUlL]*/);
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

export const csharpLanguage = StreamLanguage.define(parser);

export const csharpHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.typeName, color: '#4EC9B0' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.operator, color: '#D4D4D4' },
]);

export const csharpHighlighting = syntaxHighlighting(csharpHighlight);