# OrbTab

English | [Русский](README.ru.md)

Fast, animated, **100% private** customizable New Tab extension for **Chromium-based** and **Firefox-based** browsers.

Licensed under the **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)**.

![OrbTab New Tab](docs/screenshots/01-hero-dark.webp)

[View full screenshot gallery →](docs/SCREENSHOTS.md)

## Highlights

- **Zero Telemetry & Zero External Dependencies** — pure ES Modules, CSS, CSP-safe (`script-src 'self'`), offline SVG service icons, and optional browser-cached favicons (`_favicon` on Chromium).
- **First-Run Setup Wizard** — guided 7-step onboarding with live preview and orbiting light core (re-launchable anytime from Settings).
- **Kinetic Particle Clock & Living Space Canvas** — morphing particle digits, 6 spacetime grid styles, 7 cursor/idle light core entities, tactile click/typing waves, and smooth 3D card tilt toward cursor or orb.
- **Modular Bento Grid (`0.5×` to `12×`)** — drag card edges/corners in Edit Mode (`E`) with magnetic blueprint snapping, shrink cards to `0.5` icon-only mini tiles, or stretch to multi-column groups; drag-and-drop cards across rows & profiles.
- **Per-Workspace Scratchpad & Adaptive Calculator** — CSP-safe recursive-descent math parser (no `eval`), smart parenthesis balancing, scientific functions, HEX/BIN base strip, and calculation history.
- **Local Photo & Video Wallpapers** — upload images or looping `.mp4`/`.webm` videos stored offline in local `IndexedDB` (zero network calls, auto-paused on hidden tabs).
- **Theme Studio & Auto-Generation** — built-in themes, system dark/light sync, harmonious palette generator with WCAG contrast checks, and timer/on-open theme rotation.
- **Flexible Edge Peninsula Docks** — place workspace switcher & settings button on `top`, `bottom`, `left`, or `right` edges, plus custom cards-only scroll rail.

## Shortcuts

- `E` — Toggle Edit Mode (resize & reorder cards, edit links)
- `/` or `Ctrl/Cmd + K` — Focus search bar (searches links across all profiles)
- `Alt + 1..9` — Switch workspace profiles with 2D camera pan
- `Right-Click` — Contextual menu on links, cards, clock, search, workspaces, or background

## Installation (GitHub)

### 1. From GitHub Releases (Pre-built Packages)
Download the latest release from [GitHub Releases](https://github.com/Rusaell/orbtab/releases):
- **Chromium / Brave / Vivaldi / Edge / Ungoogled Chromium:**
  1. Download and extract `orbtab-chromium.zip`.
  2. Open `chrome://extensions` and enable **Developer mode**.
  3. Click **Load unpacked** and select the extracted folder.
- **Firefox / LibreWolf / Floorp / Zen:**
  - *Temporary install:* Open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → select `manifest.json` from the extracted archive (or build `dist/firefox/manifest.json`).
  - *Permanent local install (Developer Edition / Nightly / LibreWolf / Floorp):* set `xpinstall.signatures.required` to `false` in `about:config` and install `orbtab-firefox.xpi` via `about:addons`.

### 2. Build from Source
```bash
git clone https://github.com/Rusaell/orbtab.git
cd orbtab
python3 build.py
```
Build outputs:
- `dist/chromium/` + `dist/orbtab-chromium.zip`
- `dist/firefox/` + `dist/orbtab-firefox.xpi`

## Privacy & License

- **Privacy:** Zero telemetry, zero ads, 100% local storage. See [PRIVACY.md](PRIVACY.md).
- **Contributing:** See [CONTRIBUTING.md](CONTRIBUTING.md).
- **License:** [GNU General Public License v3.0 or later (`GPL-3.0-or-later`)](COPYING).
