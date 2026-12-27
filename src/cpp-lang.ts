import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['if','else','for','while','do','switch','case','break','continue','return','class','struct','enum','union','namespace','template','typename','public','private','protected','virtual','override','static','const','constexpr','inline','friend','operator','new','delete','this','using','typedef','auto','decltype','noexcept','throw','try','catch','sizeof','alignof','nullptr','true','false']);

const types = new Set(['int','long','short','char','float','double','bool','void','size_t','string','vector','map','set','pair','unique_ptr','shared_ptr','weak_ptr']);

const parser = {
  name: 'cpp',
  startState() { return { inBlockComment: false, inString: null as string | null, inPreproc: false }; },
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
    if (stream.eol()) { stream.next(); state.inPreproc = false; return null; }
    if (/^\\s/.test(stream.peek())) { stream.match(/^\\s+/); return null; }
    if (stream.match(/\/\//)) { stream.skipToEnd(); return 'comment'; }
    if (stream.match(/\/\*/)) { state.inBlockComment = true; return 'comment'; }
    if (stream.peek() === '#') {
      stream.skipToEnd();
      return 'meta';
    }
    const ch = stream.peek();
    if (ch === '"' || ch === "'") { state.inString = stream.next(); return 'string'; }
    if (/[0-9]/.test(ch)) {
      stream.match(/^[0-9]*\.?[0-9]+([eE][+-]?[0-9]+)?[uUlLfF]*/);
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

export const cppLanguage = StreamLanguage.define(parser);

export const cppHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.typeName, color: '#4EC9B0' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.meta, color: '#C586C0' },
  { tag: tags.operator, color: '#D4D4D4' },
]);

export const cppHighlighting = syntaxHighlighting(cppHighlight);