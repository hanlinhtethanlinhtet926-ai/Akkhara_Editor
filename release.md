# Akkhara Editor v1.2.0

## What's New
- Added a unified GitHub Actions workflow for downloadable Windows, Linux, macOS, iOS, and Android files.
- Made Android and iOS release workflows runnable with valid Tauri build commands.
- Added Android AAB build support with runner SDK and NDK paths.
- Added iOS archive build support for runners without Apple signing secrets.
- Gated desktop-only terminal support so mobile builds compile.
- Added cdylib crate type for Android builds.

## Fixes
- Fixed Android build failure caused by the termios crate.
- Fixed iOS build failure caused by the empty development team value.
- Fixed iOS export method value (`app-store-connect`).

## Build
- `npm run build` passes.
- `npm run test:diag` passes (96 fixtures).
- Android workflow test passed.
- iOS workflow test passed.
