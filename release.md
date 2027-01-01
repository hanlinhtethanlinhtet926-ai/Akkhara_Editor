# Akkhara Editor v1.1.0

## What's New
- Added explorer, search, source control, debug, and terminal panels.
- Added styled alert modal and App_Icon logo.
- Added context menus and terminal selection menu.
- Added drag-and-drop file moves into folders.
- Added minimap cursor label styling.
- Added undo/redo support in both editors.
- Updated Akkhara suggest and highlight word lists.
- Fixed live syntax checker false positives for terminated call lines and Myanmar function headers with English-style params.
- Supported `value အတွက် 10, 20 ကို add။` call form.
- Added GitHub Actions workflows for desktop, Android, and iOS releases.

## Fixes
- Reverted custom cursor styling to standard browser cursors.
- Improved parser E023 terminator handling.

## Build
- `npm run build` passes.
- `npm run test:diag` passes (96 fixtures).
