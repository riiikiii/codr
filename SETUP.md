# Codr Setup & Usage Guide

## 1. Run Locally

```powershell
npm install
npm run dev
```

Open `http://localhost:5173`. The dev server automatically indexes `sample-project/` (a multi-language demo repo with C#, TypeScript, Java, Python, Rust, and Go) so you can browse and click through classes immediately.

To point the dev server at another local codebase directly:

```powershell
$env:DEV_PROJECT_DIR = "C:\code\MyRepo"
npm run dev
```

## 2. Convert Any Codebase Folder

### Option A — Portable `.codr.gz` Bundle (Best for Private Codebases)

Convert any folder on your PC into a single compressed offline bundle:

```powershell
npm run convert -- C:\code\MyRepo
```

This creates `dist-bundles/myrepo.codr.gz` (typically 5–8× smaller than raw source).

Useful flags:
- `--name "Order Platform"` — custom display name
- `-o C:\Users\you\Desktop\orders.codr.gz` — custom output path
- `--format json` — emit uncompressed `.codr.json` instead of gzip
- `--max-file-size 2048` — change max per-file size in KB (default `1024`)
- `--exclude generated --exclude migrations` — skip extra folders

**Load onto your iPad:**
1. Send the `.codr.gz` file to your iPad via **AirDrop**, **iCloud Drive**, or **Files**.
2. Open **Codr** on your iPad, tap the project switcher at the top-left of the sidebar → **Choose File**, and pick the `.codr.gz` bundle.
3. Codr decompresses and stores the entire codebase + symbol index into IndexedDB on your iPad. You can turn on Airplane Mode and browse, search, bookmark, and click through classes completely offline.

### Option B — Hosted Incremental Sync (Cortado-Style via GitHub Pages)

If you want to publish a codebase alongside the app (so opening Codr automatically downloads only changed files by MD5):

```powershell
npm run convert -- C:\code\MyPublicRepo --publish
```

This writes `projects/<slug>/manifest.json` + per-file JSON payloads and updates `projects/index.json`. Commit and push to `main` to publish via GitHub Pages.

> **Note:** Everything committed under `projects/` on a public GitHub repo is public. Use Option A (`.codr.gz` bundle import) for private repositories.

## 3. Deploy & Install on iPad

1. Push this repo to GitHub (`main` branch).
2. In your GitHub repo: **Settings → Pages → Build and deployment → Source:** choose **GitHub Actions**.
3. Wait for the `Deploy to GitHub Pages` workflow to finish, then open `https://<you>.github.io/codr/` in **Safari** on your iPad.
4. Tap **Share → Add to Home Screen**, then launch **Codr** from your Home Screen.

## 4. Navigation Tips & Shortcuts

- **Click a class / interface / struct / import / method** to jump to its definition.
- **Long-press** (or `⌘`-click) a link to open its target in a new tab.
- **Tap a symbol's declaration** (e.g. `class OrderService`) to list all references to it across the project.
- **Tap any line number** in the gutter to bookmark that line offline.
- **Back / Forward:** toolbar arrows or `⌥←` / `⌥→`.
- **Command Palette:** `⌘K` (or tap search in top-right) — switch between **Files**, **`@Symbols`**, and **`/Full Text`**.
- **File Outline:** `⇧⌘O` or tap the outline icon / breadcrumb symbol.
- **Portrait iPad:** swipe in from the left edge to open the sidebar; swipe left on the sidebar to close it.
