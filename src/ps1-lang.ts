import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set(['if','else','elseif','while','for','foreach','do','until','switch','break','continue','return','function','filter','param','begin','process','end','try','catch','finally','throw','trap','class','enum','using','namespace','in','as','is','new','true','false','null']);

const cmdlets = new Set(['Write-Host','Write-Output','Get-ChildItem','Set-Location','Get-Content','Set-Content','Out-Null','Select-Object','Where-Object','ForEach-Object','Invoke-Expression','Import-Module','Export-ModuleMember']);

const parser = {
  name: 'powershell',
  startState() { return { inString: null as string | null, inHere: false }; },
  token(stream: any, state: any) {
    if (state.inString) {
      if (stream.peek() === '`') { stream.next(); stream.next(); return 'string'; }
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
      stream.match(/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*/);
      return 'variableName';
    }
    if (/[0-9]/.test(ch)) {
      stream.match(/^[0-9]*\.?[0-9]+([eE][+-]?[0-9]+)?/);
      return 'number';
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = stream.match(/^[A-Za-z_-][A-Za-z0-9_-]*/);
      const word = m ? m[0] : stream.next();
      if (keywords.has(word.toLowerCase())) return 'keyword';
      if (cmdlets.has(word)) return 'labelName';
      // cmdlet pattern Verb-Noun
      if (/^[A-Z][a-z]+-[A-Z][A-Za-z]+$/.test(word)) return 'labelName';
      return null;
    }
    if ('=<>!+-*/%&|^~'.includes(ch)) { stream.next(); return 'operator'; }
    if ('(){}[],:;.'.includes(ch)) { stream.next(); return null; }
    stream.next();
    return null;
  }
};

export const ps1Language = StreamLanguage.define(parser);

export const ps1Highlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#569CD6' },
  { tag: tags.variableName, color: '#9CDCFE' },
  { tag: tags.labelName, color: '#DCDCAA' },
  { tag: tags.string, color: '#CE9178' },
  { tag: tags.number, color: '#B5CEA8' },
  { tag: tags.comment, color: '#6A9955' },
  { tag: tags.operator, color: '#D4D4D4' },
]);

export const ps1Highlighting = syntaxHighlighting(ps1Highlight);