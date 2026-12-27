import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['program','end','subroutine','function','module','use','implicit','none','integer','real','double','precision','complex','logical','character','dimension','allocatable','allocate','deallocate','if','then','else','elseif','endif','do','enddo','while','select','case','default','cycle','exit','return','call','contains','private','public','intent','in','out','inout','parameter','save','data','common','equivalence','external','intrinsic','optional','pointer','target','result','recursive','pure','elemental','interface','abstract','extends','class','type','procedure','generic','operator','assignment','enum','bind','c']);

const parser = {
  name: 'fortran',
  startState() { return { inString: null as string | null }; },
  token(stream: any, state: any) {
    if (state.inString) {
      if (stream.peek() === state.inString) { stream.next(); state.inString = null; return 'string'; }
      stream.next();
      return 'string';
    }
    if (stream.eol()) { stream.next(); return null; }
    if (/^\\s/.test(stream.peek())) { stream.match(/^\\s+/); return null; }
    if (stream.peek() === '!') { stream.skipToEnd(); return 'comment'; }
    const ch = stream.peek();
    if (ch === '"' || ch === "'") { state.inString = stream.next(); return 'string'; }
    if (/[0-9]/.test(ch)) {
      stream.match(/^[0-9]*\.?[0-9]+([eEdD][+-]?[0-9]+)?/);
      return 'number';
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = stream.match(/^[A-Za-z_][A-Za-z0-9_]*/);
      const word = m ? m[0] : stream.next();
      if (keywords.has(word.toLowerCase())) return 'keyword';
      return null;
    }
    if ('=<>!+-*/%&|^~'.includes(ch)) { stream.next(); return 'operator'; }
    if ('(){}[],:;.'.includes(ch)) { stream.next(); return null; }
    stream.next();
    return null;
  }
};

export const fortranLanguage = StreamLanguage.define(parser);

export const fortranHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.operator, color: '#D4D4D4' },
]);

export const fortranHighlighting = syntaxHighlighting(fortranHighlight);