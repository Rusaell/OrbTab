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

import { applyThemeToDocument, getActiveWorkspace, getWorkspaceCoords } from "./config.js";
import { evaluateMathExpression } from "./calculator.js";
import { createGroupIcon, createLinkIconElement, createUiIcon, svgEl } from "./icons.js";
import { getT } from "./i18n.js";

function clearAndAppend(parent, child) {
  parent.replaceChildren(child);
}

export function renderClockAndGreeting(settings, particleClock) {
  const clockBlock = document.getElementById("clock-block");
  const greetingEl = document.getElementById("greeting-text");
  const dateEl = document.getElementById("date-text");
  const t = getT(settings.locale);

  clockBlock.classList.toggle("hidden", !settings.showClock);

  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  const timeStr = settings.showSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;

  particleClock?.update(timeStr, {
    showClock: settings.showClock,
    showSeconds: settings.showSeconds,
    animations: settings.animations
  });

  if (!settings.showClock) return;

  const hour = now.getHours();
  let greetKey = "evening";
  if (hour < 6) greetKey = "night";
  else if (hour < 12) greetKey = "morning";
  else if (hour < 18) greetKey = "day";

  greetingEl.textContent = settings.showGreeting ? t.greetings[greetKey] : settings.workspaceTitle;

  const formattedDate = new Intl.DateTimeFormat(t.dateLocale, {
    weekday: "long",
    day: "numeric",
    month: "long"
  }).format(now);
  dateEl.textContent = formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);
}

export function updateHudTopOffset(settings) {
  const hasBottomDock =
    (settings.workspaceDockPosition || "bottom") === "bottom" ||
    (settings.controlDockPosition || "bottom") === "bottom";
  document.documentElement.style.setProperty(
    "--hud-bottom-offset",
    hasBottomDock ? "52px" : "22px"
  );

  const heroHeader = document.getElementById("hero-header");
  if (!heroHeader) return;
  const hasTopDock =
    settings.workspaceDockPosition === "top" || settings.controlDockPosition === "top";
  if (!settings.showClock && !settings.showSearch) {
    document.documentElement.style.setProperty("--hud-top-offset", hasTopDock ? "48px" : "28px");
    return;
  }
  const h = heroHeader.offsetHeight;
  document.documentElement.style.setProperty(
    "--hud-top-offset",
    `${Math.max(hasTopDock ? 104 : 90, h + 14)}px`
  );
}

export function renderWallpaper(settings, localWallpaperUrl = "") {
  const wrap = document.getElementById("bg-wallpaper");
  const poster = document.getElementById("bg-wallpaper-poster");
  const img = document.getElementById("bg-wallpaper-img");
  const video = document.getElementById("bg-wallpaper-video");
  const dim = document.getElementById("bg-wallpaper-dim");
  if (!wrap || !img || !video || !dim) return;

  const usePoster = Boolean(settings.bootOptWallpaperPoster);
  const isLocalPending = settings.bgImageSource === "local" && !localWallpaperUrl;
  let src = "";
  let isVideo = false;
  if (settings.bgImageSource === "local" && localWallpaperUrl) {
    src = localWallpaperUrl;
    isVideo = settings.bgMediaType === "video";
  } else if (settings.bgImageSource === "url" && settings.bgImageUrl) {
    src = settings.bgImageUrl;
    isVideo = false;
  }

  const active = Boolean(src) || isLocalPending;
  const root = document.documentElement;
  const rootStyle = root.style;

  if (!active) {
    root.classList.remove("has-boot-wallpaper");
    rootStyle.removeProperty("--bg-boot-poster");
    wrap.classList.add("hidden");
    dim.classList.add("hidden");
    img.classList.add("hidden");
    img.classList.remove("is-decoded");
    video.classList.add("hidden");
    video.classList.remove("is-decoded");
    if (img.getAttribute("src")) img.removeAttribute("src");
    if (video.getAttribute("src")) {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
    return;
  }

  const blurPx = settings.bgImageBlur ?? 0;
  const scale = blurPx > 0 ? (1 + blurPx * 0.003).toFixed(3) : "1";
  rootStyle.setProperty("--bg-image-opacity", String(settings.bgImageOpacity ?? 0.78));
  rootStyle.setProperty("--bg-image-dim", String(settings.bgImageDim ?? 0.36));
  rootStyle.setProperty("--bg-image-blur", `${blurPx}px`);
  rootStyle.setProperty("--bg-image-scale", scale);
  rootStyle.setProperty("--bg-image-fit", settings.bgImageFit === "contain" ? "contain" : "cover");

  wrap.classList.remove("hidden");
  dim.classList.remove("hidden");

  if (!usePoster) {
    root.classList.remove("has-boot-wallpaper");
    rootStyle.removeProperty("--bg-boot-poster");
  }

  if (isLocalPending) {
    return;
  }

  if (usePoster && settings.bgImageSource === "url" && poster && !rootStyle.getPropertyValue("--bg-boot-poster")) {
    rootStyle.setProperty("--bg-boot-poster", `url("${src}")`);
  }

  root.classList.remove("has-boot-wallpaper");

  if (isVideo) {
    img.classList.add("hidden");
    img.classList.remove("is-decoded");
    if (img.getAttribute("src")) img.removeAttribute("src");

    video.classList.remove("hidden");
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;

    if (!video.dataset.boundErr) {
      video.dataset.boundErr = "1";
      video.addEventListener("error", () => {
        video.classList.remove("is-decoded");
        wrap.classList.add("hidden");
        dim.classList.add("hidden");
      });
    }

    video.onloadeddata = () => video.classList.add("is-decoded");
    if (video.getAttribute("src") !== src) {
      video.classList.remove("is-decoded");
      video.src = src;
    } else if (video.readyState >= 2) {
      video.classList.add("is-decoded");
    }
    if (!document.hidden && video.paused) {
      video.play().catch(() => {});
    }
  } else {
    video.classList.add("hidden");
    video.classList.remove("is-decoded");
    if (video.getAttribute("src")) {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }

    img.classList.remove("hidden");
    if (!img.dataset.boundErr) {
      img.dataset.boundErr = "1";
      img.addEventListener("error", () => {
        img.classList.remove("is-decoded");
        wrap.classList.add("hidden");
        dim.classList.add("hidden");
      });
    }

    const revealImg = () => img.classList.add("is-decoded");
    if (img.getAttribute("src") !== src) {
      img.classList.remove("is-decoded");
      img.src = src;
      if (img.complete && img.naturalWidth > 0) {
        revealImg();
      } else {
        img.decode().then(revealImg).catch(() => {
          img.onload = revealImg;
        });
      }
    } else if (img.complete && img.naturalWidth > 0) {
      revealImg();
    }
  }
}

export function renderStaticChromes(state) {
  const { config, editMode, systemIsDark, runtimeThemeOverride, localWallpaperUrl } = state;
  const settings = config.settings;
  const t = getT(settings.locale);

  const wsDockPos = settings.workspaceDockPosition || "bottom";
  const ctrlDockPos = settings.controlDockPosition || "bottom";

  document.title = t.pageTitle;
  document.documentElement.lang = settings.locale;
  document.documentElement.dataset.wsDock = wsDockPos;
  document.documentElement.dataset.ctrlDock = ctrlDockPos;
  document.documentElement.dataset.iconBg = settings.showIconBackdrop === false ? "none" : "box";
  const wsDockEl = document.getElementById("workspace-dock");
  if (wsDockEl) wsDockEl.dataset.edge = wsDockPos;
  const ctrlDockEl = document.getElementById("control-dock");
  if (ctrlDockEl) ctrlDockEl.dataset.edge = ctrlDockPos;

  document.documentElement.classList.toggle("no-nebulae", settings.showNebulae === false);
  applyThemeToDocument(config, systemIsDark, runtimeThemeOverride || null);
  renderWallpaper(settings, localWallpaperUrl || "");
  document.body.classList.toggle("is-editing", editMode);

  const heroHeader = document.getElementById("hero-header");
  const heroBrand = heroHeader?.querySelector(".hero-brand");
  heroBrand?.classList.toggle("hidden", !settings.showClock);
  heroHeader?.classList.toggle("hidden", !settings.showClock && !settings.showSearch);
  heroHeader?.classList.toggle("is-search-only", !settings.showClock && settings.showSearch);

  const searchWrapper = document.getElementById("omni-wrapper");
  const searchInput = document.getElementById("omni-input");
  searchWrapper.classList.toggle("hidden", !settings.showSearch);
  searchInput.placeholder = t.searchPlaceholder;

  const searchIcon = document.getElementById("omni-search-icon");
  if (!searchIcon.firstChild) {
    clearAndAppend(searchIcon, createUiIcon("search", 18));
  }

  const clearBtn = document.getElementById("omni-clear-btn");
  if (!clearBtn.firstChild) {
    clearAndAppend(clearBtn, createUiIcon("close", 14));
  }
  clearBtn.title = t.clear;

  const modalCloseBtn = document.getElementById("modal-close-btn");
  if (!modalCloseBtn.firstChild) {
    clearAndAppend(modalCloseBtn, createUiIcon("close", 17));
  }
  modalCloseBtn.setAttribute("aria-label", t.close);

  clearAndAppend(document.getElementById("icon-dock-appearance"), createUiIcon("sliders", 15));
  clearAndAppend(document.getElementById("icon-dock-export"), createUiIcon("download", 15));
  clearAndAppend(document.getElementById("icon-dock-import"), createUiIcon("upload", 15));
  clearAndAppend(document.getElementById("icon-dock-json"), createUiIcon("code", 15));

  const fabBtn = document.getElementById("fab-settings");
  const fabIcon = document.getElementById("fab-settings-icon");
  fabBtn.setAttribute("aria-expanded", String(editMode));
  clearAndAppend(fabIcon, createUiIcon(editMode ? "check" : "settings", 21));

  document.getElementById("dock-toolbar").setAttribute("aria-hidden", String(!editMode));

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (key && typeof t[key] === "string") {
      el.textContent = t[key];
    }
  });

  document.getElementById("drop-config-text").textContent = t.dropConfigText;
  updateHudTopOffset(settings);
  requestAnimationFrame(() => updateHudTopOffset(settings));
}

export function findLinkMatches(config, rawQuery, limit = 6) {
  const q = String(rawQuery || "").trim().toLowerCase();
  if (!q) return [];

  const activeWsId = getActiveWorkspace(config)?.id;
  const scored = [];

  for (const ws of config.workspaces || []) {
    const isCurrent = ws.id === activeWsId;
    for (const group of ws.groups || []) {
      const gTitle = group.title.toLowerCase();
      for (const link of group.links) {
        const lTitle = link.title.toLowerCase();
        const lSub = (link.subtitle || "").toLowerCase();
        const lUrl = link.url.toLowerCase();

        let score = 0;
        if (lTitle.startsWith(q)) score = 100;
        else if (lTitle.includes(q)) score = 75;
        else if (lSub.includes(q)) score = 50;
        else if (lUrl.includes(q)) score = 35;
        else if (gTitle.includes(q)) score = 20;

        if (score > 0) {
          scored.push({
            score: score + (isCurrent ? 12 : 0),
            workspace: ws,
            isCurrentWs: isCurrent,
            group,
            link
          });
        }
      }
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

let suggestionsClearTimer = null;

export function renderSearchSuggestions(matches, selectedIndex, settings) {
  const box = document.getElementById("omni-suggestions");
  if (!box) return;

  if (!matches || matches.length === 0) {
    box.classList.remove("is-open");
    box.setAttribute("aria-hidden", "true");
    clearTimeout(suggestionsClearTimer);
    suggestionsClearTimer = setTimeout(() => {
      if (!box.classList.contains("is-open")) {
        box.replaceChildren();
      }
    }, 250);
    return;
  }

  clearTimeout(suggestionsClearTimer);
  const frag = document.createDocumentFragment();

  matches.forEach((item, idx) => {
    const { workspace, isCurrentWs, group, link } = item;
    const row = document.createElement("a");
    row.className = `suggestion-item${idx === selectedIndex ? " is-selected" : ""}`;
    row.href = link.url;
    row.setAttribute("role", "option");
    row.setAttribute("aria-selected", String(idx === selectedIndex));
    if (settings.openInNewTab) {
      row.target = "_blank";
      row.rel = "noopener noreferrer";
    }

    const icon = createLinkIconElement(link, settings.iconMode, {
      groupAccent: group.accent,
      recolorFavicons: settings.recolorFavicons,
      showBackdrop: settings.showIconBackdrop !== false
    });

    const meta = document.createElement("div");
    meta.className = "suggestion-meta";

    const title = document.createElement("span");
    title.className = "suggestion-title";
    title.textContent = link.title;

    const sub = document.createElement("span");
    sub.className = "suggestion-sub";
    let host = "";
    try {
      host = new URL(link.url).hostname.replace(/^www\./, "");
    } catch {
      host = link.url;
    }
    sub.textContent = link.subtitle ? `${link.subtitle} · ${host}` : host;
    meta.append(title, sub);

    const pill = document.createElement("span");
    pill.className = "suggestion-group-pill";
    pill.textContent = isCurrentWs ? group.title : `${workspace.name} · ${group.title}`;

    const hint = document.createElement("span");
    hint.className = "suggestion-enter-hint";
    hint.textContent = "Enter ↵";

    row.append(icon, meta, pill, hint);
    frag.appendChild(row);
  });

  box.replaceChildren(frag);
  box.setAttribute("aria-hidden", "false");
  requestAnimationFrame(() => {
    box.classList.add("is-open");
  });
}

export function updateWorkspaceDockActive(config) {
  const dock = document.getElementById("workspace-dock");
  if (!dock) return;
  const edge = config.settings.workspaceDockPosition || "bottom";
  dock.dataset.edge = edge;
  const isVert = edge === "left" || edge === "right";
  const activeId = getActiveWorkspace(config)?.id;
  const track = dock.querySelector(".ws-items-track");
  if (!track) return;

  const items = Array.from(track.querySelectorAll(".ws-item"));
  const gap = 5;
  const indicator = track.querySelector(".ws-strip-indicator");

  if (isVert) {
    let runningTop = 0;
    let targetTop = 0;
    let targetHeight = 54;

    items.forEach((btn) => {
      const isAct = btn.dataset.wsId === activeId;
      btn.classList.toggle("is-active", isAct);
      const h = isAct ? Number(btn.dataset.activeW || 74) : 32;
      btn.style.width = "";
      btn.style.height = `${h}px`;
      if (isAct) {
        targetTop = runningTop;
        targetHeight = h;
      }
      runningTop += h + gap;
    });

    if (indicator) {
      indicator.style.width = "";
      indicator.style.height = `${targetHeight}px`;
      indicator.style.transform = `translateY(${targetTop}px)`;
    }
    return;
  }

  let runningLeft = 0;
  let targetLeft = 0;
  let targetWidth = 54;

  items.forEach((btn) => {
    const isAct = btn.dataset.wsId === activeId;
    btn.classList.toggle("is-active", isAct);
    const w = isAct ? Number(btn.dataset.activeW || 74) : 32;
    btn.style.height = "";
    btn.style.width = `${w}px`;
    if (isAct) {
      targetLeft = runningLeft;
      targetWidth = w;
    }
    runningLeft += w + gap;
  });

  if (indicator) {
    indicator.style.height = "";
    indicator.style.width = `${targetWidth}px`;
    indicator.style.transform = `translateX(${targetLeft}px)`;
  }
}

export function renderWorkspaceDock(config, handlers) {
  const dock = document.getElementById("workspace-dock");
  if (!dock) return;
  const edge = config.settings.workspaceDockPosition || "bottom";
  dock.dataset.edge = edge;

  // Measure exact rendered pixel span for each profile name once (horizontal width == vertical height)
  const probe = document.createElement("span");
  probe.className = "ws-measure-probe";
  document.body.appendChild(probe);

  const track = document.createElement("div");
  track.className = "ws-items-track";

  const indicator = document.createElement("div");
  indicator.className = "ws-strip-indicator";
  indicator.setAttribute("aria-hidden", "true");
  track.appendChild(indicator);

  config.workspaces.forEach((ws, idx) => {
    probe.textContent = ws.name;
    const measured = Math.ceil(probe.getBoundingClientRect().width);
    const activeW = Math.max(48, Math.min(170, measured + 16));

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ws-item ws-pill";
    btn.dataset.wsId = ws.id;
    btn.dataset.activeW = String(activeW);

    const mask = document.createElement("span");
    mask.className = "ws-mask";

    const label = document.createElement("span");
    label.className = "ws-label";

    const num = document.createElement("span");
    num.className = "ws-item-num";
    num.textContent = String(idx + 1);

    const name = document.createElement("span");
    name.className = "ws-item-name";
    name.textContent = ws.name;

    label.append(num, name);
    mask.appendChild(label);

    const bar = document.createElement("span");
    bar.className = "ws-bar";
    bar.setAttribute("aria-hidden", "true");

    btn.append(mask, bar);
    btn.addEventListener("click", (e) => {
      if (e.detail > 0) {
        btn.blur();
      }
      handlers.onSelectWorkspace(ws.id);
    });
    track.appendChild(btn);
  });

  probe.remove();

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "ws-add-btn";
  addBtn.appendChild(createUiIcon("plus", 15));
  addBtn.addEventListener("click", (e) => {
    if (e.detail > 0) addBtn.blur();
    handlers.onAddWorkspace();
  });

  dock.replaceChildren(track, addBtn);
  updateWorkspaceDockActive(config);
}

const scrollSyncMap = new WeakMap();
const viewportLastWidthMap = new WeakMap();
let cardsResizeObserver = null;
let lastKnownSettings = null;

function syncSingleCardsScroll(shell, rebuildTicks = false) {
  const viewport = shell.querySelector(".cards-scroll-viewport");
  const rail = shell.querySelector(".cards-scroll-rail");
  const track = shell.querySelector(".cards-scroll-track");
  const ticks = shell.querySelector(".cards-scroll-ticks");
  const thumb = shell.querySelector(".cards-scroll-thumb");
  const stage = shell.querySelector(".groups-stage");
  if (!viewport || !rail || !track || !ticks || !thumb || !stage) return;

  const viewH = viewport.clientHeight;
  const totalH = viewport.scrollHeight;
  const maxScroll = Math.max(0, totalH - viewH);
  const isScrollable = maxScroll > 6;

  shell.classList.toggle("is-scrollable", isScrollable);
  if (!isScrollable) {
    if (rebuildTicks) ticks.replaceChildren();
    return;
  }

  const trackH = track.clientHeight;
  if (trackH <= 0) return;

  const thumbH = Math.max(28, Math.min(trackH, Math.round(trackH * (viewH / totalH))));
  const maxThumbTop = Math.max(0, trackH - thumbH);
  const progress = maxScroll > 0 ? Math.max(0, Math.min(1, viewport.scrollTop / maxScroll)) : 0;
  const thumbTop = maxThumbTop * progress;

  thumb.style.height = `${thumbH}px`;
  thumb.style.transform = `translateY(${thumbTop.toFixed(1)}px)`;

  rail.classList.toggle("is-at-top", viewport.scrollTop <= 2);
  rail.classList.toggle("is-at-bottom", viewport.scrollTop >= maxScroll - 2);

  if (rebuildTicks) {
    const stageTop = stage.getBoundingClientRect().top;
    const cards = stage.querySelectorAll(".group-card");
    const rowOffsets = [];
    for (const c of cards) {
      const top = c.getBoundingClientRect().top - stageTop;
      if (!rowOffsets.some((t) => Math.abs(t - top) < 24)) {
        rowOffsets.push(top);
      }
    }
    const frag = document.createDocumentFragment();
    if (rowOffsets.length > 1 && totalH > 0) {
      for (const top of rowOffsets) {
        const pct = Math.max(4, Math.min(96, (top / totalH) * 100));
        const dot = document.createElement("span");
        dot.className = "cards-scroll-tick";
        dot.style.top = `${pct.toFixed(1)}%`;
        frag.appendChild(dot);
      }
    }
    ticks.replaceChildren(frag);
  }
}

export function syncAllCardsScrollRails() {
  document.querySelectorAll(".cards-scroll-shell").forEach((shell) => {
    syncSingleCardsScroll(shell, true);
  });
}

function bindCardsScrollInteraction(shell, viewport, rail, track, thumb, stage) {
  let scrollRaf = false;
  let scrollPulseTimer = null;

  const scheduleSync = () => {
    rail.classList.add("is-scrolling");
    clearTimeout(scrollPulseTimer);
    scrollPulseTimer = setTimeout(() => rail.classList.remove("is-scrolling"), 220);

    if (scrollRaf) return;
    scrollRaf = true;
    requestAnimationFrame(() => {
      scrollRaf = false;
      syncSingleCardsScroll(shell, false);
    });
  };

  viewport.addEventListener("scroll", scheduleSync, { passive: true });

  let dragState = null;
  thumb.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const viewH = viewport.clientHeight;
    const totalH = viewport.scrollHeight;
    const maxScroll = Math.max(0, totalH - viewH);
    const trackH = track.clientHeight;
    const thumbH = thumb.offsetHeight || 28;
    const maxThumbTop = Math.max(1, trackH - thumbH);

    dragState = {
      startY: e.clientY,
      startScrollTop: viewport.scrollTop,
      scale: maxScroll / maxThumbTop
    };
    rail.classList.add("is-dragging");
    thumb.setPointerCapture(e.pointerId);
  });

  thumb.addEventListener("pointermove", (e) => {
    if (!dragState) return;
    const dy = e.clientY - dragState.startY;
    viewport.scrollTop = dragState.startScrollTop + dy * dragState.scale;
  });

  const endDrag = () => {
    if (!dragState) return;
    dragState = null;
    rail.classList.remove("is-dragging");
  };
  thumb.addEventListener("pointerup", endDrag);
  thumb.addEventListener("pointercancel", endDrag);

  track.addEventListener("pointerdown", (e) => {
    if (e.target === thumb) return;
    const rect = track.getBoundingClientRect();
    const thumbH = thumb.offsetHeight || 28;
    const maxThumbTop = Math.max(1, rect.height - thumbH);
    const clickPos = Math.max(0, Math.min(maxThumbTop, e.clientY - rect.top - thumbH * 0.5));
    const maxScroll = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    viewport.scrollTo({
      top: (clickPos / maxThumbTop) * maxScroll,
      behavior: "smooth"
    });
  });

  if (cardsResizeObserver) {
    scrollSyncMap.set(viewport, shell);
    cardsResizeObserver.observe(viewport);
  }
}

const GRID_GAP = 14;

function computeStageMetrics(stageWidth, settings) {
  const density = settings.cardDensity || "comfortable";
  const rowHalfUnit = density === "compact" ? 72 : 84;
  const colsSetting = String(settings.columns || "auto");

  let maxCols;
  let unitMinW;
  if (colsSetting === "auto") {
    maxCols = 4;
    unitMinW = density === "compact" ? 245 : 295;
  } else {
    maxCols = Math.max(1, Math.min(12, Number(colsSetting) || 4));
    unitMinW = density === "compact" ? 235 : 265;
  }

  const safeW = Math.max(260, stageWidth);
  const availCols = Math.max(1, Math.min(maxCols, Math.floor((safeW + GRID_GAP) / (unitMinW + GRID_GAP))));
  const fullColW = (safeW - Math.max(0, availCols - 1) * GRID_GAP) / availCols;
  const halfColW = Math.max(48, (fullColW - GRID_GAP) / 2);

  return {
    availCols,
    subCols: availCols * 2,
    rowHalfUnit,
    fullColW,
    halfColW,
    fullRowH: rowHalfUnit * 2 + GRID_GAP
  };
}

function getShellMaxWidth(settings) {
  const colsSetting = String(settings.columns || "auto");
  if (colsSetting === "auto") return 1460;
  const maxCols = Math.max(1, Math.min(12, Number(colsSetting) || 4));
  if (maxCols <= 4) return 1460;
  return Math.max(1460, maxCols * 335);
}

function applyCardGridLayout(card, spanCols, spanRows, availCols) {
  const isCalc = card.classList.contains("calculator-card");
  const rawCols = Number(spanCols) || 1;
  const wantCols = isCalc ? Math.max(1, Math.round(rawCols)) : rawCols;
  const wantRows = Number(spanRows) || 1;
  const effCols = wantCols < 1 ? 0.5 : Math.min(wantCols, availCols);
  const effRows = wantRows < 1 ? 0.5 : wantRows;

  const subCols = Math.max(1, Math.round(effCols * 2));
  const subRows = Math.max(1, Math.round(effRows * 2));

  card.style.gridColumn = `span ${subCols}`;
  card.style.gridRow = `span ${subRows}`;
  card.dataset.wantCols = String(wantCols);
  card.dataset.wantRows = String(wantRows);
  card.dataset.effCols = String(effCols);
  card.dataset.effRows = String(effRows);

  const isMiniCol = effCols < 1;
  const isMiniRow = effRows < 1;
  const isMini = isMiniCol || isMiniRow;

  card.classList.toggle("is-mini-card", isMini);
  card.classList.toggle("is-mini-col", isMiniCol);
  card.classList.toggle("is-mini-row", isMiniRow);
  card.classList.toggle("is-tall-card", effRows > 1);
  card.classList.toggle("is-wide-card", effCols >= 2);

  const linksWrap = card.querySelector(".group-links");
  if (linksWrap) {
    const linkCols = isMini ? 1 : Math.max(1, Math.floor(effCols));
    linksWrap.style.setProperty("--link-cols", String(linkCols));
  }
}

function simulateDensePlacement(items, subCols) {
  const occ = [];
  const ensureRow = (r) => {
    while (occ.length <= r) occ.push(new Uint8Array(subCols));
  };
  const fitsAt = (r, c, sc, sr) => {
    if (c + sc > subCols) return false;
    for (let dr = 0; dr < sr; dr += 1) {
      ensureRow(r + dr);
      for (let dc = 0; dc < sc; dc += 1) {
        if (occ[r + dr][c + dc]) return false;
      }
    }
    return true;
  };
  const occupy = (r, c, sc, sr) => {
    for (let dr = 0; dr < sr; dr += 1) {
      ensureRow(r + dr);
      for (let dc = 0; dc < sc; dc += 1) {
        occ[r + dr][c + dc] = 1;
      }
    }
  };

  const placements = [];
  for (const item of items) {
    const sc = Math.min(subCols, Math.max(1, item.sc));
    const sr = Math.max(1, item.sr);
    let pr = 0;
    let pc = 0;
    let found = false;
    for (let r = 0; !found; r += 1) {
      for (let c = 0; c <= subCols - sc; c += 1) {
        if (fitsAt(r, c, sc, sr)) {
          occupy(r, c, sc, sr);
          pr = r;
          pc = c;
          found = true;
          break;
        }
      }
    }
    placements.push({ item, r: pr, c: pc, sc, sr });
  }
  return { placements, totalSubRows: Math.max(1, occ.length) };
}

function computeAndApplyStageRows(stage, subCols, rowHalfUnit) {
  const isEditing = document.body.classList.contains("is-editing");
  const gridItems = Array.from(stage.children).filter(
    (el) => el.classList.contains("group-card") || (isEditing && el.classList.contains("add-group-card"))
  );

  if (gridItems.length === 0) {
    stage.style.gridTemplateRows = "";
    stage._subRowH = [rowHalfUnit, rowHalfUnit];
    stage.dataset.rowsDirty = "0";
    return;
  }

  stage.classList.add("is-measuring-grid");
  stage.style.gridTemplateRows = "";

  const itemsSpec = gridItems.map((el) => {
    const isAdd = el.classList.contains("add-group-card");
    return {
      el,
      sc: isAdd ? 2 : Math.max(1, Math.round((Number(el.dataset.effCols || 1)) * 2)),
      sr: isAdd ? 2 : Math.max(1, Math.round((Number(el.dataset.effRows || 1)) * 2)),
      natH: el.offsetHeight
    };
  });

  stage.classList.remove("is-measuring-grid");

  const { placements, totalSubRows } = simulateDensePlacement(itemsSpec, subCols);
  const subRowH = new Array(totalSubRows).fill(rowHalfUnit);

  for (const p of placements) {
    p.item.el.dataset.subRowStart = String(p.r);
    p.item.el.dataset.subColStart = String(p.c);
    if (p.sr === 1) {
      subRowH[p.r] = Math.max(subRowH[p.r], p.item.natH);
    }
  }

  for (let r = 0; r + 1 < subRowH.length; r += 2) {
    const pairMax = Math.max(subRowH[r], subRowH[r + 1]);
    subRowH[r] = pairMax;
    subRowH[r + 1] = pairMax;
  }

  const multi = placements.filter((p) => p.sr >= 2).sort((a, b) => a.sr - b.sr);
  for (const p of multi) {
    let curH = (p.sr - 1) * GRID_GAP;
    for (let dr = 0; dr < p.sr; dr += 1) {
      curH += subRowH[p.r + dr];
    }
    if (p.item.natH > curH) {
      const addEach = (p.item.natH - curH) / p.sr;
      for (let dr = 0; dr < p.sr; dr += 1) {
        subRowH[p.r + dr] += addEach;
      }
    }
  }

  for (let r = 0; r + 1 < subRowH.length; r += 2) {
    const pairMax = Math.max(subRowH[r], subRowH[r + 1]);
    subRowH[r] = pairMax;
    subRowH[r + 1] = pairMax;
  }

  const rounded = subRowH.map((h) => Math.ceil(h));
  stage.style.gridTemplateRows = rounded.map((h) => `${h}px`).join(" ");
  stage._subRowH = rounded;
  stage.dataset.rowsDirty = "0";

  // Enable tall-half extras (history tape & bases) on H=0.5 calculator when half-row >= 145px
  const calcHalf = stage.querySelector(".calculator-card.is-mini-row");
  if (calcHalf) {
    const rIdx = Number(calcHalf.dataset.subRowStart || 0);
    const halfH = rounded[rIdx] || rowHalfUnit;
    calcHalf.classList.toggle("is-tall-half", halfH >= 145);
  }
}

export function syncPaneLayout(pane, settings) {
  if (!pane) return;
  const stage = pane.querySelector(".groups-stage");
  if (!stage) return;

  const shellMaxW = getShellMaxWidth(settings);
  document.documentElement.style.setProperty("--stage-shell-max-w", `${shellMaxW}px`);

  const vp = pane.querySelector(".cards-scroll-viewport");
  if (vp && vp.clientWidth > 0) {
    viewportLastWidthMap.set(vp, vp.clientWidth);
  }
  const measuredW = stage.clientWidth > 100
    ? stage.clientWidth
    : Math.min(shellMaxW, window.innerWidth) - 84;

  const m = computeStageMetrics(measuredW, settings);
  stage.dataset.availCols = String(m.availCols);
  stage.dataset.rowHalfUnit = String(m.rowHalfUnit);
  stage.style.setProperty("--stage-sub-cols", String(m.subCols));
  stage.style.setProperty("--row-half-unit", `${m.rowHalfUnit}px`);

  stage.querySelectorAll(".group-card").forEach((card) => {
    applyCardGridLayout(
      card,
      card.dataset.wantCols || 1,
      card.dataset.wantRows || 1,
      m.availCols
    );
  });

  computeAndApplyStageRows(stage, m.subCols, m.rowHalfUnit);
  const sh = pane.querySelector(".cards-scroll-shell");
  if (sh) syncSingleCardsScroll(sh, true);
}

export function syncAllStageLayouts(settings, opts = {}) {
  lastKnownSettings = settings;
  const activeOnly = Boolean(opts.activeOnly);
  const shellMaxW = getShellMaxWidth(settings);
  document.documentElement.style.setProperty("--stage-shell-max-w", `${shellMaxW}px`);

  document.querySelectorAll(".workspace-pane").forEach((pane) => {
    const stage = pane.querySelector(".groups-stage");
    if (!stage) return;
    if (activeOnly && !pane.classList.contains("is-active-pane")) {
      stage.dataset.rowsDirty = "1";
      return;
    }
    syncPaneLayout(pane, settings);
  });
}

export function syncAllScratchpadHeights() {
  document.querySelectorAll(".workspace-pane .groups-stage .scratchpad-card").forEach((padCard) => {
    padCard.style.height = "";
  });
}

function findMagneticSnap(rawSize, targets, prevLockedVal, enterRadius, escapeRadius) {
  if (prevLockedVal !== null) {
    const prevTarget = targets.find((x) => x.val === prevLockedVal);
    if (prevTarget && Math.abs(rawSize - prevTarget.size) <= escapeRadius) {
      return prevTarget;
    }
  }
  let best = null;
  let bestDist = Infinity;
  for (const tgt of targets) {
    const d = Math.abs(rawSize - tgt.size);
    if (d < bestDist) {
      bestDist = d;
      best = tgt;
    }
  }
  if (best && bestDist <= enterRadius) {
    return best;
  }
  return null;
}

function attachCardResizeHandles(card, opts) {
  const { wsId, groupId, cardKind, minCols = 0.5, accentColor, t, onCommit } = opts;

  const handleSpecs = [
    { cls: "is-left", dirX: -1, dirY: 0, cur: "is-resizing-ew" },
    { cls: "is-right", dirX: 1, dirY: 0, cur: "is-resizing-ew" },
    { cls: "is-top", dirX: 0, dirY: -1, cur: "is-resizing-ns" },
    { cls: "is-bottom", dirX: 0, dirY: 1, cur: "is-resizing-ns" },
    { cls: "is-tl", dirX: -1, dirY: -1, cur: "is-resizing-nwse" },
    { cls: "is-tr", dirX: 1, dirY: -1, cur: "is-resizing-nesw" },
    { cls: "is-bl", dirX: -1, dirY: 1, cur: "is-resizing-nesw" },
    { cls: "is-br", dirX: 1, dirY: 1, cur: "is-resizing-nwse" }
  ];

  const startResize = (e, spec) => {
    if (e.button !== 0 || !document.body.classList.contains("is-editing")) return;
    e.preventDefault();
    e.stopPropagation();

    const stage = card.closest(".groups-stage");
    if (!stage) return;

    const stageRect = stage.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const availCols = Number(stage.dataset.availCols || 4);
    const rowHalfH = Number(stage.dataset.rowHalfUnit || 84);
    const fullColW = (stageRect.width - Math.max(0, availCols - 1) * GRID_GAP) / availCols;
    const halfColW = Math.max(48, (fullColW - GRID_GAP) / 2);

    const origEffCols = Number(card.dataset.effCols || 1);
    const origEffRows = Number(card.dataset.effRows || 1);
    const startSubRow = Number(card.dataset.subRowStart || 0);
    const origSubSpanR = Math.max(1, Math.round(origEffRows * 2));
    const endSubRow = startSubRow + origSubSpanR - 1;
    const subRowH = Array.isArray(stage._subRowH) ? stage._subRowH : [];

    const getSubH = (idx) =>
      idx >= 0 && idx < subRowH.length ? subRowH[idx] : rowHalfH;

    const computeRealSpanH = (rVal, dirY) => {
      const steps = Math.max(1, Math.round(rVal * 2));
      let h = (steps - 1) * GRID_GAP;
      if (dirY < 0) {
        for (let k = 0; k < steps; k += 1) {
          h += getSubH(endSubRow - k);
        }
      } else {
        for (let k = 0; k < steps; k += 1) {
          h += getSubH(startSubRow + k);
        }
      }
      return h;
    };

    const xTargets = minCols < 1 ? [{ val: 0.5, size: halfColW }] : [];
    for (let c = 1; c <= availCols; c += 1) {
      xTargets.push({ val: c, size: c * fullColW + (c - 1) * GRID_GAP });
    }

    const rowHalfReal = spec.dirY < 0 ? getSubH(endSubRow) : getSubH(startSubRow);
    const row1Real = computeRealSpanH(1, spec.dirY);

    const yTargets = [];
    if (origEffRows === 1 && cardRect.height < row1Real - 24) {
      const halfShort = Math.min(rowHalfReal, Math.max(76, Math.round(cardRect.height * 0.56)));
      yTargets.push({ val: 0.5, size: halfShort });
      yTargets.push({ val: 1, size: Math.round(cardRect.height) });
    } else {
      yTargets.push({ val: 0.5, size: rowHalfReal });
      yTargets.push({ val: 1, size: row1Real });
    }
    for (let r = 2; r <= 6; r += 1) {
      yTargets.push({ val: r, size: computeRealSpanH(r, spec.dirY) });
    }

    const ENTER_R = 34;
    const ESCAPE_R = 46;
    const startX = e.clientX;
    const startY = e.clientY;
    let activeStarted = false;
    let lockedX = origEffCols;
    let lockedY = origEffRows;
    let lastSnapped = true;
    let lastCommitC = origEffCols;
    let lastCommitR = origEffRows;

    let guidesWrap = null;
    let xGuideEls = [];
    let yGuideEls = [];
    let ghost = null;
    let gridOverlay = null;
    let badge = null;

    const rebuildGhostGridLines = (colsVal, rowsVal, dispW, dispH) => {
      if (!gridOverlay) return;
      const frag = document.createDocumentFragment();
      const numCols = Math.floor(colsVal);
      for (let i = 1; i < numCols; i += 1) {
        const line = document.createElement("div");
        line.className = "resize-blueprint-vline";
        line.style.left = `${((i * (fullColW + GRID_GAP) - GRID_GAP * 0.5) / dispW) * 100}%`;
        frag.appendChild(line);
      }
      const numRows = Math.floor(rowsVal);
      if (numRows > 1 && dispH > 0) {
        let acc = 0;
        for (let r = 1; r < numRows; r += 1) {
          const idxA = spec.dirY < 0 ? endSubRow - (r * 2 - 2) : startSubRow + (r * 2 - 2);
          const idxB = spec.dirY < 0 ? endSubRow - (r * 2 - 1) : startSubRow + (r * 2 - 1);
          const stepH = getSubH(idxA) + GRID_GAP + getSubH(idxB);
          acc += stepH + GRID_GAP * 0.5;
          const pct = (acc / dispH) * 100;
          if (pct > 3 && pct < 97) {
            const line = document.createElement("div");
            line.className = "resize-blueprint-hline";
            line.style.top = `${pct}%`;
            frag.appendChild(line);
          }
          acc += GRID_GAP * 0.5;
        }
      }
      gridOverlay.replaceChildren(frag);
    };

    const initVisualOverlay = () => {
      activeStarted = true;
      document.body.classList.add("is-resizing-card", spec.cur);
      card.classList.add("is-resizing-source");

      guidesWrap = document.createElement("div");
      guidesWrap.className = "resize-snap-guides";

      if (spec.dirX !== 0) {
        xGuideEls = xTargets.map((xt) => {
          const line = document.createElement("div");
          line.className = "resize-guide-line is-vertical";
          const gx = spec.dirX < 0
            ? Math.max(stageRect.left, cardRect.right - xt.size)
            : Math.min(stageRect.right, cardRect.left + xt.size);
          line.style.left = `${gx}px`;
          line.style.top = `${Math.max(0, stageRect.top - 10)}px`;
          line.style.height = `${Math.min(window.innerHeight, stageRect.height + 20)}px`;
          line.style.setProperty("--guide-accent", accentColor);
          guidesWrap.appendChild(line);
          return { val: xt.val, el: line };
        });
      }

      if (spec.dirY !== 0) {
        yGuideEls = yTargets.map((yt) => {
          const line = document.createElement("div");
          line.className = "resize-guide-line is-horizontal";
          const gy = spec.dirY < 0 ? cardRect.bottom - yt.size : cardRect.top + yt.size;
          line.style.top = `${gy}px`;
          line.style.left = `${stageRect.left}px`;
          line.style.width = `${stageRect.width}px`;
          line.style.setProperty("--guide-accent", accentColor);
          guidesWrap.appendChild(line);
          return { val: yt.val, el: line };
        });
      }

      ghost = document.createElement("div");
      ghost.className = "resize-blueprint-ghost is-snapped";
      ghost.style.setProperty("--bp-accent", accentColor);

      gridOverlay = document.createElement("div");
      gridOverlay.className = "resize-blueprint-grid";

      badge = document.createElement("div");
      badge.className = "resize-blueprint-badge";

      ghost.append(gridOverlay, badge);
      document.body.append(guidesWrap, ghost);
    };

    let prevGridKey = "";

    const updateFrame = (clientX, clientY) => {
      const dx = clientX - startX;
      const dy = clientY - startY;
      if (!activeStarted && Math.hypot(dx, dy) < 4) return;
      if (!activeStarted) initVisualOverlay();

      const rawW = Math.max(58, cardRect.width + spec.dirX * dx);
      const rawH = Math.max(52, cardRect.height + spec.dirY * dy);

      let snapX = null;
      let snapY = null;

      if (spec.dirX === 0) {
        snapX = { val: origEffCols, size: cardRect.width };
        lockedX = origEffCols;
      } else {
        snapX = findMagneticSnap(rawW, xTargets, lockedX, ENTER_R, ESCAPE_R);
        lockedX = snapX ? snapX.val : null;
      }

      if (spec.dirY === 0) {
        snapY = { val: origEffRows, size: cardRect.height };
        lockedY = origEffRows;
      } else {
        snapY = findMagneticSnap(rawH, yTargets, lockedY, ENTER_R, ESCAPE_R);
        lockedY = snapY ? snapY.val : null;
      }

      const isSnapped = Boolean(snapX && snapY);
      lastSnapped = isSnapped;
      lastCommitC = snapX ? snapX.val : origEffCols;
      lastCommitR = snapY ? snapY.val : origEffRows;

      const dispW = Math.max(54, snapX ? snapX.size + (rawW - snapX.size) * 0.14 : rawW);
      const dispH = Math.max(48, snapY ? snapY.size + (rawH - snapY.size) * 0.14 : rawH);

      const ghostLeft = spec.dirX < 0
        ? Math.max(stageRect.left, cardRect.right - dispW)
        : Math.max(stageRect.left, Math.min(cardRect.left, stageRect.right - dispW));

      const ghostTop = spec.dirY < 0
        ? Math.max(12, cardRect.bottom - dispH)
        : cardRect.top;

      ghost.style.left = `${ghostLeft.toFixed(1)}px`;
      ghost.style.top = `${ghostTop.toFixed(1)}px`;
      ghost.style.width = `${dispW.toFixed(1)}px`;
      ghost.style.height = `${dispH.toFixed(1)}px`;
      ghost.classList.toggle("is-snapped", isSnapped);

      const gridKey = isSnapped ? `${lastCommitC}x${lastCommitR}` : "free";
      if (gridKey !== prevGridKey) {
        prevGridKey = gridKey;
        if (isSnapped) {
          rebuildGhostGridLines(lastCommitC, lastCommitR, dispW, dispH);
        } else {
          gridOverlay.replaceChildren();
        }
      }

      xGuideEls.forEach((g) => g.el.classList.toggle("is-active", Boolean(snapX && g.val === snapX.val)));
      yGuideEls.forEach((g) => g.el.classList.toggle("is-active", Boolean(snapY && g.val === snapY.val)));

      badge.textContent = isSnapped
        ? t.resizeSnapped(lastCommitC, lastCommitR)
        : `${origEffCols} × ${origEffRows}`;
    };

    const cleanup = (commit) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("blur", onCancel);
      window.removeEventListener("keydown", onKey);

      document.body.classList.remove("is-resizing-card", spec.cur);
      card.classList.remove("is-resizing-source");
      guidesWrap?.remove();
      ghost?.remove();

      if (commit && activeStarted && lastSnapped) {
        if (lastCommitC !== origEffCols || lastCommitR !== origEffRows) {
          onCommit(wsId, groupId, cardKind, lastCommitC, lastCommitR);
        }
      }
    };

    const onMove = (ev) => updateFrame(ev.clientX, ev.clientY);
    const onUp = (ev) => {
      updateFrame(ev.clientX, ev.clientY);
      cleanup(true);
    };
    const onCancel = () => cleanup(false);
    const onKey = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        cleanup(false);
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("blur", onCancel);
    window.addEventListener("keydown", onKey);
  };

  for (const spec of handleSpecs) {
    const h = document.createElement("div");
    h.className = `card-resize-handle ${spec.cls}`;
    h.addEventListener("pointerdown", (e) => startResize(e, spec));
    card.appendChild(h);
  }
}

function attachCardDragReorder(gripBtn, card, opts) {
  const { wsId, accentColor, t, onReorder } = opts;
  gripBtn.title = t.dragCardTooltip;

  gripBtn.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !document.body.classList.contains("is-editing")) return;
    e.preventDefault();
    e.stopPropagation();

    const stage = card.closest(".groups-stage");
    const viewport = stage?.closest(".cards-scroll-viewport");
    if (!stage) return;

    const cardEls = Array.from(stage.querySelectorAll(".group-card"));
    const fromIdx = cardEls.indexOf(card);
    if (fromIdx < 0 || cardEls.length < 2) return;

    const stageRect = stage.getBoundingClientRect();
    const vpRect = viewport ? viewport.getBoundingClientRect() : stageRect;
    const cardRect = card.getBoundingClientRect();
    const availCols = Number(stage.dataset.availCols || 4);
    const subCols = availCols * 2;
    const rowHalfH = Number(stage.dataset.rowHalfUnit || 84);
    const subRowH = Array.isArray(stage._subRowH) ? stage._subRowH : [];
    const subColW = (stageRect.width - Math.max(0, subCols - 1) * GRID_GAP) / subCols;
    const startScrollTop = viewport ? viewport.scrollTop : 0;

    const snapshots = cardEls.map((el, idx) => ({
      idx,
      el,
      rect: el.getBoundingClientRect(),
      sc: Math.max(1, Math.round((Number(el.dataset.effCols || 1)) * 2)),
      sr: Math.max(1, Math.round((Number(el.dataset.effRows || 1)) * 2))
    }));

    const startX = e.clientX;
    const startY = e.clientY;
    const grabOffX = startX - cardRect.left;
    const grabOffY = startY - cardRect.top;

    let activeStarted = false;
    let currentToIdx = fromIdx;
    let floatingCard = null;
    let slotGhost = null;
    let autoScrollRaf = null;
    let lastClientX = startX;
    let lastClientY = startY;

    const getSubH = (r) => (r >= 0 && r < subRowH.length ? subRowH[r] : rowHalfH);

    const findTargetIdx = (cx, cy) => {
      const scrollDelta = (viewport ? viewport.scrollTop : 0) - startScrollTop;

      for (const s of snapshots) {
        const top = s.rect.top - scrollDelta;
        const bottom = s.rect.bottom - scrollDelta;
        if (cx >= s.rect.left && cx <= s.rect.right && cy >= top && cy <= bottom) {
          return s.idx;
        }
      }

      let bestIdx = currentToIdx;
      let bestDistSq = 72 * 72;
      for (const s of snapshots) {
        const top = s.rect.top - scrollDelta;
        const bottom = s.rect.bottom - scrollDelta;
        const dx = cx < s.rect.left ? s.rect.left - cx : cx > s.rect.right ? cx - s.rect.right : 0;
        const dy = cy < top ? top - cy : cy > bottom ? cy - bottom : 0;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = s.idx;
        }
      }
      return bestIdx;
    };

    const computeSlotRect = (toIdx) => {
      const reordered = snapshots.slice();
      const [moved] = reordered.splice(fromIdx, 1);
      reordered.splice(toIdx, 0, moved);

      const { placements } = simulateDensePlacement(reordered, subCols);
      const targetP = placements.find((p) => p.item === moved);
      if (!targetP) return cardRect;

      const scrollDelta = (viewport ? viewport.scrollTop : 0) - startScrollTop;
      const left = stageRect.left + targetP.c * (subColW + GRID_GAP);
      const width = targetP.sc * subColW + (targetP.sc - 1) * GRID_GAP;

      let topOffset = 0;
      for (let r = 0; r < targetP.r; r += 1) {
        topOffset += getSubH(r) + GRID_GAP;
      }
      const top = stageRect.top - scrollDelta + topOffset;

      let gridSlotH = (targetP.sr - 1) * GRID_GAP;
      for (let dr = 0; dr < targetP.sr; dr += 1) {
        gridSlotH += getSubH(targetP.r + dr);
      }

      const isStretched =
        moved.el.classList.contains("is-tall-card") ||
        moved.el.classList.contains("is-mini-row") ||
        moved.el.classList.contains("scratchpad-card");

      const height = isStretched
        ? gridSlotH
        : Math.min(gridSlotH, Math.max(84, cardRect.height));

      return { left, top, width, height };
    };

    const initDragVisuals = () => {
      activeStarted = true;
      document.body.classList.add("is-reordering-card");
      card.classList.add("is-dragging-source");

      slotGhost = document.createElement("div");
      slotGhost.className = "reorder-blueprint-slot";
      slotGhost.style.setProperty("--bp-accent", accentColor);

      const pill = document.createElement("span");
      pill.className = "reorder-blueprint-pill";
      pill.textContent = t.reorderSlotLabel;
      slotGhost.appendChild(pill);

      floatingCard = card.cloneNode(true);
      floatingCard.classList.remove("is-dragging-source");
      floatingCard.classList.add("reorder-floating-card");
      floatingCard.querySelectorAll(".card-resize-handle").forEach((h) => h.remove());
      const srcTa = card.querySelector("textarea");
      const dstTa = floatingCard.querySelector("textarea");
      if (srcTa && dstTa) dstTa.value = srcTa.value;

      floatingCard.style.width = `${cardRect.width}px`;
      floatingCard.style.height = `${cardRect.height}px`;

      document.body.append(slotGhost, floatingCard);
    };

    const updateDragFrame = (cx, cy) => {
      lastClientX = cx;
      lastClientY = cy;
      if (!activeStarted && Math.hypot(cx - startX, cy - startY) < 5) return;
      if (!activeStarted) initDragVisuals();

      floatingCard.style.left = `${(cx - grabOffX).toFixed(1)}px`;
      floatingCard.style.top = `${(cy - grabOffY).toFixed(1)}px`;

      const nextTo = findTargetIdx(cx, cy);
      currentToIdx = nextTo;

      const sr = computeSlotRect(nextTo);
      slotGhost.style.left = `${sr.left.toFixed(1)}px`;
      slotGhost.style.top = `${sr.top.toFixed(1)}px`;
      slotGhost.style.width = `${sr.width.toFixed(1)}px`;
      slotGhost.style.height = `${sr.height.toFixed(1)}px`;

      if (viewport && !autoScrollRaf) {
        const checkAutoScroll = () => {
          if (!activeStarted) {
            autoScrollRaf = null;
            return;
          }
          let delta = 0;
          if (lastClientY < vpRect.top + 48) delta = -8;
          else if (lastClientY > vpRect.bottom - 48) delta = 8;

          if (delta !== 0) {
            const prevTop = viewport.scrollTop;
            viewport.scrollTop += delta;
            if (viewport.scrollTop !== prevTop) {
              updateDragFrame(lastClientX, lastClientY);
            }
            autoScrollRaf = requestAnimationFrame(checkAutoScroll);
          } else {
            autoScrollRaf = null;
          }
        };
        if (cy < vpRect.top + 48 || cy > vpRect.bottom - 48) {
          autoScrollRaf = requestAnimationFrame(checkAutoScroll);
        }
      }
    };

    const cleanup = (commit) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("blur", onCancel);
      window.removeEventListener("keydown", onKey);

      if (autoScrollRaf) {
        cancelAnimationFrame(autoScrollRaf);
        autoScrollRaf = null;
      }
      document.body.classList.remove("is-reordering-card");
      card.classList.remove("is-dragging-source");
      slotGhost?.remove();
      floatingCard?.remove();

      if (commit && activeStarted && currentToIdx !== fromIdx) {
        onReorder(wsId, fromIdx, currentToIdx);
      }
    };

    const onMove = (ev) => updateDragFrame(ev.clientX, ev.clientY);
    const onUp = (ev) => {
      updateDragFrame(ev.clientX, ev.clientY);
      cleanup(true);
    };
    const onCancel = () => cleanup(false);
    const onKey = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        cleanup(false);
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("blur", onCancel);
    window.addEventListener("keydown", onKey);
  });
}

function createCalcIconSvg(size = 16) {
  return svgEl(
    "svg",
    {
      viewBox: "0 0 24 24",
      width: size,
      height: size,
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.9",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true"
    },
    [
      svgEl("rect", { x: 4, y: 2, width: 16, height: 20, rx: 3 }),
      svgEl("line", { x1: 8, y1: 6, x2: 16, y2: 6 }),
      svgEl("circle", { cx: 8.5, cy: 11, r: 0.9, fill: "currentColor", stroke: "none" }),
      svgEl("circle", { cx: 12, cy: 11, r: 0.9, fill: "currentColor", stroke: "none" }),
      svgEl("circle", { cx: 15.5, cy: 11, r: 0.9, fill: "currentColor", stroke: "none" }),
      svgEl("circle", { cx: 8.5, cy: 14.5, r: 0.9, fill: "currentColor", stroke: "none" }),
      svgEl("circle", { cx: 12, cy: 14.5, r: 0.9, fill: "currentColor", stroke: "none" }),
      svgEl("circle", { cx: 15.5, cy: 14.5, r: 0.9, fill: "currentColor", stroke: "none" }),
      svgEl("circle", { cx: 8.5, cy: 18, r: 0.9, fill: "currentColor", stroke: "none" }),
      svgEl("line", { x1: 12, y1: 18, x2: 16, y2: 18 })
    ]
  );
}

function buildCalculatorCard(ws, t, handlers, cardIndex, availCols) {
  const card = document.createElement("section");
  card.className = "group-card calculator-card";
  card.style.setProperty("--group-accent", "var(--accent-primary)");
  card.style.setProperty("--stagger", String(cardIndex));
  card.style.zIndex = cardIndex % 2 === 0 ? "2" : "8";
  card.dataset.wsId = ws.id;

  applyCardGridLayout(card, ws.calcCols || 1, ws.calcRows || 1, availCols);

  let angleMode = ws.calcAngleMode === "rad" ? "rad" : "deg";
  let history = Array.isArray(ws.calcHistory) ? [...ws.calcHistory] : [];
  let historyCursor = -1;
  let lastResultStr = "";

  const header = document.createElement("div");
  header.className = "group-header";

  const titleWrap = document.createElement("div");
  titleWrap.className = "group-title-wrap";

  const badge = document.createElement("span");
  badge.className = "group-badge";
  badge.appendChild(createCalcIconSvg(16));

  const h3 = document.createElement("h3");
  h3.className = "group-title";
  h3.textContent = t.calculatorTitle;
  titleWrap.append(badge, h3);

  const actions = document.createElement("div");
  actions.className = "calc-actions";

  const btnAngle = document.createElement("button");
  btnAngle.type = "button";
  btnAngle.className = "calc-angle-btn";
  btnAngle.textContent = angleMode.toUpperCase();

  const btnDrag = document.createElement("button");
  btnDrag.type = "button";
  btnDrag.className = "icon-btn drag-handle-btn scratchpad-drag-btn";
  btnDrag.appendChild(createUiIcon("grip", 14));
  attachCardDragReorder(btnDrag, card, {
    wsId: ws.id,
    accentColor: "var(--accent-primary)",
    t,
    onReorder: handlers.onReorderCard
  });

  const btnCopy = document.createElement("button");
  btnCopy.type = "button";
  btnCopy.className = "icon-btn";
  btnCopy.title = t.copy;
  btnCopy.appendChild(createUiIcon("copy", 13));

  const btnClear = document.createElement("button");
  btnClear.type = "button";
  btnClear.className = "icon-btn";
  btnClear.title = t.clear;
  btnClear.appendChild(createUiIcon("close", 13));

  actions.append(btnDrag, btnAngle, btnCopy, btnClear);
  header.append(titleWrap, actions);

  const body = document.createElement("div");
  body.className = "calc-body";

  const display = document.createElement("div");
  display.className = "calc-display";

  const input = document.createElement("input");
  input.type = "text";
  input.className = "calc-input";
  input.spellcheck = false;
  input.autocomplete = "off";
  input.placeholder = t.calcPlaceholder;
  input.value = ws.calcExpression || "";

  const resultBtn = document.createElement("button");
  resultBtn.type = "button";
  resultBtn.className = "calc-result-btn is-empty";
  resultBtn.textContent = "= 0";

  display.append(input, resultBtn);

  const baseStrip = document.createElement("div");
  baseStrip.className = "calc-base-strip";
  const hexTag = document.createElement("span");
  hexTag.className = "calc-base-tag";
  const binTag = document.createElement("span");
  binTag.className = "calc-base-tag";
  baseStrip.append(hexTag, binTag);

  const wsGrid = document.createElement("div");
  wsGrid.className = "calc-workspace-grid";

  const keypadArea = document.createElement("div");
  keypadArea.className = "calc-keypad-area";

  const sciGrid = document.createElement("div");
  sciGrid.className = "calc-sci-grid";

  const stdGrid = document.createElement("div");
  stdGrid.className = "calc-std-grid";

  const historyPane = document.createElement("div");
  historyPane.className = "calc-history-pane";

  const renderHistory = () => {
    if (history.length === 0) {
      const emp = document.createElement("div");
      emp.className = "calc-history-empty";
      emp.textContent = t.calcEmptyHistory;
      historyPane.replaceChildren(emp);
      return;
    }
    const frag = document.createDocumentFragment();
    history.forEach((item) => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "calc-history-item";
      row.title = `${item.expr} = ${item.res}`;

      const ex = document.createElement("span");
      ex.className = "calc-history-expr";
      ex.textContent = item.expr;

      const rs = document.createElement("span");
      rs.className = "calc-history-res";
      rs.textContent = `= ${item.res}`;

      row.append(ex, rs);
      row.addEventListener("click", () => {
        input.value = item.res;
        input.focus();
        updateLiveResult(false);
        handlers.onCalcChange(ws.id, { calcExpression: input.value }, false);
      });
      frag.appendChild(row);
    });
    historyPane.replaceChildren(frag);
  };

  const updateBaseStrip = (val) => {
    if (
      typeof val === "number" &&
      Number.isInteger(val) &&
      Math.abs(val) <= 0xFFFFFFFF
    ) {
      const prefix = val < 0 ? "-" : "";
      const absInt = Math.abs(val);
      hexTag.textContent = `HEX ${prefix}0x${absInt.toString(16).toUpperCase()}`;
      binTag.textContent = `BIN ${prefix}${absInt.toString(2)}`;
      baseStrip.classList.add("is-visible");
    } else {
      baseStrip.classList.remove("is-visible");
    }
  };

  const updateLiveResult = (explicitSubmit = false) => {
    const res = evaluateMathExpression(input.value, angleMode);
    resultBtn.classList.remove("is-empty", "is-error");

    if (res.empty) {
      lastResultStr = "";
      resultBtn.classList.add("is-empty");
      resultBtn.textContent = "= 0";
      updateBaseStrip(null);
      return res;
    }

    if (res.ok) {
      lastResultStr = res.formatted;
      resultBtn.textContent = `= ${res.formatted}`;
      updateBaseStrip(res.value);
      return res;
    }

    lastResultStr = "";
    updateBaseStrip(null);
    if (explicitSubmit) {
      resultBtn.classList.add("is-error");
      resultBtn.textContent = t.calcError;
    } else {
      resultBtn.classList.add("is-empty");
      resultBtn.textContent = "= …";
    }
    return res;
  };

  const commitEval = () => {
    const raw = input.value.trim();
    if (!raw) return;
    const res = updateLiveResult(true);
    if (!res.ok) return;

    if (raw !== res.formatted) {
      if (!history[0] || history[0].expr !== raw || history[0].res !== res.formatted) {
        history.unshift({ expr: raw, res: res.formatted });
        if (history.length > 14) history.length = 14;
      }
      input.value = res.formatted;
      historyCursor = -1;
      renderHistory();
      updateLiveResult(false);
      handlers.onCalcChange(
        ws.id,
        { calcExpression: input.value, calcHistory: history },
        true
      );
    }
  };

  const insertToken = (tok) => {
    const start = Number.isInteger(input.selectionStart) ? input.selectionStart : input.value.length;
    const end = Number.isInteger(input.selectionEnd) ? input.selectionEnd : input.value.length;
    input.value = input.value.slice(0, start) + tok + input.value.slice(end);
    const caret = start + tok.length;
    input.setSelectionRange(caret, caret);
    historyCursor = -1;
    updateLiveResult(false);
    handlers.onCalcChange(ws.id, { calcExpression: input.value }, false);
  };

  const backspaceToken = () => {
    const start = Number.isInteger(input.selectionStart) ? input.selectionStart : input.value.length;
    const end = Number.isInteger(input.selectionEnd) ? input.selectionEnd : input.value.length;
    if (start !== end) {
      input.value = input.value.slice(0, start) + input.value.slice(end);
      input.setSelectionRange(start, start);
    } else if (start > 0) {
      input.value = input.value.slice(0, start - 1) + input.value.slice(start);
      input.setSelectionRange(start - 1, start - 1);
    }
    updateLiveResult(false);
    handlers.onCalcChange(ws.id, { calcExpression: input.value }, false);
  };

  const clearAll = () => {
    input.value = "";
    historyCursor = -1;
    updateLiveResult(false);
    handlers.onCalcChange(ws.id, { calcExpression: "" }, false);
  };

  const copyResult = async () => {
    const target = lastResultStr || input.value.trim();
    if (!target) return;
    try {
      await navigator.clipboard.writeText(target);
      handlers.onToast(t.toastCalcCopied);
    } catch {
      input.select();
    }
  };

  btnAngle.addEventListener("click", () => {
    angleMode = angleMode === "deg" ? "rad" : "deg";
    btnAngle.textContent = angleMode.toUpperCase();
    updateLiveResult(false);
    handlers.onCalcChange(ws.id, { calcAngleMode: angleMode }, true);
  });

  btnCopy.addEventListener("click", copyResult);
  resultBtn.addEventListener("click", () => {
    if (lastResultStr) copyResult();
  });
  btnClear.addEventListener("click", clearAll);

  input.addEventListener("input", () => {
    historyCursor = -1;
    updateLiveResult(false);
    handlers.onCalcChange(ws.id, { calcExpression: input.value }, false);
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitEval();
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (input.value) clearAll();
      else input.blur();
    } else if (e.key === "ArrowUp" && history.length > 0) {
      e.preventDefault();
      historyCursor = Math.min(history.length - 1, historyCursor + 1);
      input.value = history[historyCursor].expr;
      updateLiveResult(false);
    } else if (e.key === "ArrowDown" && history.length > 0) {
      e.preventDefault();
      if (historyCursor <= 0) {
        historyCursor = -1;
        input.value = "";
      } else {
        historyCursor -= 1;
        input.value = history[historyCursor].expr;
      }
      updateLiveResult(false);
    }
  });

  const makePadBtn = (label, cls, onPress) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `calc-btn ${cls}`;
    b.textContent = label;
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", onPress);
    return b;
  };

  [
    ["(", "("], [")", ")"], ["x²", "^2"],
    ["xʸ", "^"], ["√", "sqrt("], ["∛", "cbrt("],
    ["sin", "sin("], ["cos", "cos("], ["tan", "tan("],
    ["ln", "ln("], ["log", "log("], ["exp", "exp("],
    ["10ˣ", "10^"], ["|x|", "abs("], ["n!", "!"],
    ["π", "pi"], ["e", "e"], ["1/x", "1/("]
  ].forEach(([lbl, tok]) => {
    sciGrid.appendChild(makePadBtn(lbl, "is-sci", () => insertToken(tok)));
  });

  const stdLayout = [
    { lbl: "(", cls: "is-sci", fn: () => insertToken("(") },
    { lbl: ")", cls: "is-sci", fn: () => insertToken(")") },
    { lbl: "√", cls: "is-sci", fn: () => insertToken("sqrt(") },
    { lbl: "^", cls: "is-sci", fn: () => insertToken("^") },
    { lbl: "C", cls: "is-danger", fn: clearAll },
    { lbl: "⌫", cls: "", fn: backspaceToken },
    { lbl: "%", cls: "is-op", fn: () => insertToken("%") },
    { lbl: "÷", cls: "is-op", fn: () => insertToken("/") },
    { lbl: "7", cls: "", fn: () => insertToken("7") },
    { lbl: "8", cls: "", fn: () => insertToken("8") },
    { lbl: "9", cls: "", fn: () => insertToken("9") },
    { lbl: "×", cls: "is-op", fn: () => insertToken("*") },
    { lbl: "4", cls: "", fn: () => insertToken("4") },
    { lbl: "5", cls: "", fn: () => insertToken("5") },
    { lbl: "6", cls: "", fn: () => insertToken("6") },
    { lbl: "−", cls: "is-op", fn: () => insertToken("-") },
    { lbl: "1", cls: "", fn: () => insertToken("1") },
    { lbl: "2", cls: "", fn: () => insertToken("2") },
    { lbl: "3", cls: "", fn: () => insertToken("3") },
    { lbl: "+", cls: "is-op", fn: () => insertToken("+") },
    { lbl: "0", cls: "is-span-2", fn: () => insertToken("0") },
    { lbl: ".", cls: "", fn: () => insertToken(".") },
    { lbl: "=", cls: "is-eq", fn: commitEval }
  ];
  stdLayout.forEach((item) => {
    stdGrid.appendChild(makePadBtn(item.lbl, item.cls, item.fn));
  });

  keypadArea.append(sciGrid, stdGrid);
  wsGrid.append(keypadArea, historyPane);
  body.append(display, baseStrip, wsGrid);
  card.append(header, body);

  renderHistory();
  updateLiveResult(false);

  attachCardResizeHandles(card, {
    wsId: ws.id,
    groupId: null,
    cardKind: "calculator",
    minCols: 1,
    accentColor: "var(--accent-primary)",
    t,
    onCommit: handlers.onResizeCard
  });

  return card;
}

function buildScratchpadCard(ws, t, handlers, cardIndex, availCols) {
  const card = document.createElement("section");
  card.className = "group-card scratchpad-card";
  card.style.setProperty("--group-accent", "var(--accent-primary)");
  card.style.setProperty("--stagger", String(cardIndex));
  card.style.zIndex = cardIndex % 2 === 0 ? "2" : "8";
  card.dataset.wsId = ws.id;

  applyCardGridLayout(card, ws.scratchpadCols || 1, ws.scratchpadRows || 1, availCols);

  const header = document.createElement("div");
  header.className = "group-header";

  const titleWrap = document.createElement("div");
  titleWrap.className = "group-title-wrap";

  const badge = document.createElement("span");
  badge.className = "group-badge";
  badge.appendChild(createUiIcon("note", 16));

  const h3 = document.createElement("h3");
  h3.className = "group-title";
  h3.textContent = t.scratchpadTitle;
  titleWrap.append(badge, h3);

  const actions = document.createElement("div");
  actions.className = "scratchpad-actions";

  const textarea = document.createElement("textarea");
  textarea.className = "scratchpad-textarea";
  textarea.placeholder = t.scratchpadPlaceholder;
  textarea.value = ws.scratchpad || "";
  textarea.addEventListener("input", () => {
    handlers.onScratchpadInput(ws.id, textarea.value);
  });

  const btnDrag = document.createElement("button");
  btnDrag.type = "button";
  btnDrag.className = "icon-btn drag-handle-btn scratchpad-drag-btn";
  btnDrag.appendChild(createUiIcon("grip", 14));
  attachCardDragReorder(btnDrag, card, {
    wsId: ws.id,
    accentColor: "var(--accent-primary)",
    t,
    onReorder: handlers.onReorderCard
  });

  const btnCopy = document.createElement("button");
  btnCopy.type = "button";
  btnCopy.className = "icon-btn";
  btnCopy.title = t.btnCopyNote;
  btnCopy.appendChild(createUiIcon("copy", 13));
  btnCopy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(textarea.value);
      handlers.onToast(t.toastNoteCopied);
    } catch {
      textarea.select();
    }
  });

  const btnPaste = document.createElement("button");
  btnPaste.type = "button";
  btnPaste.className = "icon-btn";
  btnPaste.title = t.btnPasteNote;
  btnPaste.appendChild(createUiIcon("paste", 13));
  btnPaste.addEventListener("click", async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (typeof clip === "string") {
        const start = Number.isInteger(textarea.selectionStart) ? textarea.selectionStart : textarea.value.length;
        const end = Number.isInteger(textarea.selectionEnd) ? textarea.selectionEnd : textarea.value.length;
        const nextVal = textarea.value.slice(0, start) + clip + textarea.value.slice(end);
        textarea.value = nextVal;
        const caret = start + clip.length;
        textarea.focus();
        textarea.setSelectionRange(caret, caret);
        handlers.onScratchpadInput(ws.id, nextVal);
      }
    } catch {
      textarea.focus();
      handlers.onToast(t.toastPasteFallback);
    }
  });

  actions.append(btnDrag, btnCopy, btnPaste);
  header.append(titleWrap, actions);
  card.append(header, textarea);

  attachCardResizeHandles(card, {
    wsId: ws.id,
    groupId: null,
    cardKind: "scratchpad",
    minCols: 0.5,
    accentColor: "var(--accent-primary)",
    t,
    onCommit: handlers.onResizeCard
  });

  return card;
}

function markCardTiltReveal(card) {
  card.dataset.tiltReady = "1";
}

let dragPayload = null;
const CARD_DEPTH_LAYERS = [2, 8];

function populateWorkspacePane(pane, ws, state, handlers, approxMetrics) {
  const { config, editMode } = state;
  const { settings } = config;
  const t = getT(settings.locale);

  delete pane.dataset.lazyPending;

  const inner = document.createElement("div");
  inner.className = "workspace-pane-inner";

    const scrollShell = document.createElement("div");
    scrollShell.className = "cards-scroll-shell";

    const scrollViewport = document.createElement("div");
    scrollViewport.className = "cards-scroll-viewport";

    const stage = document.createElement("main");
    stage.className = "groups-stage";
    stage.setAttribute("data-columns", settings.columns || "auto");
    stage.setAttribute("data-density", settings.cardDensity || "comfortable");
    stage.dataset.availCols = String(approxMetrics.availCols);
    stage.dataset.rowHalfUnit = String(approxMetrics.rowHalfUnit);
    stage.style.setProperty("--stage-sub-cols", String(approxMetrics.subCols));
    stage.style.setProperty("--row-half-unit", `${approxMetrics.rowHalfUnit}px`);

    const orderedCards = ws.groups.map((group) => ({ type: "group", group }));
    const specials = [];
    if (ws.showScratchpad !== false) {
      specials.push({
        type: "scratchpad",
        order: Number.isInteger(ws.scratchpadOrder) ? ws.scratchpadOrder : 998,
        tie: 0
      });
    }
    if (ws.showCalculator !== false) {
      specials.push({
        type: "calculator",
        order: Number.isInteger(ws.calcOrder) ? ws.calcOrder : 999,
        tie: 1
      });
    }
    specials.sort((a, b) => (a.order !== b.order ? a.order - b.order : a.tie - b.tie));
    for (const sp of specials) {
      const pos = Math.max(0, Math.min(orderedCards.length, sp.order));
      orderedCards.splice(pos, 0, { type: sp.type });
    }

    orderedCards.forEach((entry, visualIdx) => {
      if (entry.type === "scratchpad") {
        stage.appendChild(buildScratchpadCard(ws, t, handlers, visualIdx, approxMetrics.availCols));
        return;
      }
      if (entry.type === "calculator") {
        stage.appendChild(buildCalculatorCard(ws, t, handlers, visualIdx, approxMetrics.availCols));
        return;
      }

      const group = entry.group;
      const card = document.createElement("section");
      card.className = "group-card";
      card.style.setProperty("--group-accent", group.accent || "#38bdf8");
      card.style.setProperty("--stagger", String(visualIdx));
      card.style.zIndex = String(CARD_DEPTH_LAYERS[visualIdx % CARD_DEPTH_LAYERS.length]);
      card.dataset.groupId = group.id;
      card.dataset.wsId = ws.id;

      const header = document.createElement("div");
      header.className = "group-header";

      const titleWrap = document.createElement("div");
      titleWrap.className = "group-title-wrap";

      const badge = document.createElement("span");
      badge.className = "group-badge";
      badge.appendChild(createGroupIcon(group.icon, 16));

      const h3 = document.createElement("h3");
      h3.className = "group-title";
      h3.textContent = group.title;

      titleWrap.append(badge, h3);

      const actions = document.createElement("div");
      actions.className = "group-actions";

      const btnDragGroup = document.createElement("button");
      btnDragGroup.type = "button";
      btnDragGroup.className = "icon-btn drag-handle-btn";
      btnDragGroup.appendChild(createUiIcon("grip", 14));
      attachCardDragReorder(btnDragGroup, card, {
        wsId: ws.id,
        accentColor: group.accent || "#38bdf8",
        t,
        onReorder: handlers.onReorderCard
      });

      const btnEditGroup = document.createElement("button");
      btnEditGroup.type = "button";
      btnEditGroup.className = "icon-btn";
      btnEditGroup.title = t.editGroup;
      btnEditGroup.appendChild(createUiIcon("edit", 14));
      btnEditGroup.addEventListener("click", () => handlers.onEditGroup(ws.id, group.id));

      const btnDelGroup = document.createElement("button");
      btnDelGroup.type = "button";
      btnDelGroup.className = "icon-btn is-danger";
      btnDelGroup.title = t.delete;
      btnDelGroup.appendChild(createUiIcon("trash", 14));
      btnDelGroup.addEventListener("click", () => handlers.onDeleteGroup(ws.id, group.id));

      actions.append(btnDragGroup, btnEditGroup, btnDelGroup);
      header.append(titleWrap, actions);

      const linksWrap = document.createElement("div");
      linksWrap.className = "group-links";

      card.addEventListener("dragover", (e) => {
        if (!editMode || !dragPayload || dragPayload.wsId !== ws.id) return;
        e.preventDefault();
        card.classList.add("is-drag-over");
      });
      card.addEventListener("dragleave", (e) => {
        if (!card.contains(e.relatedTarget)) {
          card.classList.remove("is-drag-over");
        }
      });
      card.addEventListener("drop", (e) => {
        if (!editMode || !dragPayload || dragPayload.wsId !== ws.id) return;
        e.preventDefault();
        card.classList.remove("is-drag-over");
        const targetTile = e.target.closest(".link-tile");
        const targetLinkId = targetTile ? targetTile.dataset.linkId : null;
        handlers.onMoveLinkTo(ws.id, dragPayload.groupId, dragPayload.linkId, group.id, targetLinkId);
        dragPayload = null;
      });

      group.links.forEach((link) => {
        const tile = document.createElement("a");
        tile.className = "link-tile";
        tile.href = link.url;
        tile.title = link.subtitle ? `${link.title} — ${link.subtitle}` : link.title;
        if (settings.openInNewTab) {
          tile.target = "_blank";
          tile.rel = "noopener noreferrer";
        }
        tile.dataset.linkId = link.id;
        tile.draggable = editMode;

        if (editMode) {
          tile.addEventListener("click", (e) => {
            e.preventDefault();
            if (!e.target.closest(".tile-edit-actions")) {
              handlers.onEditLink(ws.id, group.id, link.id);
            }
          });
          tile.addEventListener("dragstart", (e) => {
            dragPayload = { wsId: ws.id, groupId: group.id, linkId: link.id };
            tile.classList.add("is-dragging");
            if (e.dataTransfer) {
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", link.id);
            }
          });
          tile.addEventListener("dragend", () => {
            tile.classList.remove("is-dragging");
            document.querySelectorAll(".group-card.is-drag-over").forEach((el) => {
              el.classList.remove("is-drag-over");
            });
            dragPayload = null;
          });
        }

        const iconNode = createLinkIconElement(link, settings.iconMode, {
          groupAccent: group.accent,
          recolorFavicons: settings.recolorFavicons,
          showBackdrop: settings.showIconBackdrop !== false
        });

        const info = document.createElement("div");
        info.className = "tile-info";

        const titleSpan = document.createElement("span");
        titleSpan.className = "tile-title";
        titleSpan.textContent = link.title;
        info.appendChild(titleSpan);

        if (link.subtitle) {
          const subSpan = document.createElement("span");
          subSpan.className = "tile-sub";
          subSpan.textContent = link.subtitle;
          info.appendChild(subSpan);
        }

        const arrow = document.createElement("span");
        arrow.className = "tile-arrow";
        arrow.appendChild(createUiIcon("arrow-up-right", 15));

        const editActions = document.createElement("div");
        editActions.className = "tile-edit-actions";

        const btnEditLink = document.createElement("button");
        btnEditLink.type = "button";
        btnEditLink.className = "icon-btn";
        btnEditLink.title = t.editLink;
        btnEditLink.appendChild(createUiIcon("edit", 13));
        btnEditLink.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          handlers.onEditLink(ws.id, group.id, link.id);
        });

        const btnDelLink = document.createElement("button");
        btnDelLink.type = "button";
        btnDelLink.className = "icon-btn is-danger";
        btnDelLink.title = t.delete;
        btnDelLink.appendChild(createUiIcon("trash", 13));
        btnDelLink.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          handlers.onDeleteLink(ws.id, group.id, link.id);
        });

        editActions.append(btnEditLink, btnDelLink);
        tile.append(iconNode, info, arrow, editActions);
        linksWrap.appendChild(tile);
      });

      const addLinkBtn = document.createElement("button");
      addLinkBtn.type = "button";
      addLinkBtn.className = "group-add-link-btn";
      addLinkBtn.title = t.addLinkInsideGroup;
      addLinkBtn.append(createUiIcon("plus", 15), document.createTextNode(t.addLinkInsideGroup));
      addLinkBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        handlers.onAddLink(ws.id, group.id);
      });

      card.append(header, linksWrap, addLinkBtn);
      applyCardGridLayout(
        card,
        group.spanCols || 1,
        group.spanRows || 1,
        approxMetrics.availCols
      );
      attachCardResizeHandles(card, {
        wsId: ws.id,
        groupId: group.id,
        cardKind: "group",
        minCols: 0.5,
        accentColor: group.accent || "#38bdf8",
        t,
        onCommit: handlers.onResizeCard
      });
      stage.appendChild(card);
    });

    const addGroupCard = document.createElement("button");
    addGroupCard.type = "button";
    addGroupCard.className = "add-group-card";
    addGroupCard.append(createUiIcon("plus", 26), document.createTextNode(t.newGroupCard));
    addGroupCard.addEventListener("click", () => handlers.onAddGroup(ws.id));
    stage.appendChild(addGroupCard);

    scrollViewport.appendChild(stage);

    const scrollRail = document.createElement("div");
    scrollRail.className = "cards-scroll-rail";
    scrollRail.setAttribute("aria-hidden", "true");

    const capTop = document.createElement("span");
    capTop.className = "cards-scroll-cap is-top";

    const scrollTrack = document.createElement("div");
    scrollTrack.className = "cards-scroll-track";

    const scrollTicks = document.createElement("div");
    scrollTicks.className = "cards-scroll-ticks";

    const scrollThumb = document.createElement("div");
    scrollThumb.className = "cards-scroll-thumb";

    const capBottom = document.createElement("span");
    capBottom.className = "cards-scroll-cap is-bottom";

    scrollTrack.append(scrollTicks, scrollThumb);
    scrollRail.append(capTop, scrollTrack, capBottom);
    scrollShell.append(scrollViewport, scrollRail);
    bindCardsScrollInteraction(scrollShell, scrollViewport, scrollRail, scrollTrack, scrollThumb, stage);

    stage.querySelectorAll(".group-card").forEach((c) => {
      markCardTiltReveal(c, settings.animations);
    });

  inner.appendChild(scrollShell);
  pane.replaceChildren(inner);
}

export function hydrateWorkspacePane(pane, ws, state, handlers) {
  if (!pane || !ws || pane.dataset.lazyPending !== "1") return;
  const settings = state.config.settings;
  const shellMaxW = getShellMaxWidth(settings);
  const approxMetrics = computeStageMetrics(Math.min(shellMaxW, window.innerWidth) - 84, settings);
  populateWorkspacePane(pane, ws, state, handlers, approxMetrics);
  syncPaneLayout(pane, settings);
}

export function renderAllWorkspaces(state, handlers) {
  const { config } = state;
  const { settings, workspaces } = config;
  lastKnownSettings = settings;
  const activeWsId = getActiveWorkspace(config)?.id;

  if (cardsResizeObserver) {
    cardsResizeObserver.disconnect();
  } else if (typeof ResizeObserver === "function") {
    cardsResizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const vp = entry.target;
        const pane = vp.closest(".workspace-pane");
        const prevW = viewportLastWidthMap.get(vp);
        const curW = vp.clientWidth;
        if (curW > 0 && prevW !== curW && lastKnownSettings && pane) {
          viewportLastWidthMap.set(vp, curW);
          if (pane.classList.contains("is-active-pane")) {
            syncPaneLayout(pane, lastKnownSettings);
          } else {
            const st = pane.querySelector(".groups-stage");
            if (st) st.dataset.rowsDirty = "1";
          }
        }
        const sh = scrollSyncMap.get(vp);
        if (sh) syncSingleCardsScroll(sh, true);
      }
    });
  }

  const canvas = document.getElementById("spatial-canvas");
  const vpW = window.innerWidth;
  const vpH = window.innerHeight;
  const gap = 72;
  const stepX = vpW + gap;
  const stepY = vpH + gap;

  const shellMaxW = getShellMaxWidth(settings);
  document.documentElement.style.setProperty("--stage-shell-max-w", `${shellMaxW}px`);
  const approxMetrics = computeStageMetrics(Math.min(shellMaxW, vpW) - 84, settings);

  const canvasFrag = document.createDocumentFragment();
  dragPayload = null;

  workspaces.forEach((ws, wsIdx) => {
    const { col, row } = getWorkspaceCoords(wsIdx, settings.workspaceLayout);
    const isActivePane = ws.id === activeWsId;

    const pane = document.createElement("div");
    pane.className = `workspace-pane${isActivePane ? " is-active-pane" : " is-hidden-pane"}`;
    pane.dataset.wsId = ws.id;
    pane.dataset.col = String(col);
    pane.dataset.row = String(row);
    pane.style.left = `${col * stepX}px`;
    pane.style.top = `${row * stepY}px`;
    pane.style.width = `${vpW}px`;
    pane.style.height = `${vpH}px`;

    if (settings.bootOptLazyPanes && !isActivePane) {
      pane.dataset.lazyPending = "1";
    } else {
      populateWorkspacePane(pane, ws, state, handlers, approxMetrics);
    }
    canvasFrag.appendChild(pane);
  });

  canvas.replaceChildren(canvasFrag);
  syncAllStageLayouts(settings, { activeOnly: true });
  syncAllScratchpadHeights();
  syncAllCardsScrollRails();
  requestAnimationFrame(() => {
    syncAllCardsScrollRails();
  });
}
