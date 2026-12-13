# Codr

An installable, offline-first codebase explorer built for the iPad (and any modern browser).

- **VS Code-style project navigation:** collapsible file tree with active-file reveal, inline file filter, language badges, full-text regex/case-sensitive search, and saved bookmarks (pinned files and bookmarked lines).
- **Syntax highlighting + clickable symbol hyperlinks:** powered by `highlight.js` with Dark, Light, and Warm themes. Tap classes, interfaces, types, structs, traits, enums, imports, and functions/methods to jump straight to their definitions — with Back/Forward navigation history, a disambiguation picker for overloaded names, and Find References when tapping a definition.
- **Multi-language converter CLI:** packs any local folder of **C# / .NET, TypeScript / JavaScript, Java, Python, Rust, and Go** (plus all common config/web/text formats) into a compact `.codr.gz` bundle or a GitHub Pages-ready `projects/` folder.
- **Works 100% offline:** all app assets are precached by the service worker, and loaded codebases + bookmarks live in IndexedDB on your iPad. Import private codebases locally via AirDrop / iCloud Drive / Files with zero cloud upload required, or sync hosted projects incrementally like Cortado.

See [SETUP.md](SETUP.md) for running locally, converting your own codebases, deploying to GitHub Pages, and installing Codr on your iPad.
