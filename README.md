# Dotflex

Dotflex is a customizable Windows desktop dock with pinned and running apps, widgets, quick settings, and system controls.

## Build on Windows

Requirements: Windows 10 or 11, Node.js 20+, Rust stable with the MSVC toolchain, and WebView2.

```powershell
npm ci
npm run build
npm run tauri -- build --bundles nsis
```

The NSIS installer is written to `src-tauri/target/release/bundle/nsis/` (or the configured Cargo target directory).

## Data and privacy

Settings and local data are stored under `%APPDATA%\dotflex`. The first run copies data from an existing Lucent, WinGloss, or WinGlass installation when Dotflex has no data folder yet; the old data is kept as a backup. Automatic updates will be added after Dotflex has its own release channel.

Source code is distributed under the MIT license. The original license notice is retained in [LICENSE](LICENSE).
