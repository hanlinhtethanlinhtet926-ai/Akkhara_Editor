import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['if','then','else','elif','fi','for','while','do','done','case','esac','in','function','return','exit','export','local','readonly','declare','unset','shift','source','alias','unalias','trap','eval','exec','test','true','false']);

const parser = {
  name: 'shell',
  startState() { return { inString: null as string | null }; },
  token(stream: any, state: any) {
    if (state.inString) {
      if (stream.peek() === '\\') { stream.next(); stream.next(); return 'string'; }
      if (stream.peek() === state.inString) { stream.next(); state.inString = null; return 'string'; }
      stream.next();
      return 'string';
    }
    if (stream.eol()) { stream.next(); return null; }
    if (/^\\s/.test(stream.peek())) { stream.match(/^\\s+/); return null; }
    if (stream.peek() === '#') { stream.skipToEnd(); return 'comment'; }
    const ch = stream.peek();
    if (ch === '"' || ch === "'") { state.inString = stream.next(); return 'string'; }
    if (ch === '$') {
      stream.next();
      if (stream.peek() === '{' || stream.peek() === '(') {
        stream.next();
        // read until matching close (simple)
        let depth = 1;
        while (!stream.eol() && depth > 0) {
          const c = stream.next();
          if (c === '{' || c === '(') depth++;
          else if (c === '}' || c === ')') depth--;
        }
        return 'variableName';
      }
      stream.match(/^[A-Za-z_][A-Za-z0-9_]*/);
      return 'variableName';
    }
    if (/[0-9]/.test(ch)) {
      stream.match(/^[0-9]+/);
      return 'number';
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = stream.match(/^[A-Za-z_][A-Za-z0-9_-]*/);
      const word = m ? m[0] : stream.next();
      if (keywords.has(word)) return 'keyword';
      return null;
    }
    if ('=<>!+-*/%&|^~'.includes(ch)) { stream.next(); return 'operator'; }
    if ('(){}[],:;.'.includes(ch)) { stream.next(); return null; }
    stream.next();
    return null;
  }
};

export const shLanguage = StreamLanguage.define(parser);

export const shHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.variableName, color: '#9CDCFE' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.operator, color: '#D4D4D4' },
]);

export const shHighlighting = syntaxHighlighting(shHighlight);