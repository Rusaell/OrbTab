# Privacy Policy — OrbTab

**Last updated:** December 2026

OrbTab is a free, open-source browser extension licensed under the **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)**. Protecting your privacy is a core design principle of the project.

## Summary

- **Zero Telemetry & Zero Analytics:** OrbTab does not collect, track, store, or transmit usage analytics, browsing history, IP addresses, or personal information.
- **Zero Ads & Zero Monetization:** No advertising SDKs, affiliate links, or sponsored content.
- **100% Local Data Storage:** Your bookmarks, workspaces, scratchpad notes, calculator history, themes, and preferences stay strictly on your device.

## How Data Is Stored Locally

- **Configuration & Bookmarks:** Stored locally using the browser's `storage.local` API (with `localStorage` fallback outside extension contexts).
- **Local Wallpapers (Photos & Looping Videos):** Stored strictly offline in your browser's local `IndexedDB` (`aethertab_media_v1`). Media files are never uploaded anywhere.

## Permissions Explained

- **`storage`:** Saves your bookmarks, workspace profiles, custom themes, and settings locally.
- **`search`:** Sends a search query to your browser's default search engine only when you explicitly submit a search using the **System** engine option.
- **`favicon`** *(Chromium-based browsers only)*: Reads locally cached website icons via the browser's built-in `_favicon/` endpoint when the **Browser cache** icon mode is enabled, without making external network requests from the extension.

## Optional User-Initiated Network Requests

By default, OrbTab operates offline. External network requests occur **only** when you explicitly initiate or configure them:

1. Clicking a bookmark or submitting a search navigates to the destination website or your selected search provider.
2. Switching the icon mode to **DuckDuckGo** or **Direct `/favicon.ico`** loads bookmark icons directly from those origins. (The built-in **Theme-colored**, **Brand-colored**, and **Monogram** modes are 100% offline.)
3. Manually pasting a remote image URL (`https://...`) as a custom wallpaper loads that image directly from the URL you specified.

## Deleting or Exporting Your Data

- Export or inspect your entire configuration anytime via **Settings → Export JSON / Edit JSON**.
- Remove custom wallpapers anytime via **Settings → Remove media**.
- Uninstalling OrbTab deletes all extension data stored in `storage.local` and `IndexedDB`.

## Source Code & Contact

OrbTab is completely open-source and auditable:
- Repository: https://github.com/Rusaell/orbtab
- Issues & Questions: https://github.com/Rusaell/orbtab/issues
