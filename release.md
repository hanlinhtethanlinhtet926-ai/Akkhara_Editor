# Akkhara Editor v1.3.4

## What's New
- Added terminal command suggestions for PowerShell, cmd, bash, zsh, fish, and sh.
- Added terminal suggestions in Settings, with custom command support.
- Added app language support for English and Myanmar, saved between restarts.
- Added IME-friendly Tab and Enter completion for Myanmar keyboard input in the editor.
- Added file drag and drop from the computer into Explorer, and move between folders.
- Added terminal control keys for Ctrl+C, Ctrl+D, Ctrl+Z, Ctrl+L, and Esc.
- Added safer terminal tab numbering.

## Fixes
- Fixed false `E002` on Myanmar condition headers ending with `ဖြစ်ရင်`, `မဖြစ်ရင်`, `ဖြစ်နေရင်`, and `မဖြစ်နေရင်`.
- Fixed several terminal input and tab handling issues.

## Build
- `npm run build` passes.
- `npm run test:diag` passes (100 fixtures).
