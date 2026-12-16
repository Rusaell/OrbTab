/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 * Copyright (C) 2026 OrbTab Contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 */

import { BUNDLED_DEFAULT_CONFIG } from "./defaultConfig.js";
import { storageGet, storageSet } from "./platform.js";

const STORAGE_KEY = "orbtab_config_v1";

export const BUILTIN_THEMES = [
  { id: "obsidian-aurora", name: "Obsidian Aurora", defaultRole: "dark", dots: ["#050811", "#38bdf8", "#a78bfa"] },
  { id: "nordic-frost", name: "Nordic Frost", defaultRole: "dark", dots: ["#12161f", "#88c0d0", "#81a1c1"] },
  { id: "solarized-ember", name: "Solarized Ember", defaultRole: "neutral", dots: ["#0e0907", "#fb923c", "#f43f5e"] },
  { id: "paper-light", name: "Paper Light", defaultRole: "light", dots: ["#eaf0f7", "#0284c7", "#7c3aed"] }
];

export const SEARCH_ENGINES = [
  { id: "system", short: "System", name: "System", url: "" },
  { id: "duckduckgo", short: "DDG", name: "DuckDuckGo", url: "https://duckduckgo.com/?q={q}" },
  { id: "google", short: "Google", name: "Google", url: "https://www.google.com/search?q={q}" },
  { id: "yandex", short: "Яндекс", name: "Яндекс", url: "https://ya.ru/search/?text={q}" },
  { id: "startpage", short: "Startpage", name: "Startpage", url: "https://www.startpage.com/sp/search?query={q}" },
  { id: "custom", short: "Custom", name: "Custom URL", url: "https://search.disroot.org/search?q={q}" }
];

export const ACCENT_SWATCHES = [
  "#38bdf8",
  "#a78bfa",
  "#34d399",
  "#ff4d6d",
  "#f59e0b",
  "#fb7185",
  "#22d3ee",
  "#818cf8"
];

export const DEFAULT_THEME_ROLES = {
  "obsidian-aurora": "dark",
  "nordic-frost": "dark",
  "solarized-ember": "neutral",
  "paper-light": "light"
};

export const DEFAULT_SETTINGS = {
  theme: "obsidian-aurora",
  themeMode: "system",
  darkThemeId: "obsidian-aurora",
  lightThemeId: "paper-light",
  themeRoles: { ...DEFAULT_THEME_ROLES },
  rotationTrigger: "on-open",
  rotationSource: "generate",
  rotationIntervalSec: 60,
  rotationList: ["obsidian-aurora", "solarized-ember", "paper-light"],
  rotationDarkList: ["obsidian-aurora", "nordic-frost", "solarized-ember"],
  rotationLightList: ["paper-light", "solarized-ember"],
  genTone: "dark",
  locale: "ru",
  openInNewTab: false,
  showClock: true,
  showSeconds: true,
  showGreeting: true,
  showSearch: true,
  showScratchpad: true,
  showCalculator: true,
  workspaceLayout: "cols-3",
  workspaceDockPosition: "right",
  controlDockPosition: "right",
  activeWorkspaceId: "ws-1",
  searchEngine: "system",
  customSearchUrl: "https://search.disroot.org/search?q={q}",
  iconMode: "browser",
  showIconBackdrop: true,
  recolorFavicons: false,
  animations: true,
  showNebulae: true,
  showParticles: true,
  cardTiltEnabled: true,
  cardTiltStrength: 1.0,
  cardDensity: "comfortable",
  columns: "6",
  glassOpacity: 0.46,
  glassBlur: 12,
  gridStyle: "dots",
  cursorStyle: "orbital-atoms",
  gridOpacity: 0.20,
  clickShockMode: "elastic",
  clickShockStrength: 0.5,
  typeShockMode: "elastic",
  typeShockStrength: 0.5,
  bgImageSource: "none",
  bgMediaType: "image",
  bgImageUrl: "",
  bgImageOpacity: 0.78,
  bgImageDim: 0.36,
  bgImageBlur: 0,
  bgImageFit: "cover",
  bootOptWallpaperPoster: true,
  bootOptDeferCanvas: false,
  bootOptLazyPanes: true,
  bootOptLowDpr: false,
  workspaceTitle: "OrbTab"
};

const CUSTOM_CSS_VARS = [
  "--bg-base",
  "--surface-rgb",
  "--surface-hover-rgb",
  "--bg-elevated",
  "--bg-card-hover",
  "--bg-tile",
  "--bg-tile-hover",
  "--bg-modal",
  "--bg-input",
  "--border-subtle",
  "--border-strong",
  "--specular",
  "--text-primary",
  "--text-secondary",
  "--text-muted",
  "--accent-primary",
  "--accent-secondary",
  "--accent-glow",
  "--nebula-1",
  "--nebula-2",
  "--nebula-3",
  "--grid-rgba",
  "--grid-warp-rgb",
  "--core-rgb",
  "--core-sec-rgb",
  "--particle-rgb",
  "--shadow-card"
];

export function cloneConfig(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function makeId(prefix = "id") {
  if (globalThis.crypto?.randomUUID) {
    return `${prefix}-${globalThis.crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function normalizeUrl(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  const withScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (!["http:", "https:", "mailto:", "ftp:"].includes(parsed.protocol)) {
      return "";
    }
    return parsed.href;
  } catch {
    return "";
  }
}

export function sanitizeHexColor(raw, fallback = "#38bdf8") {
  const val = String(raw || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(val) ? val : fallback;
}

export function sanitizeSpan(val, max = 12) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 1;
  const stepped = Math.round(n * 2) / 2;
  return Math.min(max, Math.max(0.5, stepped));
}

export function sanitizeCalcCols(val, max = 12) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(max, Math.max(1, Math.round(n)));
}

function hexToRgbTuple(hex) {
  const clean = sanitizeHexColor(hex, "#000000").slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16)
  ];
}

export function getWorkspaceCoords(index, layout = "cols-3") {
  switch (layout) {
    case "row":
      return { col: index, row: 0 };
    case "col":
      return { col: 0, row: index };
    case "cols-2":
      return { col: index % 2, row: Math.floor(index / 2) };
    case "cols-4":
      return { col: index % 4, row: Math.floor(index / 4) };
    case "cols-3":
    default:
      return { col: index % 3, row: Math.floor(index / 3) };
  }
}

export function getActiveWorkspace(config) {
  const list = config.workspaces || [];
  return list.find((w) => w.id === config.settings.activeWorkspaceId) || list[0];
}

export function getAllThemes(config) {
  const builtins = BUILTIN_THEMES.map((b) => ({
    ...b,
    isCustom: false,
    role: b.defaultRole
  }));
  const customs = (config.customThemes || []).map((c) => ({
    id: c.id,
    name: c.name,
    isCustom: true,
    role: c.role || "neutral",
    dots: [c.bgBase, c.accentPrimary, c.accentSecondary],
    palette: c
  }));
  return [...builtins, ...customs];
}

export function resolveRotationPool(config, systemIsDark) {
  const s = config.settings;
  const all = getAllThemes(config);
  const byId = new Map(all.map((t) => [t.id, t]));

  if (s.themeMode === "system") {
    const rawList = systemIsDark ? s.rotationDarkList : s.rotationLightList;
    const targetRole = systemIsDark ? "dark" : "light";
    const filtered = (rawList || []).filter((id) => {
      const th = byId.get(id);
      return th && (th.role === targetRole || th.role === "neutral");
    });
    if (filtered.length > 0) return filtered;
    const fallback = all.filter((t) => t.role === targetRole || t.role === "neutral").map((t) => t.id);
    return fallback.length ? fallback : [systemIsDark ? "obsidian-aurora" : "paper-light"];
  }

  const validManual = (s.rotationList || []).filter((id) => byId.has(id));
  return validManual.length ? validManual : [s.theme || "obsidian-aurora"];
}

export function resolveActiveThemeId(config, systemIsDark, rotationSelectedId = null) {
  const all = getAllThemes(config);
  const validIds = new Set(all.map((t) => t.id));

  if (config.settings.rotationTrigger !== "off" && config.settings.rotationSource === "list") {
    if (rotationSelectedId && validIds.has(rotationSelectedId)) {
      return rotationSelectedId;
    }
    const pool = resolveRotationPool(config, systemIsDark);
    return pool[0];
  }

  if (config.settings.themeMode === "system") {
    const candidate = systemIsDark ? config.settings.darkThemeId : config.settings.lightThemeId;
    if (validIds.has(candidate)) {
      return candidate;
    }
    return systemIsDark ? "obsidian-aurora" : "paper-light";
  }

  return validIds.has(config.settings.theme) ? config.settings.theme : "obsidian-aurora";
}

function applyCustomPaletteVars(style, p) {
  const [bgR, bgG, bgB] = hexToRgbTuple(p.bgBase);
  const [sfR, sfG, sfB] = hexToRgbTuple(p.surface);
  const [txR, txG, txB] = hexToRgbTuple(p.textPrimary);
  const [a1R, a1G, a1B] = hexToRgbTuple(p.accentPrimary);
  const [a2R, a2G, a2B] = hexToRgbTuple(p.accentSecondary);

  const luma = (0.299 * bgR + 0.587 * bgG + 0.114 * bgB) / 255;
  const isLight = luma > 0.55;

  const hoverDelta = isLight ? 0 : 14;
  const clampByte = (n) => Math.max(0, Math.min(255, Math.round(n)));
  const hvR = clampByte(sfR + hoverDelta);
  const hvG = clampByte(sfG + hoverDelta);
  const hvB = clampByte(sfB + hoverDelta);

  style.setProperty("--bg-base", p.bgBase);
  style.setProperty("--surface-rgb", `${sfR}, ${sfG}, ${sfB}`);
  style.setProperty("--surface-hover-rgb", `${hvR}, ${hvG}, ${hvB}`);
  style.setProperty(
    "--bg-elevated",
    isLight
      ? "rgba(var(--surface-rgb), min(0.94, calc(var(--glass-opacity) + 0.18)))"
      : "rgba(var(--surface-rgb), var(--glass-opacity))"
  );
  style.setProperty(
    "--bg-card-hover",
    isLight
      ? "rgba(var(--surface-hover-rgb), min(0.98, calc(var(--glass-opacity) + 0.30)))"
      : "rgba(var(--surface-hover-rgb), min(0.92, calc(var(--glass-opacity) + 0.14)))"
  );
  style.setProperty("--bg-tile", isLight ? "rgba(15, 23, 42, 0.045)" : "rgba(255, 255, 255, 0.042)");
  style.setProperty("--bg-tile-hover", `rgba(${a1R}, ${a1G}, ${a1B}, ${isLight ? 0.11 : 0.13})`);
  style.setProperty("--bg-modal", `rgba(${sfR}, ${sfG}, ${sfB}, 0.96)`);
  style.setProperty("--bg-input", isLight ? "rgba(241, 245, 249, 0.92)" : `rgba(${bgR}, ${bgG}, ${bgB}, 0.78)`);

  style.setProperty("--border-subtle", isLight ? "rgba(15, 23, 42, 0.10)" : "rgba(255, 255, 255, 0.09)");
  style.setProperty("--border-strong", isLight ? "rgba(15, 23, 42, 0.20)" : "rgba(255, 255, 255, 0.19)");
  style.setProperty("--specular", isLight ? "rgba(255, 255, 255, 0.85)" : "rgba(255, 255, 255, 0.10)");

  style.setProperty("--text-primary", p.textPrimary);
  style.setProperty("--text-secondary", `rgba(${txR}, ${txG}, ${txB}, 0.72)`);
  style.setProperty("--text-muted", `rgba(${txR}, ${txG}, ${txB}, 0.50)`);

  style.setProperty("--accent-primary", p.accentPrimary);
  style.setProperty("--accent-secondary", p.accentSecondary);
  style.setProperty("--accent-glow", `rgba(${a1R}, ${a1G}, ${a1B}, 0.24)`);

  style.setProperty("--nebula-1", `rgba(${a1R}, ${a1G}, ${a1B}, ${isLight ? 0.24 : 0.42})`);
  style.setProperty("--nebula-2", `rgba(${a2R}, ${a2G}, ${a2B}, ${isLight ? 0.20 : 0.36})`);
  style.setProperty(
    "--nebula-3",
    `rgba(${Math.round((a1R + a2R) / 2)}, ${Math.round((a1G + a2G) / 2)}, ${Math.round((a1B + a2B) / 2)}, ${isLight ? 0.16 : 0.30})`
  );

  style.setProperty("--grid-rgba", `rgba(${txR}, ${txG}, ${txB}, ${isLight ? 0.065 : 0.075})`);
  style.setProperty("--grid-warp-rgb", `${a1R}, ${a1G}, ${a1B}`);
  style.setProperty("--core-rgb", `${a1R}, ${a1G}, ${a1B}`);
  style.setProperty("--core-sec-rgb", `${a2R}, ${a2G}, ${a2B}`);
  style.setProperty("--particle-rgb", `${a1R}, ${a1G}, ${a1B}`);
  style.setProperty(
    "--shadow-card",
    isLight
      ? "0 14px 34px -16px rgba(15, 23, 42, 0.14)"
      : "0 18px 44px -18px rgba(0, 0, 0, 0.76)"
  );
}

function writeBootThemeCache(config, systemIsDark, themeAttr, isCustom) {
  try {
    const style = document.documentElement.style;
    const vars = {
      "--glass-opacity": String(config.settings.glassOpacity ?? 0.46),
      "--glass-blur": `${config.settings.glassBlur ?? 12}px`
    };
    if (isCustom) {
      for (const k of CUSTOM_CSS_VARS) {
        const val = style.getPropertyValue(k);
        if (val) vars[k] = val;
      }
    }
    const s = config.settings;
    if (s.bgImageSource && s.bgImageSource !== "none") {
      const blurPx = s.bgImageBlur ?? 0;
      vars["--bg-image-opacity"] = String(s.bgImageOpacity ?? 0.78);
      vars["--bg-image-dim"] = String(s.bgImageDim ?? 0.36);
      vars["--bg-image-blur"] = `${blurPx}px`;
      vars["--bg-image-scale"] = blurPx > 0 ? (1 + blurPx * 0.003).toFixed(3) : "1";
      vars["--bg-image-fit"] = s.bgImageFit === "contain" ? "contain" : "cover";
    }
    globalThis.localStorage?.setItem(
      "orbtab_boot_cache_v1",
      JSON.stringify({
        locale: s.locale,
        animations: s.animations !== false,
        showNebulae: s.showNebulae !== false,
        bootOptWallpaperPoster: Boolean(s.bootOptWallpaperPoster),
        themeMode: s.themeMode,
        systemIsDark: Boolean(systemIsDark),
        themeAttr,
        bgSource: s.bgImageSource || "none",
        bgUrl: s.bgImageSource === "url" ? (s.bgImageUrl || "") : "",
        vars
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function applyThemeToDocument(config, systemIsDark, runtimeOverride = null) {
  const root = document.documentElement;
  const style = root.style;

  style.setProperty("--glass-opacity", String(config.settings.glassOpacity ?? 0.46));
  style.setProperty("--glass-blur", `${config.settings.glassBlur ?? 12}px`);

  if (runtimeOverride && runtimeOverride.palette) {
    root.setAttribute("data-theme", "custom");
    applyCustomPaletteVars(style, runtimeOverride.palette);
    writeBootThemeCache(config, systemIsDark, "custom", true);
    return;
  }

  const activeId = resolveActiveThemeId(config, systemIsDark, runtimeOverride?.themeId || null);
  const all = getAllThemes(config);
  const themeObj = all.find((t) => t.id === activeId) || all[0];

  if (!themeObj.isCustom) {
    CUSTOM_CSS_VARS.forEach((v) => style.removeProperty(v));
    root.setAttribute("data-theme", themeObj.id);
    writeBootThemeCache(config, systemIsDark, themeObj.id, false);
    return;
  }

  root.setAttribute("data-theme", "custom");
  applyCustomPaletteVars(style, themeObj.palette);
  writeBootThemeCache(config, systemIsDark, "custom", true);
}

function normalizeGroupsArray(rawGroups) {
  return (Array.isArray(rawGroups) ? rawGroups : [])
    .filter((g) => g && typeof g === "object")
    .map((g, idx) => {
      const links = Array.isArray(g.links)
        ? g.links
            .filter((l) => l && typeof l === "object")
            .map((l) => {
              const safeUrl = normalizeUrl(l.url);
              if (!safeUrl) return null;
              return {
                id: typeof l.id === "string" && l.id.trim() ? l.id.trim() : makeId("link"),
                title: String(l.title || safeUrl).trim().slice(0, 80),
                url: safeUrl,
                subtitle: l.subtitle ? String(l.subtitle).trim().slice(0, 90) : "",
                icon: l.icon ? String(l.icon).trim().slice(0, 300) : ""
              };
            })
            .filter(Boolean)
        : [];

      return {
        id: typeof g.id === "string" && g.id.trim() ? g.id.trim() : makeId("grp"),
        title: String(g.title || `Group ${idx + 1}`).trim().slice(0, 60),
        icon: typeof g.icon === "string" && g.icon.trim() ? g.icon.trim() : "bookmark",
        accent: sanitizeHexColor(g.accent, ACCENT_SWATCHES[idx % ACCENT_SWATCHES.length]),
        spanCols: sanitizeSpan(g.spanCols, 12),
        spanRows: sanitizeSpan(g.spanRows, 8),
        links
      };
    });
}

export function validateAndNormalizeConfig(raw) {
  if (!raw || typeof raw !== "object" || (!Array.isArray(raw.workspaces) && !Array.isArray(raw.groups))) {
    throw new Error("Invalid config format: missing 'workspaces' or 'groups' array");
  }

  const rawSettings = raw.settings && typeof raw.settings === "object" ? raw.settings : {};
  const validEngines = new Set(SEARCH_ENGINES.map((e) => e.id));
  const validIconModes = new Set(["themed", "brand", "ddg", "direct", "browser", "monogram", "auto"]);
  const validCols = new Set([
    "auto", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"
  ]);
  const validRoles = new Set(["dark", "light", "neutral"]);
  const validTriggers = new Set(["off", "on-open", "timer"]);
  const validSources = new Set(["list", "generate"]);
  const validGenTones = new Set(["dark", "light", "both"]);
  const validGridStyles = new Set(["square", "hex", "triangle", "dots", "polar", "none"]);
  const validCursorStyles = new Set([
    "singularity",
    "planet-ring",
    "pulsar",
    "orbital-atoms",
    "prism-crystal",
    "comet-flare",
    "aurora-veil"
  ]);
  const validShockModes = new Set(["off", "ripple", "tremor", "pulse-wave", "elastic"]);
  const validWsLayouts = new Set(["cols-3", "cols-2", "cols-4", "row", "col"]);
  const validDockPositions = new Set(["bottom", "top", "left", "right"]);
  const validBgSources = new Set(["none", "local", "url"]);

  const customThemes = Array.isArray(raw.customThemes)
    ? raw.customThemes
        .filter((c) => c && typeof c === "object")
        .map((c, idx) => ({
          id: typeof c.id === "string" && c.id.trim() ? c.id.trim() : makeId("theme"),
          name: String(c.name || `Custom ${idx + 1}`).trim().slice(0, 40),
          role: validRoles.has(c.role) ? c.role : "neutral",
          bgBase: sanitizeHexColor(c.bgBase, "#0b101b"),
          surface: sanitizeHexColor(c.surface, "#151d2e"),
          textPrimary: sanitizeHexColor(c.textPrimary, "#f1f5f9"),
          accentPrimary: sanitizeHexColor(c.accentPrimary, "#38bdf8"),
          accentSecondary: sanitizeHexColor(c.accentSecondary, "#a78bfa"),
          seedColor: c.seedColor ? sanitizeHexColor(c.seedColor, c.accentPrimary || "#38bdf8") : "",
          baseTone: c.baseTone === "light" ? "light" : "dark"
        }))
    : [];

  const allValidThemeIds = new Set([
    ...BUILTIN_THEMES.map((b) => b.id),
    ...customThemes.map((c) => c.id)
  ]);

  const filterValidIds = (arr, fallback) => {
    if (!Array.isArray(arr)) return fallback;
    const uniq = [];
    for (const id of arr) {
      if (typeof id === "string" && allValidThemeIds.has(id) && !uniq.includes(id)) {
        uniq.push(id);
      }
    }
    return uniq;
  };

  let iconMode = validIconModes.has(rawSettings.iconMode)
    ? rawSettings.iconMode
    : DEFAULT_SETTINGS.iconMode;
  if (iconMode === "auto") iconMode = "themed";

  const themeMode =
    rawSettings.themeMode === "system" || rawSettings.themeMode === "auto" ? "system" : "manual";

  const rawInterval = Number(rawSettings.rotationIntervalSec);
  const rotationIntervalSec = Number.isFinite(rawInterval)
    ? Math.min(86400, Math.max(5, Math.round(rawInterval)))
    : DEFAULT_SETTINGS.rotationIntervalSec;

  const locale = rawSettings.locale === "en" ? "en" : "ru";

  let workspaces;
  if (Array.isArray(raw.workspaces) && raw.workspaces.length > 0) {
    workspaces = raw.workspaces
      .filter((w) => w && typeof w === "object")
      .map((w, idx) => ({
        id: typeof w.id === "string" && w.id.trim() ? w.id.trim() : makeId("ws"),
        name: String(w.name || (locale === "en" ? `Workspace ${idx + 1}` : `Профиль ${idx + 1}`))
          .trim()
          .slice(0, 40),
        showScratchpad:
          typeof w.showScratchpad === "boolean"
            ? w.showScratchpad
            : rawSettings.showScratchpad !== false,
        showCalculator:
          typeof w.showCalculator === "boolean"
            ? w.showCalculator
            : rawSettings.showCalculator !== false,
        scratchpad: typeof w.scratchpad === "string" ? w.scratchpad.slice(0, 12000) : "",
        scratchpadCols: sanitizeSpan(w.scratchpadCols, 12),
        scratchpadRows: sanitizeSpan(w.scratchpadRows, 8),
        scratchpadOrder:
          Number.isInteger(Number(w.scratchpadOrder)) && Number(w.scratchpadOrder) >= 0
            ? Math.min(999, Number(w.scratchpadOrder))
            : 998,
        calcExpression: typeof w.calcExpression === "string" ? w.calcExpression.slice(0, 200) : "",
        calcAngleMode: w.calcAngleMode === "rad" ? "rad" : "deg",
        calcHistory: Array.isArray(w.calcHistory)
          ? w.calcHistory
              .filter((h) => h && typeof h.expr === "string" && typeof h.res === "string")
              .slice(0, 16)
              .map((h) => ({ expr: h.expr.slice(0, 200), res: h.res.slice(0, 80) }))
          : [],
        calcCols: sanitizeCalcCols(w.calcCols, 12),
        calcRows: sanitizeSpan(w.calcRows, 8),
        calcOrder:
          Number.isInteger(Number(w.calcOrder)) && Number(w.calcOrder) >= 0
            ? Math.min(999, Number(w.calcOrder))
            : 999,
        groups: normalizeGroupsArray(w.groups)
      }));
  } else {
    workspaces = [
      {
        id: "ws-1",
        name: locale === "en" ? "Main" : "Основное",
        scratchpad: "",
        groups: normalizeGroupsArray(raw.groups)
      }
    ];
  }

  if (workspaces.length === 0) {
    workspaces = [
      {
        id: "ws-1",
        name: locale === "en" ? "Main" : "Основное",
        scratchpad: "",
        groups: []
      }
    ];
  }

  const validWsIds = new Set(workspaces.map((w) => w.id));
  const activeWorkspaceId = validWsIds.has(rawSettings.activeWorkspaceId)
    ? rawSettings.activeWorkspaceId
    : workspaces[0].id;

  const settings = {
    ...DEFAULT_SETTINGS,
    ...rawSettings,
    theme: allValidThemeIds.has(rawSettings.theme) ? rawSettings.theme : DEFAULT_SETTINGS.theme,
    themeMode,
    darkThemeId: allValidThemeIds.has(rawSettings.darkThemeId)
      ? rawSettings.darkThemeId
      : DEFAULT_SETTINGS.darkThemeId,
    lightThemeId: allValidThemeIds.has(rawSettings.lightThemeId)
      ? rawSettings.lightThemeId
      : DEFAULT_SETTINGS.lightThemeId,
    themeRoles: { ...DEFAULT_THEME_ROLES },
    rotationTrigger: validTriggers.has(rawSettings.rotationTrigger)
      ? rawSettings.rotationTrigger
      : DEFAULT_SETTINGS.rotationTrigger,
    rotationSource: validSources.has(rawSettings.rotationSource)
      ? rawSettings.rotationSource
      : DEFAULT_SETTINGS.rotationSource,
    rotationIntervalSec,
    rotationList: filterValidIds(rawSettings.rotationList, [...DEFAULT_SETTINGS.rotationList]),
    rotationDarkList: filterValidIds(rawSettings.rotationDarkList, [...DEFAULT_SETTINGS.rotationDarkList]),
    rotationLightList: filterValidIds(rawSettings.rotationLightList, [...DEFAULT_SETTINGS.rotationLightList]),
    genTone: validGenTones.has(rawSettings.genTone) ? rawSettings.genTone : DEFAULT_SETTINGS.genTone,
    locale,
    openInNewTab: Boolean(rawSettings.openInNewTab),
    showClock: rawSettings.showClock !== false,
    showSeconds: Boolean(rawSettings.showSeconds),
    showGreeting: rawSettings.showGreeting !== false,
    showSearch: rawSettings.showSearch !== false,
    showScratchpad: rawSettings.showScratchpad !== false,
    showCalculator: rawSettings.showCalculator !== false,
    workspaceLayout: validWsLayouts.has(rawSettings.workspaceLayout)
      ? rawSettings.workspaceLayout
      : DEFAULT_SETTINGS.workspaceLayout,
    activeWorkspaceId,
    workspaceDockPosition: validDockPositions.has(rawSettings.workspaceDockPosition)
      ? rawSettings.workspaceDockPosition
      : DEFAULT_SETTINGS.workspaceDockPosition,
    controlDockPosition: validDockPositions.has(rawSettings.controlDockPosition)
      ? rawSettings.controlDockPosition
      : DEFAULT_SETTINGS.controlDockPosition,
    searchEngine: validEngines.has(rawSettings.searchEngine)
      ? rawSettings.searchEngine
      : DEFAULT_SETTINGS.searchEngine,
    customSearchUrl:
      typeof rawSettings.customSearchUrl === "string" && rawSettings.customSearchUrl.includes("{q}")
        ? rawSettings.customSearchUrl.trim()
        : DEFAULT_SETTINGS.customSearchUrl,
    iconMode,
    showIconBackdrop: rawSettings.showIconBackdrop !== false,
    recolorFavicons: Boolean(rawSettings.recolorFavicons),
    animations: rawSettings.animations !== false,
    showNebulae: rawSettings.showNebulae !== false,
    showParticles: rawSettings.showParticles !== false,
    cardTiltEnabled: rawSettings.cardTiltEnabled !== false,
    cardTiltStrength: Number.isFinite(Number(rawSettings.cardTiltStrength))
      ? Math.min(2.0, Math.max(0.1, Number(rawSettings.cardTiltStrength)))
      : DEFAULT_SETTINGS.cardTiltStrength,
    cardDensity: rawSettings.cardDensity === "compact" ? "compact" : "comfortable",
    columns: validCols.has(String(rawSettings.columns))
      ? String(rawSettings.columns)
      : DEFAULT_SETTINGS.columns,
    glassOpacity: Number.isFinite(Number(rawSettings.glassOpacity))
      ? Math.min(0.90, Math.max(0.08, Number(rawSettings.glassOpacity)))
      : DEFAULT_SETTINGS.glassOpacity,
    glassBlur: Number.isFinite(Number(rawSettings.glassBlur))
      ? Math.min(32, Math.max(0, Math.round(Number(rawSettings.glassBlur))))
      : DEFAULT_SETTINGS.glassBlur,
    gridStyle: validGridStyles.has(rawSettings.gridStyle)
      ? rawSettings.gridStyle
      : DEFAULT_SETTINGS.gridStyle,
    cursorStyle: validCursorStyles.has(rawSettings.cursorStyle)
      ? rawSettings.cursorStyle
      : DEFAULT_SETTINGS.cursorStyle,
    gridOpacity: Number.isFinite(Number(rawSettings.gridOpacity))
      ? Math.min(1.0, Math.max(0.05, Number(rawSettings.gridOpacity)))
      : DEFAULT_SETTINGS.gridOpacity,
    clickShockMode: validShockModes.has(rawSettings.clickShockMode)
      ? rawSettings.clickShockMode
      : DEFAULT_SETTINGS.clickShockMode,
    clickShockStrength: Number.isFinite(Number(rawSettings.clickShockStrength))
      ? Math.min(2.0, Math.max(0.1, Number(rawSettings.clickShockStrength)))
      : DEFAULT_SETTINGS.clickShockStrength,
    typeShockMode: validShockModes.has(rawSettings.typeShockMode)
      ? rawSettings.typeShockMode
      : DEFAULT_SETTINGS.typeShockMode,
    typeShockStrength: Number.isFinite(Number(rawSettings.typeShockStrength))
      ? Math.min(2.0, Math.max(0.1, Number(rawSettings.typeShockStrength)))
      : DEFAULT_SETTINGS.typeShockStrength,
    bgImageSource: validBgSources.has(rawSettings.bgImageSource)
      ? rawSettings.bgImageSource
      : DEFAULT_SETTINGS.bgImageSource,
    bgMediaType: rawSettings.bgMediaType === "video" ? "video" : "image",
    bgImageUrl:
      typeof rawSettings.bgImageUrl === "string"
        ? (normalizeUrl(rawSettings.bgImageUrl) || "").slice(0, 500)
        : "",
    bgImageOpacity: Number.isFinite(Number(rawSettings.bgImageOpacity))
      ? Math.min(1.0, Math.max(0.08, Number(rawSettings.bgImageOpacity)))
      : DEFAULT_SETTINGS.bgImageOpacity,
    bgImageDim: Number.isFinite(Number(rawSettings.bgImageDim))
      ? Math.min(0.88, Math.max(0.0, Number(rawSettings.bgImageDim)))
      : DEFAULT_SETTINGS.bgImageDim,
    bgImageBlur: Number.isFinite(Number(rawSettings.bgImageBlur))
      ? Math.min(24, Math.max(0, Math.round(Number(rawSettings.bgImageBlur))))
      : DEFAULT_SETTINGS.bgImageBlur,
    bgImageFit: rawSettings.bgImageFit === "contain" ? "contain" : "cover",
    bootOptWallpaperPoster: rawSettings.bootOptWallpaperPoster !== false,
    bootOptDeferCanvas: Boolean(rawSettings.bootOptDeferCanvas),
    bootOptLazyPanes: rawSettings.bootOptLazyPanes !== false,
    bootOptLowDpr: Boolean(rawSettings.bootOptLowDpr),
    workspaceTitle: String(rawSettings.workspaceTitle || DEFAULT_SETTINGS.workspaceTitle).slice(0, 48)
  };

  return {
    schemaVersion: 2,
    meta: {
      name: String(raw.meta?.name || "OrbTab"),
      description: String(raw.meta?.description || "OrbTab configuration")
    },
    settings,
    customThemes,
    workspaces
  };
}

export function getBundledDefaultConfig() {
  return validateAndNormalizeConfig(cloneConfig(BUNDLED_DEFAULT_CONFIG));
}

export async function loadConfig() {
  try {
    const stored = await storageGet(STORAGE_KEY);
    if (stored) {
      return validateAndNormalizeConfig(stored);
    }
    const legacy = await storageGet("aethertab_config_v1");
    if (legacy) {
      const migrated = validateAndNormalizeConfig(legacy);
      await storageSet(STORAGE_KEY, migrated);
      return migrated;
    }
  } catch {
    // Fallback cleanly
  }
  const defaults = getBundledDefaultConfig();
  await storageSet(STORAGE_KEY, defaults);
  return defaults;
}

export async function saveConfig(config) {
  const normalized = validateAndNormalizeConfig(config);
  try {
    const raw = globalThis.localStorage?.getItem("orbtab_boot_cache_v1");
    if (raw) {
      const cache = JSON.parse(raw);
      const s = normalized.settings;
      cache.locale = s.locale;
      cache.animations = s.animations !== false;
      cache.showNebulae = s.showNebulae !== false;
      cache.bootOptWallpaperPoster = Boolean(s.bootOptWallpaperPoster);
      cache.themeMode = s.themeMode;
      cache.bgSource = s.bgImageSource || "none";
      cache.bgUrl = s.bgImageSource === "url" ? (s.bgImageUrl || "") : "";
      cache.vars = cache.vars || {};
      if (s.bgImageSource && s.bgImageSource !== "none") {
        const blurPx = s.bgImageBlur ?? 0;
        cache.vars["--bg-image-opacity"] = String(s.bgImageOpacity ?? 0.78);
        cache.vars["--bg-image-dim"] = String(s.bgImageDim ?? 0.36);
        cache.vars["--bg-image-blur"] = `${blurPx}px`;
        cache.vars["--bg-image-scale"] = blurPx > 0 ? (1 + blurPx * 0.003).toFixed(3) : "1";
        cache.vars["--bg-image-fit"] = s.bgImageFit === "contain" ? "contain" : "cover";
      } else {
        delete cache.vars["--bg-image-opacity"];
        delete cache.vars["--bg-image-dim"];
        delete cache.vars["--bg-image-blur"];
        delete cache.vars["--bg-image-scale"];
        delete cache.vars["--bg-image-fit"];
      }
      globalThis.localStorage?.setItem("orbtab_boot_cache_v1", JSON.stringify(cache));
    }
  } catch {
    // Ignore cache sync errors
  }
  await storageSet(STORAGE_KEY, normalized);
  return normalized;
}

export async function resetConfigToDefault() {
  const defaults = getBundledDefaultConfig();
  await storageSet(STORAGE_KEY, defaults);
  return defaults;
}

export function exportConfigAsJson(config) {
  const payload = validateAndNormalizeConfig(config);
  payload.meta = {
    ...payload.meta,
    exportedAt: new Date().toISOString()
  };
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "orbtab-config.json";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
