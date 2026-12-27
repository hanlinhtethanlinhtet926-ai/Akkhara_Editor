import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['if','else','elseif','while','for','foreach','do','switch','case','break','continue','return','function','class','public','private','protected','static','final','abstract','extends','implements','interface','trait','namespace','use','new','try','catch','finally','throw','echo','print','include','require','include_once','require_once','global','var','const','as','instanceof','true','false','null','array','isset','unset','empty']);

const builtins = new Set(['strlen','substr','str_replace','array_push','array_pop','count','in_array','json_encode','json_decode','htmlspecialchars','trim','explode','implode']);

const parser = {
  name: 'php',
  startState() { return { inBlockComment: false, inString: null as string | null, inPhp: false }; },
  token(stream: any, state: any) {
    if (!state.inPhp) {
      if (stream.match(/<\?php/)) { state.inPhp = true; return 'tagName'; }
      if (stream.match(/<\?=/)) { state.inPhp = true; return 'tagName'; }
      stream.next();
      return null;
    }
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
    if (stream.match(/#/)) { stream.skipToEnd(); return 'comment'; }
    if (stream.match(/\/\*/)) { state.inBlockComment = true; return 'comment'; }
    if (stream.match(/\?>/)) { state.inPhp = false; return 'tagName'; }
    const ch = stream.peek();
    if (ch === '"' || ch === "'") { state.inString = stream.next(); return 'string'; }
    if (ch === '$') {
      stream.next();
      stream.match(/^[A-Za-z_][A-Za-z0-9_]*/);
      return 'variableName';
    }
    if (/[0-9]/.test(ch)) {
      stream.match(/^[0-9]*\.?[0-9]+/);
      return 'number';
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = stream.match(/^[A-Za-z_][A-Za-z0-9_]*/);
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

export const phpLanguage = StreamLanguage.define(parser);

export const phpHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.variableName, color: '#9CDCFE' },
  { tag: tags.labelName, color: '#DCDCAA' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.operator, color: '#D4D4D4' },
  { tag: tags.tagName, color: '#569CD6' },
]);

export const phpHighlighting = syntaxHighlighting(phpHighlight);