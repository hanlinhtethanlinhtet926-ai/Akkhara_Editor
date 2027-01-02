// Fixture runner for the live Akkhara syntax checker.
// Run: npm run test:diag

import assert from "node:assert/strict";
import { checkAkkhara } from "../src/akkhara-diag.ts";

const fixtures = [
  {
    name: "E002 missing terminator",
    text: "x = 1",
    expected: [{ code: "E002", line: 1, from: 0, to: 5 }],
  },
  {
    name: "E002 message is the Myanmar terminator message",
    text: "x = 1",
    checkMessage:
      "E002 လိုင်း 1 တွင် အဆုံးမသတ် '။' မရှိပါ။",
  },
  {
    name: "E002 with indentation and trailing spaces",
    text: "    x = 1   ",
    expected: [{ code: "E002", line: 1, from: 4, to: 9 }],
  },
  {
    name: "E002 after a comment is still reported once",
    text: "x = 1 # note",
    expected: [{ code: "E002", line: 1, from: 0, to: 5 }],
  },
  {
    name: "comment-only line has no error",
    text: "# x = 1",
    expected: [],
  },
  {
    name: "semicolon terminator is valid",
    text: "x :int = 1;\nprint(x);",
    expected: [],
  },
  {
    name: "Myanmar terminator is valid",
    text: "x = 1။",
    expected: [],
  },
  {
    name: "semicolon inside a string does not count as terminator",
    text: 'print("a;")',
    expected: [{ code: "E002", line: 1, from: 0, to: 11 }],
  },
  {
    name: "string with semicolon terminator is valid",
    text: 'print("a;");',
    expected: [],
  },
  {
    name: "multi-line brackets are a continuation",
    text: "x = (1 +\n2);",
    expected: [],
  },
  {
    name: "block headers do not need a terminator",
    text: "အကယ်၍ (x > 0) ဖြစ်လျှင်\n    print(1);\nမဟုတ်လျှင်\n    print(0);\nပြီး။",
    expected: [],
  },
  {
    name: "function header with ဖြင့် does not need a terminator",
    text: "အလုပ် f အတွက် x ဖြင့်\n    x ကို ဖော်ပြပါ။\nပြီး။",
    expected: [],
  },
  {
    name: "class header with သည် does not need a terminator",
    text: "ပုံသေ Point သည်\n    လုပ်ငန်း new() သည်\n    ပြီး။\nပြီး။",
    expected: [],
  },
  {
    name: "try block sample has no E002",
    text: 'စမ်းရန်\n    print(!1);\nE043 ကို ဖမ်းပါ။\n    print("caught");\nပြီး။',
    expected: [],
  },
  {
    name: "multiple E002 errors are all reported",
    text: "x = 1\ny = 2\n",
    expected: [
      { code: "E002", line: 1, from: 0, to: 5 },
      { code: "E002", line: 2, from: 0, to: 5 },
    ],
  },
  {
    name: "a line ending with an operator is a continuation",
    text: "x = ",
    expected: [],
  },
  {
    name: "E003 unterminated string at end of file",
    text: 'print("a);',
    // The open '(' is also unclosed: E004 then E003.
    expected: [
      { code: "E004", line: 1, from: 5, to: 6 },
      { code: "E003", line: 1, from: 6, to: 10 },
    ],
  },
  {
    name: "E003 message is the Myanmar string message",
    text: 'x = "a);',
    expected: [{ code: "E003", line: 1, from: 4, to: 8 }],
    checkMessage:
      `E003 လိုင်း 1 တွင် string တန်ဖိုးအတွက် ပိတ် '"' မရှိပါ။`,
  },
  {
    name: "E003 unterminated single quote",
    text: "x = 'abc;",
    expected: [{ code: "E003", line: 1, from: 4, to: 9 }],
  },
  {
    name: "E003 escaped quote does not close the string",
    text: 'x = "a\\"b;',
    expected: [{ code: "E003", line: 1, from: 4, to: 10 }],
  },
  {
    name: "E003 inside a line also skips the E002 on that line",
    text: 'x = "abc',
    expected: [{ code: "E003", line: 1, from: 4, to: 8 }],
  },
  {
    name: "balanced brackets are valid",
    text: "x = [1, 2];\nprint((1 + 2) * 3);",
    expected: [],
  },
  {
    name: "E004 mismatched brackets",
    text: "a = (1 + 2];",
    expected: [
      { code: "E004", line: 1, from: 4, to: 5 },
      { code: "E004", line: 1, from: 10, to: 11 },
    ],
  },
  {
    name: "E004 message is the Myanmar bracket message",
    text: "a = (1 + 2];",
    checkMessage:
      "E004 လိုင်း 1 တွင် ကွင်းများ ({}/[]/()) မှန်ကန်စွာ မတွဲထားပါ။",
  },
  {
    name: "E004 unclosed bracket at end of file",
    text: "print(1;",
    expected: [
      { code: "E004", line: 1, from: 5, to: 6 },
    ],
  },
  {
    name: "E004 extra closing bracket with no opener",
    text: "x = 1);",
    expected: [{ code: "E004", line: 1, from: 5, to: 6 }],
  },
  {
    name: "E004 wrong closer with nested outer opener",
    text: "x = [1, (2];",
    expected: [
      { code: "E004", line: 1, from: 8, to: 9 },
      { code: "E004", line: 1, from: 10, to: 11 },
    ],
  },
  {
    name: "E004 mismatched bracket plus E002 on the same line",
    text: "a = (1 + 2]\n",
    expected: [
      { code: "E002", line: 1, from: 0, to: 11 },
      { code: "E004", line: 1, from: 4, to: 5 },
      { code: "E004", line: 1, from: 10, to: 11 },
    ],
  },
  {
    name: "bracket and E003 on the same line do not cascade the opener",
    text: 'print(("a);',
    expected: [
      { code: "E004", line: 1, from: 5, to: 6 },
      { code: "E004", line: 1, from: 6, to: 7 },
      { code: "E003", line: 1, from: 7, to: 11 },
    ],
  },
  {
    name: "brackets inside strings and comments are ignored",
    text: 'x = "]";\n# (\ny = 1;',
    expected: [],
  },
  {
    name: "E006 missing ကို before an action verb",
    text: "x ဖော်ပြပါ။",
    expected: [{ code: "E006", line: 1, from: 0, to: 1 }],
  },
  {
    name: "E007 action verb has no value",
    text: "ကို ဖော်ပြပါ။",
    expected: [{ code: "E007", line: 1, from: 0, to: 3 }],
  },
  {
    name: "E007 message is the Myanmar value message",
    text: "ကို ဖော်ပြပါ။",
    checkMessage:
      "E007 လိုင်း 1 တွင် လုပ်ဆောင်ချက်အတွက် တန်ဖိုး မရှိပါ။ <တန်ဖိုး> ကို <လုပ်ဆောင်ချက်>။ ပုံစံဖြင့် ရေးပါ။",
  },
  {
    name: "E010 print() has no value",
    text: "print();",
    expected: [{ code: "E010", line: 1, from: 5, to: 6 }],
  },
  {
    name: "E011 အကယ်၍ has no condition",
    text: "အကယ်၍",
    expected: [{ code: "E011", line: 1, from: 0, to: 5 }],
  },
  {
    name: "E012 if condition is not a comparison",
    text: "အကယ်၍ (x) ဖြစ်လျှင်",
    expected: [{ code: "E012", line: 1, from: 0, to: 5 }],
  },
  {
    name: "E013 if condition has no ဖြစ်လျှင်",
    text: "အကယ်၍ (1 > 0)",
    expected: [{ code: "E013", line: 1, from: 12, to: 13 }],
  },
  {
    name: "E015 အခြေအနေ has no condition",
    text: "အခြေအနေ",
    expected: [{ code: "E015", line: 1, from: 0, to: 7 }],
  },
  {
    name: "E016 while condition is not a comparison",
    text: "အခြေအနေ (x)",
    expected: [{ code: "E016", line: 1, from: 0, to: 7 }],
  },
  {
    name: "E017 while condition has no ဖြစ်နေစဉ်",
    text: "အခြေအနေ (1 > 0)",
    expected: [{ code: "E017", line: 1, from: 14, to: 15 }],
  },
  {
    name: "E018 function has no name",
    text: "အလုပ်",
    expected: [{ code: "E018", line: 1, from: 0, to: 5 }],
  },
  {
    name: "E019 function parameter is not an identifier",
    text: "အလုပ် f အတွက် 1 ဖြင့်",
    expected: [{ code: "E019", line: 1, from: 8, to: 13 }],
  },
  {
    name: "E020 function header has no ဖြင့် or သည်",
    text: "အလုပ် f အတွက် x",
    expected: [{ code: "E020", line: 1, from: 14, to: 15 }],
  },
  {
    name: "E025 class has no name",
    text: "ပုံသေ",
    expected: [{ code: "E025", line: 1, from: 0, to: 5 }],
  },
  {
    name: "E026 class header needs သည် or ။",
    text: "ပုံသေ Point",
    expected: [{ code: "E026", line: 1, from: 6, to: 11 }],
  },
  {
    name: "E029 အသစ် form is wrong",
    text: "အသစ် P();",
    expected: [{ code: "E029", line: 1, from: 0, to: 4 }],
  },
  {
    name: "valid Myanmar if block has no error",
    text: "x = 0;\nအကယ်၍ (x > 0) ဖြစ်လျှင်\n    print(1);\nပြီး။",
    expected: [],
  },
  {
    name: "valid Myanmar while block has no error",
    text: "x = 0;\nအခြေအနေ (x < 1) ဖြစ်နေစဉ်\n    print(1);\nပြီး။",
    expected: [],
  },
  {
    name: "valid Myanmar function header has no error",
    text: "အလုပ် f အတွက် x ဖြင့်\n    x ကို ဖော်ပြပါ။\nပြီး။",
    expected: [],
  },
  {
    name: "valid Myanmar class header has no error",
    text: "ပုံသေ Point သည်\n    လုပ်ငန်း new() သည်\n    ပြီး။\nပြီး။",
    expected: [],
  },
  {
    name: "E098 မဖြစ်ရင် with no earlier branch",
    text: "မဖြစ်ရင်\n    print(1);\n",
    expected: [{ code: "E098", line: 1, from: 0, to: 8 }],
  },
  {
    name: "E099 branch after မဖြစ်ရင်",
    text: "အကယ်၍ (x > 0) ဖြစ်လျှင်\n    print(1);\nမဖြစ်ရင်\n    print(2);\nဖြစ်ရင်\n",
    expected: [{ code: "E099", line: 5, from: 0, to: 7 }],
  },
  {
    name: "E097 ဖြစ်ရင် has no condition before it",
    text: "ဖြစ်ရင် print(1);",
    expected: [{ code: "E097", line: 1, from: 0, to: 7 }],
  },
  {
    name: "E006 does not fire on an assignment",
    text: "x = 1;\nprint(x);",
    expected: [],
  },
  {
    name: "E022 call form is wrong: foo လုပ်ပါ။",
    text: "foo လုပ်ပါ။",
    expected: [{ code: "E022", line: 1, from: 0, to: 3 }],
  },
  {
    name: "foo ကို လုပ်ပါ။ is a valid call",
    text: "foo ကို လုပ်ပါ။",
    expected: [],
  },
  {
    name: "E023 လုပ်ရန် argument has no ဖြင့်",
    text: "foo ကို လုပ်ရန် x",
    expected: [
      { code: "E002", line: 1, from: 0, to: 17 },
      { code: "E023", line: 1, from: 16, to: 17 },
    ],
  },
  {
    name: "E024 လုပ်ရန် has no argument",
    text: "foo ကို လုပ်ရန် ဖြင့်",
    expected: [{ code: "E024", line: 1, from: 16, to: 21 }],
  },
  {
    name: "E068 assigning call has no variable name",
    text: "လုပ်ပါ foo;",
    expected: [{ code: "E068", line: 1, from: 0, to: 6 }],
  },
  {
    name: "E072 library import list must use commas",
    text: "a, b, ကို သုံးပါ။",
    expected: [{ code: "E072", line: 1, from: 0, to: 1 }],
  },
  {
    name: "a, b ကို သုံးပါ။ with commas is valid",
    text: "a, b ကို သုံးပါ။",
    expected: [],
  },
  {
    name: "E075 alias has no function name before အဖြစ်",
    text: "အဖြစ် a\n",
    expected: [
      { code: "E002", line: 1, from: 0, to: 7 },
      { code: "E075", line: 1, from: 0, to: 5 },
    ],
  },
  {
    name: "E075 numeric function name is not a name",
    text: "1 အဖြစ် a။",
    expected: [{ code: "E075", line: 1, from: 2, to: 7 }],
  },
  {
    name: "E076 alias has no name after အဖြစ်",
    text: "f အဖြစ်\n",
    expected: [
      { code: "E002", line: 1, from: 0, to: 7 },
      { code: "E076", line: 1, from: 2, to: 7 },
    ],
  },
  {
    name: "E077 alias list is not comma separated",
    text: "f အဖြစ် a b။",
    expected: [{ code: "E077", line: 1, from: 2, to: 7 }],
  },
  {
    name: "E077 message is the Myanmar alias message",
    text: "f အဖြစ် a b။",
    checkMessage:
      "E077 လိုင်း 1 တွင် အမည်လွှဲ အမည်များကို \",\" ဖြင့် ခွဲ၍ တစ်ခုချင်း ရေးပါ။ အသုံးပြုပုံ — <fn name> အဖြစ် <alias1>, <alias2>",
  },
  {
    name: "E084 library call form is wrong",
    text: "math ၏ f",
    expected: [
      { code: "E002", line: 1, from: 0, to: 8 },
      { code: "E084", line: 1, from: 5, to: 8 },
    ],
  },
  {
    name: "E093 library alias is missing after အဖြစ်",
    text: "math အဖြစ် ကို သုံးပါ။",
    expected: [{ code: "E093", line: 1, from: 5, to: 10 }],
  },
  {
    name: "E094 library import is missing ကို",
    text: "math သုံးပါ။",
    expected: [{ code: "E094", line: 1, from: 0, to: 4 }],
  },
  {
    name: "E095 class constructor parameter form is wrong",
    text: "ပုံသေ P(1) သည်",
    expected: [{ code: "E095", line: 1, from: 7, to: 10 }],
  },
  {
    name: "E100 English typed declaration form is wrong",
    text: "int x = 1;",
    expected: [{ code: "E100", line: 1, from: 0, to: 3 }],
  },
  {
    name: "E101 unknown type name",
    text: "x :number = 1;",
    expected: [{ code: "E101", line: 1, from: 3, to: 9 }],
  },
  {
    name: "E101 message names the unknown type",
    text: "x :number = 1;",
    checkMessage:
      "E101 လိုင်း 1 တွင် \"number\" ဆိုသော အမျိုးအစားကို မသိပါ (အမျိုးအစားများ — int, float, str, bool)။",
  },
  {
    name: "E102 = has no value after it",
    text: "x :int = ;",
    expected: [{ code: "E102", line: 1, from: 7, to: 8 }],
  },
  {
    name: "E106 print(...) form is wrong",
    text: 'print("a" + );',
    expected: [{ code: "E106", line: 1, from: 0, to: 14 }],
  },
  {
    name: "E109 English block form is wrong",
    text: "if 1 > 0 print(1);",
    expected: [{ code: "E109", line: 1, from: 0, to: 18 }],
  },
  {
    name: "E118 use form is wrong",
    text: "use;",
    expected: [{ code: "E118", line: 1, from: 0, to: 4 }],
  },
  {
    name: "use math; is valid",
    text: "use math;",
    expected: [],
  },
  {
    name: "E137 function alias form is wrong",
    text: "function as;",
    expected: [{ code: "E137", line: 1, from: 0, to: 12 }],
  },
  {
    name: "E150 lambda form is wrong",
    text: "fn x { }",
    expected: [{ code: "E150", line: 1, from: 0, to: 8 }],
  },
  {
    name: "fn(x) { return x; } is a valid lambda",
    text: "fn(x) { return x; }",
    expected: [],
  },
  {
    name: "E151 ternary is missing : and else side",
    text: "x > 0 ? 1",
    expected: [
      { code: "E002", line: 1, from: 0, to: 9 },
      { code: "E151", line: 1, from: 0, to: 9 },
    ],
  },
  {
    name: "E152 destructuring form is wrong",
    text: "[a, b = xs;",
    expected: [
      { code: "E004", line: 1, from: 0, to: 1 },
      { code: "E152", line: 1, from: 0, to: 11 },
    ],
  },
  {
    name: "E153 switch form is wrong",
    text: "switch x { }",
    expected: [{ code: "E153", line: 1, from: 0, to: 12 }],
  },
  {
    name: "E156 Myanmar ရွေးရန် form is wrong",
    text: "ရွေးရန် x",
    expected: [
      { code: "E002", line: 1, from: 0, to: 9 },
      { code: "E156", line: 1, from: 0, to: 7 },
    ],
  },
  {
    name: "E157 Myanmar ternary form is wrong",
    text: "(x) ဖြစ်ရင် 1 မဟုတ်လျှင် 2",
    expected: [
      { code: "E002", line: 1, from: 0, to: 26 },
      { code: "E157", line: 1, from: 0, to: 26 },
    ],
  },
  {
    name: "E158 Myanmar destructuring form is wrong",
    text: "[a, 1] သည် xs ဖြစ်၏။",
    expected: [{ code: "E158", line: 1, from: 0, to: 20 }],
  },
  {
    name: "[a, b] သည် xs ဖြစ်၏။ with names is valid",
    text: "[a, b] သည် xs ဖြစ်၏။",
    expected: [],
  },
  {
    name: "E180 removed import spelling is used",
    text: "နည်းပညာများ math ကို သုံးမည်။",
    expected: [{ code: "E180", line: 1, from: 0, to: 11 }],
  },
  {
    name: "E028 class has no constructor",
    text: "ပုံသေ P။\nပြီး။",
    expected: [{ code: "E028", line: 1, from: 6, to: 7 }],
  },
  {
    name: "E027 class body holds something other than functions",
    text: "ပုံသေ P။ x = 1; ပြီး။",
    expected: [{ code: "E027", line: 1, from: 0, to: 5 }],
  },
  {
    name: "E091 random.choice([]) is not a syntax error",
    text: 'random.choice([]);',
    expected: [],
  },
  {
    name: "E035 undefined variable in print",
    text: "y = 2;\nprint(z);",
    expected: [{ code: "E035", line: 2, from: 6, to: 7 }],
  },
  {
    name: "E035 message is the Myanmar undefined-variable message",
    text: "print(nope);",
    checkMessage:
      'E035 လိုင်း 1 တွင် "nope" ဆိုသော variable ကို မသတ်မှတ်ရသေးပါ။',
  },
  {
    name: "defined variable is not E035",
    text: "x = 1;\nprint(x);",
    expected: [],
  },
  {
    name: "variable defined later is not E035",
    text: "print(x);\nx = 1;",
    expected: [],
  },
  {
    name: "Myanmar condition header ending in ဖြစ်ရင် has no E002",
    text: 'name = "Hanlinhtet";\n(name == "Hanlinhtet") ဖြစ်ရင်\n  "Owner" ကို ပြပါ။\nပြီး။',
    expected: [],
  },
  {
    name: "Myanmar condition header ending in မဖြစ်ရင် has no E002",
    text: 'name = "Hanlinhtet";\n(name == "Hanlinhtet") မဖြစ်ရင်\n  "Owner" ကို ပြပါ။\nပြီး။',
    expected: [],
  },
  {
    name: "Myanmar condition header ending in ဖြစ်နေရင် has no E002",
    text: 'name = "Hanlinhtet";\n(name == "Hanlinhtet") ဖြစ်နေရင်\n  "Owner" ကို ပြပါ။\nပြီး။',
    expected: [],
  },
  {
    name: "Myanmar condition header ending in မဖြစ်နေရင် has no E002",
    text: 'name = "Hanlinhtet";\n(name == "Hanlinhtet") မဖြစ်နေရင်\n  "Owner" ကို ပြပါ။\nပြီး။',
    expected: [],
  },
  {
    name: "Myanmar value declaration var က val is valid",
    text: "var1 က 10။",
    expected: [],
  },
  {
    name: "Myanmar assignment-as form and print example are valid",
    text: "var1 က 10။\nvar1 အဖြစ် var2။\nvar2 ကို ပြပါ။",
    expected: [],
  },
  {
    name: "Myanmar constant declaration ပုံသေ var က val is valid",
    text: "ပုံသေ var1 က 10။",
    expected: [],
  },
];

let passed = 0;
let failed = 0;
for (const f of fixtures) {
  try {
    const got = checkAkkhara(f.text);
    if (f.expected) {
      const slim = got.map((p) => ({
        code: p.code,
        line: p.line,
        from: p.from,
        to: p.to,
      }));
      assert.deepEqual(slim, f.expected);
    }
    if (f.checkMessage) {
      assert.equal(got[0]?.message, f.checkMessage);
    }
    passed++;
    console.log(`ok   - ${f.name}`);
  } catch (err) {
    failed++;
    console.log(`FAIL - ${f.name}`);
    console.log(String(err?.message || err));
    console.log("got:", JSON.stringify(checkAkkhara(f.text), null, 2));
  }
}
console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
