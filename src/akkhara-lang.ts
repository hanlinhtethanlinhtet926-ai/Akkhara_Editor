import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const violetWords = new Set(['နည်းပညာများ','မဟုတ်လျှင်','ဖြစ်ရင်','မဖြစ်ရင်','ဖြစ်နေရင်','မဖြစ်နေရင်','if','else']);
const redWords = new Set(['လုပ်ငန်း','နည်းလမ်း','ပြီး','ကို','တစ်ခုစီ','အလုပ်','fn','ပုံသေ']);
const orangeWords = new Set(['သည်','အတွက်','သို့','(သို့)','၏','ဖြင့်','ထဲမှ','<Arguments>','က','အဖြစ်']);
const blueWords = new Set(['ပေးပါ','လုပ်ပါ','လုပ်ရန်','ဖော်ပြပါ','ပြပါ','မေးပါ','ပြောင်းပါ','သုံးပါ','အရေအတွက်','ခွဲ','ထည့်','ပေါင်းစပ်','ထုတ်','အစားထိုး','ဖယ်','ရှာ','စဉ်','ပါဝင်','ပြောင်းပြန်','ဘေးရှင်း','စုစုပေါင်း','အကြီးစာလုံး','အငယ်ဆုံး','အကြီးဆုံး','အသေးစာလုံး']);
const typeWords = new Set(['float','int','str','bool']);

function isMyanmar(ch: string) {
  const c = ch.charCodeAt(0);
  // exclude Myanmar signs/punctuation so they act as boundaries
  if (c >= 0x104A && c <= 0x104F) return false;
  if (c === 0x10FB) return false;
  return (c >= 0x1000 && c <= 0x109F) || (c >= 0xAA60 && c <= 0xAA7F) || (c >= 0xA9E0 && c <= 0xA9FF);
}
function isWordChar(ch: string) {
  return /[A-Za-z0-9_]/.test(ch) || isMyanmar(ch);
}

interface State { expectLib: boolean; expectDef: boolean; expectMember: boolean; }

const parser = {
  name: 'akkhara',
  startState(): State { return { expectLib: false, expectDef: false, expectMember: false }; },
  token(stream: any, state: State) {
    if (stream.eol()) {
      state.expectLib = false; state.expectDef = false; state.expectMember = false;
      stream.next();
      return null;
    }
    if (/^\s/.test(stream.peek())) { stream.match(/^\s+/); return null; }
    // comment
    if (stream.peek() === '#') { stream.skipToEnd(); return 'comment'; }
    // strings
    if (stream.peek() === '"' || stream.peek() === "'") {
      const q = stream.next();
      while (!stream.eol()) {
        const ch = stream.next();
        if (ch === '\\') { stream.next(); continue; }
        if (ch === q) break;
      }
      state.expectLib = false; state.expectDef = false; state.expectMember = false;
      return 'string';
    }
    // special multi-char tokens
    if (stream.match(/^<Arguments>/)) {
      state.expectLib = false; state.expectDef = false; state.expectMember = false;
      return 'operator';
    }
    if (stream.match(/^\(သို့\)/)) {
      state.expectLib = false; state.expectDef = false; state.expectMember = false;
      return 'operator';
    }
    // operators
    if (stream.match(/^(==|\*\*|\/\/|>=|<=)/)) {
      state.expectLib = false; state.expectDef = false; state.expectMember = false;
      return 'operator';
    }
    const ch = stream.peek();
    if ('=<>!*+-'.includes(ch)) {
      stream.next();
      state.expectLib = false; state.expectDef = false; state.expectMember = false;
      return 'operator';
    }
    if (ch === '/' ) { stream.next(); return 'operator'; }
    // type annotation :word
    if (ch === ':') {
      const m = stream.match(/^:[A-Za-z]+/);
      if (m) {
        const w = m[0].slice(1);
        state.expectLib = false; state.expectDef = false; state.expectMember = false;
        if (typeWords.has(w)) return 'typeName';
        return 'operator';
      }
      stream.next();
      return 'operator';
    }
    // parentheses etc
    if ('(){}[],;။'.includes(ch)) {
      stream.next();
      state.expectLib = false; state.expectDef = false; state.expectMember = false;
      return null;
    }
    // dot
    if (ch === '.') {
      stream.next();
      state.expectMember = true;
      return null;
    }
    // numbers
    if (/[0-9\u1040-\u1049]/.test(ch)) {
      stream.match(/^[0-9\u1040-\u1049]*(?:\.[0-9\u1040-\u1049]*)?/);
      state.expectLib = false; state.expectDef = false; state.expectMember = false;
      return 'number';
    }
    // identifiers
    if (isWordChar(ch)) {
      const m = stream.match(/^[^\s#"'(){}\[\],;.<>=!*+\/\-။]+/);
      const word = m ? m[0] : stream.next();
      let cls: string | null = null;
      if (state.expectLib) { cls = 'namespace'; state.expectLib = false; }
      else if (state.expectDef) { cls = 'labelName'; state.expectDef = false; }
      else if (state.expectMember) { cls = 'propertyName'; state.expectMember = false; }
      else if (violetWords.has(word)) cls = 'controlKeyword';
      else if (redWords.has(word)) {
        cls = 'keyword';
        if (word === 'နည်းပညာများ') state.expectLib = true;
        if (word === 'လုပ်ငန်း' || word === 'နည်းလမ်း') state.expectDef = true;
      } else if (orangeWords.has(word)) {
        cls = 'operator';
        if (word === '၏') state.expectMember = true;
      } else if (blueWords.has(word)) cls = 'labelName';
      else if (stream.peek() === '(') cls = 'labelName'; // function call
      // library.module: if followed by dot, color as libname
      if (cls === null && stream.peek() === '.') {
        cls = 'namespace';
      }
      // reset flags if a non-expect word consumed them already handled
      return cls;
    }
    stream.next();
    return null;
  }
};

export const akkharaLanguage = StreamLanguage.define(parser);

// Colors per the Akkhara highlight reference.
export const akkharaHighlight = HighlightStyle.define([
  { tag: tags.comment, color: 'var(--tok-comment, #808080)' },
  { tag: tags.string, color: 'var(--tok-string, #00E5FF)' },
  { tag: tags.number, color: 'var(--tok-number, #5CE65C)' },
  { tag: tags.namespace, color: 'var(--tok-namespace, #3CB371)' },
  { tag: tags.propertyName, color: 'var(--tok-property, #AEEA00)' },
  { tag: tags.keyword, color: 'var(--tok-keyword, #FF5555)' },
  { tag: tags.controlKeyword, color: 'var(--tok-violet, #B388FF)' },
  { tag: tags.typeName, color: 'var(--tok-type, #FF9E3D)' },
  { tag: tags.operator, color: 'var(--tok-operator, #FF9E3D)' },
  { tag: tags.labelName, color: 'var(--tok-label, #4FA3FF)' },
]);

export const akkharaHighlighting = syntaxHighlighting(akkharaHighlight);
