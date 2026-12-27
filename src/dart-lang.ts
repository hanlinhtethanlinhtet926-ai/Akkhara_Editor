import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['if','else','for','while','do','switch','case','break','continue','return','class','extends','implements','with','mixin','abstract','final','const','var','dynamic','void','new','this','super','import','export','library','part','of','as','is','in','try','catch','finally','throw','rethrow','async','await','yield','get','set','factory','operator','typedef','static','late','required','covariant']);

const types = new Set(['int','double','num','String','bool','List','Map','Set','Future','Stream','Object','dynamic','var','void','Null','Never']);

const parser = {
  name: 'dart',
  startState() { return { inBlockComment: false, inString: null as string | null, inInterp: false }; },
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
      stream.match(/^[0-9]*\.?[0-9]+([eE][+-]?[0-9]+)?/);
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

export const dartLanguage = StreamLanguage.define(parser);

export const dartHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.typeName, color: '#4EC9B0' },
  { tag: tags.variableName, color: '#9CDCFE' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.operator, color: '#D4D4D4' },
]);

export const dartHighlighting = syntaxHighlighting(dartHighlight);