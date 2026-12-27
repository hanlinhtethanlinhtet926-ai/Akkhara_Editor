import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['fn','let','mut','const','static','struct','enum','impl','trait','pub','mod','use','crate','self','super','match','if','else','for','while','loop','return','break','continue','as','in','where','unsafe','async','await','move','ref','type','trait','dyn','extern','box','macro_rules']);

const types = new Set(['i8','i16','i32','i64','i128','isize','u8','u16','u32','u64','u128','usize','f32','f64','bool','char','str','String','Vec','Option','Result','Box','Rc','Arc']);

const parser = {
  name: 'rust',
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
    if (ch === '"') {
      state.inString = stream.next();
      return 'string';
    }
    if (ch === "'") {
      stream.next();
      stream.match(/^[a-zA-Z_][a-zA-Z0-9_]*/);
      return 'labelName';
    }
    if (/[0-9]/.test(ch)) {
      stream.match(/^[0-9][0-9_]*(\.[0-9_]+)?([eE][+-]?[0-9_]+)?(u8|u16|u32|u64|u128|usize|i8|i16|i32|i64|i128|isize|f32|f64)?/);
      return 'number';
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = stream.match(/^[A-Za-z_][A-Za-z0-9_]*/);
      const word = m ? m[0] : stream.next();
      if (keywords.has(word)) return 'keyword';
      if (types.has(word)) return 'typeName';
      // macro detection: word! 
      if (stream.peek() === '!') return 'labelName';
      return null;
    }
    if ('=<>!+-*/%&|^~'.includes(ch)) { stream.next(); return 'operator'; }
    if ('(){}[],:;.'.includes(ch)) { stream.next(); return null; }
    stream.next();
    return null;
  }
};

export const rsLanguage = StreamLanguage.define(parser);

export const rsHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.typeName, color: '#4EC9B0' },
  { tag: tags.labelName, color: '#DCDCAA' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.operator, color: '#D4D4D4' },
]);

export const rsHighlighting = syntaxHighlighting(rsHighlight);