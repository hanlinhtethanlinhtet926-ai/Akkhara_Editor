import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['addr','and','as','asm','bind','block','break','case','cast','concept','const','continue','converter','defer','discard','distinct','div','do','elif','else','end','enum','except','export','finally','for','from','func','if','import','in','include','interface','is','isnot','iterator','let','macro','method','mixin','mod','nil','not','notin','object','of','or','out','proc','ptr','raise','ref','return','shl','shr','static','template','try','tuple','type','using','var','when','while','with','without','yield']);

const types = new Set(['int','int8','int16','int32','int64','uint','uint8','uint16','uint32','uint64','float','float32','float64','char','string','bool','seq','array','set','table','Option','Result']);

const parser = {
  name: 'nim',
  startState() { return { inBlockComment: false, inString: null as string | null, inTriple: false }; },
  token(stream: any, state: any) {
    if (state.inBlockComment) {
      if (stream.match(/\#\]/)) { state.inBlockComment = false; return 'comment'; }
      stream.next();
      return 'comment';
    }
    if (state.inString) {
      if (state.inTriple) {
        if (stream.match(/"""/)) { state.inString = null; state.inTriple = false; return 'string'; }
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
    if (stream.match(/\#\[/)) { state.inBlockComment = true; return 'comment'; }
    if (stream.peek() === '#') { stream.skipToEnd(); return 'comment'; }
    const ch = stream.peek();
    if (ch === '"' || ch === "'") {
      if (stream.match(/"""/)) { state.inString = '"'; state.inTriple = true; return 'string'; }
      state.inString = stream.next();
      return 'string';
    }
    if (ch === '{' && stream.match(/^\{\./)) {
      stream.skipToEnd();
      return 'meta';
    }
    if (/[0-9]/.test(ch)) {
      stream.match(/^[0-9][0-9_]*(\.[0-9_]+)?([eE][+-]?[0-9_]+)?/);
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

export const nimLanguage = StreamLanguage.define(parser);

export const nimHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.typeName, color: '#4EC9B0' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.meta, color: '#C586C0' },
  { tag: tags.operator, color: '#D4D4D4' },
]);

export const nimHighlighting = syntaxHighlighting(nimHighlight);