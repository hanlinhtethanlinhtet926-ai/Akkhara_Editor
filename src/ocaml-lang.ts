import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['let','rec','in','if','then','else','match','with','type','of','fun','function','val','and','or','not','mod','land','lor','lxor','lsl','lsr','asr','true','false','begin','end','struct','sig','module','open','include','exception','try','raise','assert','lazy','mutable','ref','new','class','object','method','inherit','initializer','virtual','private','external','constraint']);

const types = new Set(['int','float','bool','char','string','unit','list','array','option','result','ref','exn']);

const parser = {
  name: 'ocaml',
  startState() { return { inBlockComment: false, inString: false }; },
  token(stream: any, state: any) {
    if (state.inBlockComment) {
      if (stream.match(/\*\)/)) { state.inBlockComment = false; return 'comment'; }
      stream.next();
      return 'comment';
    }
    if (state.inString) {
      if (stream.peek() === '\\') { stream.next(); stream.next(); return 'string'; }
      if (stream.peek() === '"') { stream.next(); state.inString = false; return 'string'; }
      stream.next();
      return 'string';
    }
    if (stream.eol()) { stream.next(); return null; }
    if (/^\\s/.test(stream.peek())) { stream.match(/^\\s+/); return null; }
    if (stream.match(/\(\*/)) { state.inBlockComment = true; return 'comment'; }
    const ch = stream.peek();
    if (ch === '"') { state.inString = true; stream.next(); return 'string'; }
    if (ch === "'") {
      stream.next();
      if (stream.peek() === '\\') { stream.next(); stream.next(); }
      else stream.next();
      if (stream.peek() === "'") stream.next();
      return 'string';
    }
    if (/[0-9]/.test(ch)) {
      stream.match(/^[0-9][0-9_]*(\.[0-9_]+)?([eE][+-]?[0-9_]+)?/);
      return 'number';
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = stream.match(/^[A-Za-z_][A-Za-z0-9_']*/);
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

export const ocamlLanguage = StreamLanguage.define(parser);

export const ocamlHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.typeName, color: '#4EC9B0' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.operator, color: '#D4D4D4' },
]);

export const ocamlHighlighting = syntaxHighlighting(ocamlHighlight);