import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['if','else','for','do','in','goto','call','set','echo','rem','pause','exit','shift','start','cd','dir','del','copy','move','md','rd','cls','title','color','prompt','choice','find','findstr','sort','more','type','xcopy','robocopy']);

const parser = {
  name: 'bat',
  startState() { return { inVar: false }; },
  token(stream: any, _state: any) {
    if (stream.eol()) { stream.next(); return null; }
    if (/^\\s/.test(stream.peek())) { stream.match(/^\\s+/); return null; }
    // comments
    if (stream.match(/^rem(\\s|$)/i)) { stream.skipToEnd(); return 'comment'; }
    if (stream.match(/^::/)) { stream.skipToEnd(); return 'comment'; }
    const ch = stream.peek();
    if (ch === '"') {
      stream.next();
      while (!stream.eol() && stream.peek() !== '"') stream.next();
      if (stream.peek() === '"') stream.next();
      return 'string';
    }
    if (ch === '%') {
      stream.next();
      // %% or %VAR%
      if (stream.peek() === '%') { stream.next(); return 'variableName'; }
      stream.match(/^[A-Za-z0-9_]*%/);
      return 'variableName';
    }
    if (/[0-9]/.test(ch)) {
      stream.match(/^[0-9]+/);
      return 'number';
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = stream.match(/^[A-Za-z_][A-Za-z0-9_-]*/);
      const word = m ? m[0] : stream.next();
      if (keywords.has(word.toLowerCase())) return 'keyword';
      // label
      if (stream.peek() === ':') return 'labelName';
      return null;
    }
    if (ch === ':') {
      stream.next();
      if (stream.peek() === ':') { stream.next(); return 'comment'; }
      return 'labelName';
    }
    if ('=<>!+-*/%&|^~'.includes(ch)) { stream.next(); return 'operator'; }
    if ('(){}[],:;.'.includes(ch)) { stream.next(); return null; }
    stream.next();
    return null;
  }
};

export const batLanguage = StreamLanguage.define(parser);

export const batHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.labelName, color: '#DCDCAA' },
  { tag: tags.variableName, color: '#9CDCFE' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.operator, color: '#D4D4D4' },
]);

export const batHighlighting = syntaxHighlighting(batHighlight);