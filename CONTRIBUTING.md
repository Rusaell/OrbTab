# Contributing to OrbTab

Thank you for your interest in contributing!

All contributions to this repository are licensed under **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)**, as specified in `COPYING`.

## Guidelines

1. Keep the codebase dependency-free (no external npm/CDN runtime dependencies) so it stays lightweight, auditable, and easy to review for Chrome Web Store and Mozilla AMO.
2. Include the standard `SPDX-License-Identifier: GPL-3.0-or-later` header in any new source files.
3. Never introduce inline scripts, `eval()`, or unsanitized `innerHTML` on user-supplied values.
4. Test builds for both targets with `python3 build.py`.
