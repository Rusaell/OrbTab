/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 * Copyright (C) 2026 OrbTab Contributors
 *
 * Synchronous pre-paint theme & optional wallpaper-poster bootstrapper.
 */
(function () {
  try {
    const raw =
      globalThis.localStorage?.getItem("orbtab_boot_cache_v1") ||
      globalThis.localStorage?.getItem("aethertab_boot_cache_v1");
    if (!raw) return;
    const cache = JSON.parse(raw);
    if (!cache || typeof cache !== "object") return;

    const root = document.documentElement;
    if (cache.locale === "en" || cache.locale === "ru") {
      root.lang = cache.locale;
    }
    if (cache.animations === false) {
      root.classList.add("no-animations");
    }
    if (cache.showNebulae === false) {
      root.classList.add("no-nebulae");
    }

    if (cache.vars && typeof cache.vars === "object") {
      for (const [k, v] of Object.entries(cache.vars)) {
        if (typeof k === "string" && k.startsWith("--") && typeof v === "string") {
          root.style.setProperty(k, v);
        }
      }
    }

    if (cache.bootOptWallpaperPoster !== false) {
      let posterUrl = "";
      if (cache.bgSource === "local") {
        posterUrl =
          globalThis.localStorage?.getItem("orbtab_bg_poster_v1") ||
          globalThis.localStorage?.getItem("aethertab_bg_poster_v1") ||
          "";
      } else if (cache.bgSource === "url" && typeof cache.bgUrl === "string") {
        posterUrl = cache.bgUrl;
      }
      if (
        posterUrl &&
        /^(data:image\/|https?:\/\/)/i.test(posterUrl) &&
        !/["\\\n\r]/.test(posterUrl)
      ) {
        root.style.setProperty("--bg-boot-poster", `url("${posterUrl}")`);
        root.classList.add("has-boot-wallpaper");
      }
    }

    const sysDark = globalThis.matchMedia?.("(prefers-color-scheme: dark)")?.matches;
    const schemeChanged =
      cache.themeMode === "system" &&
      typeof cache.systemIsDark === "boolean" &&
      typeof sysDark === "boolean" &&
      sysDark !== cache.systemIsDark;

    if (schemeChanged) {
      root.setAttribute("data-theme", sysDark ? "obsidian-aurora" : "paper-light");
      return;
    }

    if (typeof cache.themeAttr === "string" && cache.themeAttr) {
      root.setAttribute("data-theme", cache.themeAttr);
    }
  } catch {
    // Ignore storage read errors
  }
})();
