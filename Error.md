# Akkhara error handling

Akkhara reports every problem with a code (`E001`…`E185`, `W001`…`W010`) and a
sentence in Myanmar. This file lists each group, shows the codes, and gives a
small example syntax error for each example group. The registry of all codes is
`src/diagnostics/codes.rs`.

```
E002 လိုင်း 1 တွင် အဆုံးသတ် ';' မရှိပါ။
line 1| x = 1
             ↑
        `;` မပိတ်ထား
```

## 1. How Akkhara handles errors

| Kind                                            | When                                       | Can `try` catch it?            | Example                             |
| ----------------------------------------------- | ------------------------------------------ | ------------------------------ | ----------------------------------- |
| Warning `W###`                                  | Static check (e.g. `W001` unused variable) | No, it is a warning only       | `x = 1;` (`x` never used)           |
| Lexer/parser error `E001`–`E099`                | Before the program runs                    | No, the program does not start | `x = 1` (no `;` or `။` terminator)  |
| Type/compile error `E100`–`E136`, `E181`–`E184` | Before or during build                     | No                             | `x :int = "a";`                     |
| Middle end refusal `E176`/`E177`                | MIR or native backend does not support it  | No                             | `println("hi");`                    |
| Runtime error `E0xx`–`E1xx`                     | While the program runs                     | Yes, with `ဖမ်းပါ` / `catch`   | `1 / 0` → `E036`                    |
| User raise `E178`                               | `ပစ်ပါ` / `throw`                          | Yes, by identity or `E178`     | `"boom" ကို MyErr အမည်ဖြင့် ပစ်ပါ။` |

A runtime error is printed as:

```
E### လိုင်း <line> တွင် <message>
```

A user raise is printed as `E178 လိုင်း <line> တွင် [<identity>] <payload>`.
The program stops with exit code 1 when the error is not caught.

## 2. Catching errors (try / catch)

Syntax:

```
စမ်းရန်
    <code that may fail>
E110 ကို ဖမ်းပါ။
    <code to run after the error>
နောက်ဆုံးတွင်
    <always run>
ပြီး။
```

- `E### ကို ဖမ်းပါ။` catches one code (for example `E043` or `E110`).
- `E ကို ဖမ်းပါ။` catches any runtime error.
- `<name> ကို ဖမ်းပါ။` catches a user raise with that identity, and binds the
  payload to the variable `<name>`.
- `E178 ကို ဖမ်းပါ။` catches every user raise.
- `ပစ်ပါ` / `throw` raises a user error: `<value> ကို <name> အမည်ဖြင့် ပစ်ပါ။`
  Any value is allowed as the message; the value model displays it.
- On the native backend, a `break`, `continue`, or `return` that would leave a
  `finally` without running it is refused with `E177`.
- A catch clause naming an `E###` code that the native program has no catchable
  runtime error for is refused with `E177`.

Example (caught):

```
စမ်းရန်
    print(!1);
E043 ကို ဖမ်းပါ။
    print("caught");
ပြီး။
```

Example (user raise):

```
စမ်းရန်
    "boom" ကို MyErr အမည်ဖြင့် ပစ်ပါ။
MyErr ကို ဖမ်းပါ။
    print(MyErr);
ပြီး။
```

## 3. All error groups

| Range                                                      | Group                                                                        | Where it comes from                              |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------ |
| `E001`–`E010`, `E011`–`E024`, `E025`–`E029`                | Syntax / parser statements                                                   | `src/frontend/parser/error.rs`                   |
| `E068`–`E077`, `E084`, `E093`–`E095`                       | Function/library/class call syntax                                           | `src/frontend/parser/error.rs`                   |
| `E097`–`E099`                                              | `ဖြစ်ရင်` / `မဖြစ်ရင်` branch order                                          | `src/frontend/parser/error.rs`                   |
| `E100`–`E118`, `E137`, `E150`–`E158`                       | Typed declarations and English-syntax forms                                  | `src/frontend/parser/error.rs`                   |
| `E030`–`E067`, `E078`–`E099`, `E109`–`E136`, `E138`–`E149` | Runtime value/type errors                                                    | `src/value`, `src/runtime`, `src/backend/x86_64` |
| `E154`, `E155`                                             | Destructuring: not a list/tuple, or name/item count mismatch                 | `src/shared/errors.rs`                           |
| `E159`–`E172`, `E175`                                      | CLI, project, and old built-file errors                                      | `src/cli`, `src/project`                         |
| `E176`                                                     | MIR does not model the construct yet                                         | `src/ir`                                         |
| `E177`                                                     | Native backend cannot compile the construct                                  | `src/backend/x86_64`                             |
| `E178`                                                     | User raise (`ပစ်ပါ` / `throw`)                                               | `src/runtime/raise.rs`                           |
| `E179`–`E185`                                              | Built-file version, removed import spelling, typed checks, non-text dict key | `src/frontend`, `src/types`, `src/runtime`       |
| `W001`–`W010`                                              | Static warnings                                                              | `src/sema/warnings.rs`                           |

## 4. Syntax error examples (build errors, not catchable)

Each example shows the source and the code it reports. These errors happen
before the program runs, so `try` cannot catch them.

| Code   | What is wrong                                      | Example source                  | Reported code / hint                                            |
| ------ | -------------------------------------------------- | ------------------------------- | --------------------------------------------------------------- |
| `E002` | Missing statement terminator (`;` or `။`)          | `x = 1`                         | `E002 လိုင်း 1 တွင် အဆုံးသတ် ';' မရှိပါ။`                       |
| `E003` | Unterminated string                                | `print("a);`                    | `E003 လိုင်း 1 တွင် string တန်ဖိုးအတွက် ပိတ် '"' မရှိပါ။`       |
| `E004` | Brackets do not pair                               | `a = (1 + 2];`                  | `E004 လိုင်း 1 တွင် ကွင်းများ ({}/[]/()) မှန်ကန်စွာ မတွဲထားပါ။` |
| `E005` | Dictionary entry form is wrong                     | `d = { 1 };`                    | `E005` (entry form is wrong)                                    |
| `E006` | Missing `ကို` before an action verb                | `print x;`                      | `E006` (`ကို` must come before `ဖော်ပြပါ။` / `print`)           |
| `E007` | Action verb has no value                           | `ကို ဖော်ပြပါ။`                 | `E007` (value is missing)                                       |
| `E010` | Builtin/action has no value                        | `print();`                      | `E010` (value is missing)                                       |
| `E011` | `if` (Myanmar) has no condition                    | `အကယ်၍`                         | `E011` (condition needed)                                       |
| `E012` | `if` condition syntax is wrong                     | `အကယ်၍ (x) ဖြစ်လျှင်`           | `E012` (use `(<value> <compare> <value>)`)                      |
| `E013` | `if` condition has no `ဖြစ်လျှင်`                  | `အကယ်၍ (1 > 0)`                 | `E013` (`ဖြစ်လျှင်` needed)                                     |
| `E015` | `while` (Myanmar) has no condition                 | `အခြေအနေ`                       | `E015` (condition needed)                                       |
| `E016` | `while` condition syntax is wrong                  | `အခြေအနေ (x)`                   | `E016`                                                          |
| `E017` | `while` condition has no `ဖြစ်နေစဉ်`               | `အခြေအနေ (1 > 0)`               | `E017`                                                          |
| `E018` | `အလုပ်` (function) has no name                     | `အလုပ်`                         | `E018` (name needed)                                            |
| `E019` | Function parameter form is wrong                   | `အလုပ် f အတွက် 1 ဖြင့်`         | `E019`                                                          |
| `E020` | Function header needs `ဖြင့်` or `သည်`             | `အလုပ် f အတွက် x`               | `E020`                                                          |
| `E021` | Called function name is wrong                      | `foo ကို လုပ်ပါ။` (bad name)    | `E021`                                                          |
| `E022` | Call form is wrong                                 | `foo လုပ်ပါ။`                   | `E022` (`foo ကို လုပ်ပါ။` or `foo ကို လုပ်ရန် … ဖြင့်`)         |
| `E023` | `လုပ်ရန်` argument has no `ဖြင့်`                  | `foo ကို လုပ်ရန် x`             | `E023`                                                          |
| `E024` | `လုပ်ရန်` has no argument                          | `foo ကို လုပ်ရန် ဖြင့်`         | `E024`                                                          |
| `E025` | `ပုံသေ` (class) has no name                        | `ပုံသေ`                         | `E025`                                                          |
| `E026` | Class header needs `သည်` or `။`                    | `ပုံသေ Point`                   | `E026`                                                          |
| `E027` | Class body holds something other than functions    | `ပုံသေ P။ x = 1; ပြီး။`         | `E027`                                                          |
| `E028` | Class has no constructor                           | `ပုံသေ P။ ပြီး။`                | `E028`                                                          |
| `E029` | `အသစ်` (new) form is wrong                         | `အသစ် P();`                     | `E029` (use `P(...)`)                                           |
| `E030` | Calling a value that is not a function             | `x = 1; x();`                   | `E177` (native backend)                                         |
| `E032` | Field is missing on an object                      | `p.nope`                        | `E032` / `E082` at run time                                     |
| `E068` | Assigning call has no variable name                | `foo ကို လုပ်ပါ။` (assign form) | `E068`                                                          |
| `E069` | Assigning call function name is wrong              | —                               | `E069`                                                          |
| `E070` | Assigning call form is wrong                       | —                               | `E070`                                                          |
| `E072` | Library import list must use commas                | `a, b, ကို သုံးပါ။`             | `E072`                                                          |
| `E075` | Function alias has no function name before `အဖြစ်` | `အဖြစ် a`                       | `E075`                                                          |
| `E076` | Function alias has no alias after `အဖြစ်`          | `f အဖြစ်`                       | `E076`                                                          |
| `E077` | Function alias list is not comma-separated         | `f အဖြစ် a b`                   | `E077`                                                          |
| `E084` | Library call form is wrong                         | `<lib> ၏ f ...`                 | `E084`                                                          |
| `E094` | Library import is missing `ကို`                    | `math သုံးပါ။`                  | `E094`                                                          |
| `E093` | Library alias is missing after `အဖြစ်`             | `math အဖြစ် ကို သုံးပါ။`        | `E093`                                                          |
| `E095` | Class constructor parameter form is wrong          | `ပုံသေ P(1) သည်`                | `E095`                                                          |
| `E097` | `ဖြစ်ရင်` has no condition before it               | `ဖြစ်ရင် print(1);`             | `E097`                                                          |
| `E098` | `မဖြစ်ရင်` (else) has no earlier branch            | `မဖြစ်ရင်`                      | `E098`                                                          |
| `E099` | A branch comes after `မဖြစ်ရင်`                    | `ဖြစ်ရင် … မဖြစ်ရင် … ဖြစ်ရင်`  | `E099`                                                          |
| `E100` | English typed declaration form is wrong            | `int x = 1;`                    | `E100` (`x :int = 1;` or `pin x :int = 1;`)                     |
| `E101` | Unknown type name                                  | `x :number = 1;`                | `E101` (types: `int, float, str, bool`)                         |
| `E102` | `=` has no value after it                          | `x :int = ;`                    | `E102`                                                          |
| `E106` | `print(...)` form is wrong                         | `print("a" + );`                | `E106`                                                          |
| `E109` | English block/`for`/`return` form is wrong         | `if 1 > 0 print(1);`            | `E109` (use `if (<cond>) { ... }`)                              |
| `E118` | `use` form is wrong                                | `use;`                          | `E118`                                                          |
| `E137` | Function alias form is wrong                       | `function as;`                  | `E137`                                                          |
| `E150` | Lambda form is wrong                               | `fn x { }`                      | `E150` (use `fn(<params>) { <body> }`)                          |
| `E151` | Ternary is missing `:` or the else side            | `x > 0 ? 1`                     | `E151`                                                          |
| `E152` | Destructuring form is wrong                        | `[a, b = xs;`                   | `E152`                                                          |
| `E153` | `switch` form is wrong                             | `switch x { }`                  | `E153`                                                          |
| `E156` | Myanmar `ရွေးရန်` form is wrong                    | `ရွေးရန် x`                     | `E156`                                                          |
| `E157` | Myanmar ternary form is wrong                      | `(x) ဖြစ်ရင်`                   | `E157`                                                          |
| `E158` | Myanmar destructuring form is wrong                | `[a, 1] သည် xs ဖြစ်၏။`          | `E158`                                                          |
| `E180` | Removed import spelling is used                    | `နည်းပညာများ math ကို သုံးမည်။` | `E180` (use `math ကို သုံးပါ။`)                                 |
| `E181` | Type mismatch                                      | `x :int = "a";`                 | `E181`                                                          |
| `E182` | Type or arity is wrong                             | —                               | `E182`                                                          |
| `E183` | Return type does not match                         | `fn f() -> int { return "a"; }` | `E183`                                                          |
| `E184` | `match` does not cover every case                  | —                               | `E184`                                                          |

## 5. Runtime error examples (catchable)

| Code   | Meaning                                         | Example                                | Caught by           |
| ------ | ----------------------------------------------- | -------------------------------------- | ------------------- |
| `E031` | Class has no such method / field                | `p.nope()`                             | `E031 ကို ဖမ်းပါ။`  |
| `E033` | Wrong argument count                            | `add(1)` for `fn add(a, b)`            | `E033 ကို ဖမ်းပါ။`  |
| `E035` | Name is not defined                             | `print(nope);`                         | `E035 ကို ဖမ်းပါ။`  |
| `E036` | Division by zero                                | `1 / 0`                                | `E036 ကို ဖမ်းပါ။`  |
| `E037` | Float division by zero                          | `1.0 / 0.0`                            | `E037 ကို ဖမ်းပါ။`  |
| `E038` | Remainder by zero                               | `1 % 0`                                | `E038 ကို ဖမ်းပါ။`  |
| `E039` | Float remainder by zero                         | `1.0 % 0.0`                            | `E039 ကို ဖမ်းပါ။`  |
| `E040` | Operator cannot take this kind                  | `1 + "a"`                              | `E040 ကို ဖမ်းပါ။`  |
| `E042` | Ordering values of different kinds              | `"a" < 1`                              | `E042 ကို ဖမ်းပါ။`  |
| `E043` | Condition is not a bool                         | `if (1) { }`                           | `E043 ကို ဖမ်းပါ။`  |
| `E045` | Value cannot be iterated                        | `for x in true { }`                    | `E045 ကို ဖမ်းပါ။`  |
| `E048` | Index is not an int                             | `xs["a"]`                              | `E048 ကို ဖမ်းပါ။`  |
| `E049` | Index out of range                              | `[1, 2][5]`                            | `E049 ကို ဖမ်းပါ။`  |
| `E051` | Store into a non-collection                     | `1[0] = 2`                             | `E051 ကို ဖမ်းပါ။`  |
| `E053` | Key is not text for a dict read                 | `d[1]`                                 | `E053 ကို ဖမ်းပါ။`  |
| `E082` | Field does not exist                            | `p.nope`                               | `E082 ကို ဖမ်းပါ။`  |
| `E083` | Value is not an object                          | `1.x`                                  | `E083 ကို ဖမ်းပါ။`  |
| `E034` | Wrong argument type                             | `min("a", 1)`                          | `E034 ကို ဖမ်းပါ။`  |
| `E103` | Value does not match the declared type          | `x :int = "a";`                        | `E103 ကို ဖမ်းပါ။`  |
| `E104` | Write to a `pin` name                           | `pin x :int = 1; x = 2;`               | `E104 ကို ဖမ်းပါ။`  |
| `E110` | Builtin got the wrong argument count or kind    | `abs(true)`                            | `E110 ကို ဖမ်းပါ။`  |
| `E111` | `sqrt` of a negative number                     | `sqrt(-1)`                             | `E111 ကို ဖမ်းပါ။`  |
| `E129` | Server argument is wrong                        | `server` call with a wrong argument    | `E129 ကို ဖမ်းပါ။`  |
| `E130` | Route path is not text                          | `route` with a non-text path           | `E130 ကို ဖမ်းပါ။`  |
| `E131` | Server cannot open its port                     | `server`                               | `E131 ကို ဖမ်းပါ။`  |
| `E132` | JSON text cannot be read                        | `json.parse("not json")`               | `E132 ကို ဖမ်းပါ။`  |
| `E133` | Value cannot be written as JSON                 | `json.stringify(fn)`                   | `E133 ကို ဖမ်းပါ။`  |
| `E140` | File cannot be read                             | `file.read("missing.txt")`             | `E140 ကို ဖမ်းပါ။`  |
| `E141` | File cannot be written                          | `file.write(...)`                      | `E141 ကို ဖမ်းပါ။`  |
| `E142` | File cannot be deleted                          | `file.delete(...)`                     | `E142 ကို ဖမ်းပါ။`  |
| `E143` | Folder cannot be listed                         | `file.list(...)`                       | `E143 ကို ဖမ်းပါ။`  |
| `E144` | File path is not text                           | `file.read(1)`                         | `E144 ကို ဖမ်းပါ။`  |
| `E145` | File size cannot be read                        | `file.size(...)`                       | `E145 ကို ဖမ်းပါ။`  |
| `E055` | Text conversion failed                          | `int("abc")`                           | `E055 ကို ဖမ်းပါ။`  |
| `E058` | Placeholder name is unknown                     | `{name}`                               | `E058 ကို ဖမ်းပါ။`  |
| `E059` | Placeholder is not set yet                      | `{name}`                               | `E059 ကို ဖမ်းပါ။`  |
| `E060` | Placeholder used with no class body             | `{self.x}` outside a class             | `E060 ကို ဖမ်းပါ။`  |
| `E061` | `sleep`/wait time is invalid                    | `sleep(-1)`                            | `E061 ကို ဖမ်းပါ။`  |
| `E062` | Library source was not found                    | `math ကို သုံးပါ။` (no library)        | `E062 ကို ဖမ်းပါ။`  |
| `E064` | Random range is wrong (start > end)             | `random(10, 1)`                        | `E064 ကို ဖမ်းပါ။`  |
| `E065` | Random range is wrong                           | `random(10, 1)`                        | `E065 ကို ဖမ်းပါ။`  |
| `E066` | Library file cannot be read                     | —                                      | `E066 ကို ဖမ်းပါ။`  |
| `E067` | Library file cannot be parsed                   | —                                      | `E067 ကို ဖမ်းပါ။`  |
| `E079` | `request` URL is empty or not text              | `request.get("")`                      | `E079 ကို ဖမ်းပါ။`  |
| `E080` | `request` GET failed                            | `request.get("http://bad host")`       | `E080 ကို ဖမ်းပါ။`  |
| `E081` | `request` POST failed                           | `request.post("http://bad host", "x")` | `E081 ကို ဖမ်းပါ။`  |
| `E085` | Library not found                               | `math ကို သုံးပါ။`                     | `E085 ကို ဖမ်းပါ။`  |
| `E086` | Library has no such function                    | `math.nope()`                          | `E086 ကို ဖမ်းပါ။`  |
| `E087` | Library function got the wrong argument count   | `json.parse()`                         | `E087 ကို ဖမ်းပါ။`  |
| `E089` | Library not imported before use                 | `json.parse("[]")` with no `use`       | `E089 ကို ဖမ်းပါ။`  |
| `E090` | Library argument must be a number               | `math.round("a")`                      | `E090 ကို ဖမ်းပါ။`  |
| `E091` | `random.choice` got an empty collection         | `random.choice([])`                    | `E091 ကို ဖမ်းပါ။`  |
| `E092` | Library needs text, list, tuple or set          | —                                      | `E092 ကို ဖမ်းပါ။`  |
| `E119` | Recursive library import                        | —                                      | `E119 ကို ဖမ်းပါ။`  |
| `E120` | `App` method got the wrong handle               | —                                      | `E120 ကို ဖမ်းပါ။`  |
| `E121` | `App` handle was not found                      | —                                      | `E121 ကို ဖမ်းပါ။`  |
| `E122` | Widget does not support the operation           | —                                      | `E122 ကို ဖမ်းပါ။`  |
| `E123` | `App.run` failed                                | —                                      | `E123 ကို ဖမ်းပါ။`  |
| `E124` | `App` call failed                               | —                                      | `E124 ကို ဖမ်းပါ။`  |
| `E125` | Color name is not known                         | `color("nope")`                        | `E125 ကို ဖမ်းပါ။`  |
| `E126` | `App` argument has the wrong type               | —                                      | `E126 ကို ဖမ်းပါ။`  |
| `E127` | `App` callback function was not found           | —                                      | `E127 ကို ဖမ်းပါ။`  |
| `E128` | `App.number` text is not a number               | `App.number("abc")`                    | `E128 ကို ဖမ်းပါ။`  |
| `E041` | Comparison or operation needs a matching kind   | `[1] < [2]`                            | `E041 ကို ဖမ်းပါ။`  |
| `E044` | `for` loop target is not iterable               | `for x in 1.5 { }`                     | `E044 ကို ဖမ်းပါ။`  |
| `E046` | `for` loop over a non-collection                | `for x in 1 { }`                       | `E046 ကို ဖမ်းပါ။`  |
| `E047` | Number literal is not valid (e.g. out of range) | `x = 99999999999999999999999;`         | `E047 ကို ဖမ်းပါ။`  |
| `E154` | Destructuring value is not a list/tuple         | `a, b = 5;`                            | `E154 ကို ဖမ်းပါ။`  |
| `E155` | Destructuring name/item counts differ           | `[a, b] = [1];`                        | `E155 ကို ဖမ်းပါ။`  |
| `E185` | Dict key is not text                            | `d[true] = 1;`                         | `E185 ကို ဖမ်းပါ။`  |
| `E178` | User raise                                      | `"boom" ကို MyErr အမည်ဖြင့် ပစ်ပါ။`    | `MyErr ကို ဖမ်းပါ။` |

## 6. Warnings

Warnings do not stop the program. They are printed before the program runs.

| Code   | Meaning                | Example          |
| ------ | ---------------------- | ---------------- |
| `W001` | Variable is never used | `x = 1;`         |
| `W009` | Empty `if` branch      | `if (x > 0) { }` |

See `src/sema/warnings.rs` for the full warning list (`W001`–`W010`).

## 7. Quick examples

Valid semicolon-terminated line (English syntax):

```
x :int = 1;
print(x);
```

Syntax error (causes `E002` at build time):

```
x = 1
```

Try/catch on a runtime error:

```
စမ်းရန်
    print(1 / 0);
E036 ကို ဖမ်းပါ။
    print("divided by zero");
ပြီး။
```

User raise and catch:

```
စမ်းရန်
    "insufficient" ကို InsufficientFunds အမည်ဖြင့် ပစ်ပါ။
InsufficientFunds ကို ဖမ်းပါ။
    print(InsufficientFunds);
ပြီး။
```

## Notes

- The parser reports most syntax errors in Myanmar text; the code (`E###`) is
  always the first word.
- Native builds (`akk build`) compile each runtime error that the program can
  reach; a catch clause for a code that the program has no catchable runtime
  error for is refused with `E177` (see `KEYWORDS_AND_FUNCTIONS.md`).
- `E177` and `E176` are build refusals, not catchable runtime errors.
