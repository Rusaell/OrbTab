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

import { initAmbientController } from "./ambient.js";
import {
  DEFAULT_SETTINGS,
  SEARCH_ENGINES,
  applyThemeToDocument,
  cloneConfig,
  exportConfigAsJson,
  getActiveWorkspace,
  getWorkspaceCoords,
  loadConfig,
  makeId,
  resetConfigToDefault,
  resolveRotationPool,
  saveConfig,
  validateAndNormalizeConfig
} from "./config.js";
import { createContextMenu } from "./contextMenu.js";
import { closeAllCustomSelects } from "./customSelect.js";
import { getT } from "./i18n.js";
import { createModalController } from "./modals.js";
import { generatePaletteFromSeed, generateRandomSeed } from "./palette.js";
import { initParticleClock } from "./particleClock.js";
import { executeBrowserSearch, storageGet, storageSet } from "./platform.js";
import { createWizardController } from "./wizard.js";
import {
  findLinkMatches,
  hydrateWorkspacePane,
  renderAllWorkspaces,
  renderClockAndGreeting,
  renderSearchSuggestions,
  renderStaticChromes,
  renderWallpaper,
  renderWorkspaceDock,
  syncAllCardsScrollRails,
  syncAllScratchpadHeights,
  syncAllStageLayouts,
  syncPaneLayout,
  updateWorkspaceDockActive,
  updateHudTopOffset
} from "./render.js";
import {
  clearWallpaperBlob,
  clearWallpaperPoster,
  createWallpaperPoster,
  getWallpaperPoster,
  loadWallpaperBlob,
  prepareWallpaperFile,
  saveWallpaperBlob,
  saveWallpaperPoster
} from "./wallpaper.js";

document.documentElement.classList.add("orb-booted");

const ROTATION_STORAGE_KEY = "orbtab_rotation_v1";
const ONBOARDING_STORAGE_KEY = "orbtab_onboarding_done_v1";
const colorSchemeQuery = window.matchMedia("(prefers-color-scheme: dark)");

const state = {
  config: null,
  editMode: false,
  systemIsDark: colorSchemeQuery.matches,
  runtimeThemeOverride: null,
  localWallpaperUrl: "",
  searchQuery: "",
  suggestions: [],
  selectedSuggestionIdx: 0,
  undoStack: []
};

function setLocalWallpaperBlob(blob) {
  if (state.localWallpaperUrl) {
    URL.revokeObjectURL(state.localWallpaperUrl);
    state.localWallpaperUrl = "";
  }
  if (blob) {
    state.localWallpaperUrl = URL.createObjectURL(blob);
  }
}

let rotationMeta = {
  manualIdx: -1,
  darkIdx: -1,
  lightIdx: -1,
  lastThemeId: "",
  lastHue: null,
  lastSwitchTs: 0,
  lastGeneratedPalette: null
};

// 2D Spatial Camera state
const camera = {
  x: 0,
  y: 0,
  scale: 1,
  flying: false,
  rafId: null
};

function getWorkspacePitch() {
  const vpW = window.innerWidth;
  const vpH = window.innerHeight;
  return { vpW, vpH, stepX: vpW + 72, stepY: vpH + 72 };
}

function getWorkspacePosition(wsId) {
  const list = state.config?.workspaces || [];
  const idx = Math.max(0, list.findIndex((w) => w.id === wsId));
  const { col, row } = getWorkspaceCoords(idx, state.config?.settings.workspaceLayout || "cols-3");
  const { stepX, stepY } = getWorkspacePitch();
  return { x: col * stepX, y: row * stepY, col, row };
}

function applyCameraTransform(camX, camY, camScale, flying) {
  const spatial = document.getElementById("spatial-canvas");
  if (!spatial) return;
  if (!flying && Math.abs(camScale - 1) < 0.001) {
    spatial.style.transform = "none";
    spatial.style.zIndex = "";
    spatial.style.left = `${-camX}px`;
    spatial.style.top = `${-camY}px`;
    return;
  }
  const { vpW, vpH } = getWorkspacePitch();
  const centerX = camX + vpW * 0.5;
  const centerY = camY + vpH * 0.5;
  const tx = vpW * 0.5 - centerX * camScale;
  const ty = vpH * 0.5 - centerY * camScale;
  spatial.style.left = "0px";
  spatial.style.top = "0px";
  spatial.style.zIndex = "2";
  spatial.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${camScale.toFixed(4)})`;
}

function getOrderedWorkspaceCards(ws, showScratchpad, showCalculator = false) {
  const items = (ws.groups || []).map((g) => ({ type: "group", group: g }));
  const specials = [];
  if (showScratchpad) {
    specials.push({
      type: "scratchpad",
      order: Number.isInteger(ws.scratchpadOrder) ? ws.scratchpadOrder : 998,
      tie: 0
    });
  }
  if (showCalculator) {
    specials.push({
      type: "calculator",
      order: Number.isInteger(ws.calcOrder) ? ws.calcOrder : 999,
      tie: 1
    });
  }
  specials.sort((a, b) => (a.order !== b.order ? a.order - b.order : a.tie - b.tie));
  for (const sp of specials) {
    const pos = Math.max(0, Math.min(items.length, sp.order));
    items.splice(pos, 0, { type: sp.type });
  }
  return items;
}

async function reorderWorkspaceCard(wsId, fromVisualIdx, toVisualIdx) {
  const ws = state.config.workspaces.find((w) => w.id === wsId);
  if (!ws || fromVisualIdx === toVisualIdx) return;
  const showPad = ws.showScratchpad !== false;
  const showCalc = ws.showCalculator !== false;
  const items = getOrderedWorkspaceCards(ws, showPad, showCalc);
  if (
    fromVisualIdx < 0 ||
    fromVisualIdx >= items.length ||
    toVisualIdx < 0 ||
    toVisualIdx >= items.length
  ) {
    return;
  }
  const [moved] = items.splice(fromVisualIdx, 1);
  items.splice(toVisualIdx, 0, moved);
  ws.groups = items.filter((x) => x.type === "group").map((x) => x.group);
  if (showPad) {
    ws.scratchpadOrder = items.findIndex((x) => x.type === "scratchpad");
  }
  if (showCalc) {
    ws.calcOrder = items.findIndex((x) => x.type === "calculator");
  }
  await persistAndRender();
}

function setPaneVisibilityForFlight(isFlying, activeWsId) {
  document.querySelectorAll(".workspace-pane").forEach((pane) => {
    const isTarget = pane.dataset.wsId === activeWsId;
    pane.classList.toggle("is-active-pane", isTarget);
    pane.classList.toggle("is-hidden-pane", !isFlying && !isTarget);
  });
}

function snapCameraToActiveWorkspace() {
  if (camera.rafId) {
    cancelAnimationFrame(camera.rafId);
    camera.rafId = null;
  }
  camera.flying = false;
  ambientController?.setCameraFlying(false);

  const activeWs = getActiveWorkspace(state.config);
  if (!activeWs) return;
  const pos = getWorkspacePosition(activeWs.id);
  camera.x = pos.x;
  camera.y = pos.y;
  camera.scale = 1;
  setPaneVisibilityForFlight(false, activeWs.id);
  applyCameraTransform(camera.x, camera.y, 1, false);
}

function smootherstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

function easeInOutPower(t, p) {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 0.5 * Math.pow(2 * c, p) : 1 - 0.5 * Math.pow(2 * (1 - c), p);
}

async function switchWorkspaceWithCamera(targetWsId) {
  const activeWs = getActiveWorkspace(state.config);
  if (!targetWsId || activeWs?.id === targetWsId) return;

  state.config.settings.activeWorkspaceId = targetWsId;
  saveConfig(state.config).catch(() => {});
  updateWorkspaceDockActive(state.config);

  const targetPos = getWorkspacePosition(targetWsId);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!state.config.settings.animations || reduced) {
    snapCameraToActiveWorkspace();
    ambientController?.refreshCardLayout();
    return;
  }

  if (camera.rafId) {
    cancelAnimationFrame(camera.rafId);
    camera.rafId = null;
  }

  const startX = camera.x;
  const startY = camera.y;
  const startScale = camera.scale;
  const endX = targetPos.x;
  const endY = targetPos.y;

  const { stepX, stepY } = getWorkspacePitch();
  const distCells = Math.hypot((endX - startX) / stepX, (endY - startY) / stepY);
  if (distCells < 0.01) {
    snapCameraToActiveWorkspace();
    return;
  }

  // Distance-adaptive flight: brisk sub-linear duration + wider zoom-out + accelerating cruise across intermediate panes
  const duration = Math.min(1850, 620 + 340 * Math.sqrt(distCells));
  const zoomMin = Math.max(0.54, Math.min(0.84, 0.86 - 0.042 * distCells));
  const panPower = Math.min(3.5, 2.3 + 0.14 * distCells);

  const targetPane = document.querySelector(`.workspace-pane[data-ws-id="${targetWsId}"]`);
  if (targetPane?.dataset.lazyPending === "1" && latestWorkspaceHandlers) {
    const targetWs = state.config.workspaces.find((w) => w.id === targetWsId);
    if (targetWs) {
      hydrateWorkspacePane(targetPane, targetWs, state, latestWorkspaceHandlers);
    }
  }
  const targetStage = targetPane?.querySelector(".groups-stage");
  if (targetStage?.dataset.rowsDirty === "1") {
    syncPaneLayout(targetPane, state.config.settings);
  }

  camera.flying = true;
  ambientController?.setCameraFlying(true);
  setPaneVisibilityForFlight(true, targetWsId);

  const startTime = performance.now();
  let prevCamX = startX;
  let prevCamY = startY;

  const tick = (now) => {
    const u = Math.min(1, (now - startTime) / duration);

    // 1. Scale: smooth zoom-out (0..0.28) -> cruise -> smooth zoom-in (0.72..1.0)
    if (u <= 0.28) {
      const k = smootherstep(u / 0.28);
      camera.scale = startScale + (zoomMin - startScale) * k;
    } else if (u < 0.72) {
      camera.scale = zoomMin;
    } else {
      const k = smootherstep((u - 0.72) / 0.28);
      camera.scale = zoomMin + (1.0 - zoomMin) * k;
    }

    // 2. Direct diagonal/linear pan with progressively accelerating middle velocity
    const panLinear = Math.max(0, Math.min(1, (u - 0.12) / 0.76));
    const panT = easeInOutPower(panLinear, panPower);
    camera.x = startX + (endX - startX) * panT;
    camera.y = startY + (endY - startY) * panT;

    ambientController?.nudgeCameraParallax(prevCamX - camera.x, prevCamY - camera.y);
    prevCamX = camera.x;
    prevCamY = camera.y;

    applyCameraTransform(camera.x, camera.y, camera.scale, true);

    if (u < 1) {
      camera.rafId = requestAnimationFrame(tick);
    } else {
      camera.rafId = null;
      camera.flying = false;
      camera.x = endX;
      camera.y = endY;
      camera.scale = 1;
      ambientController?.setCameraFlying(false);
      setPaneVisibilityForFlight(false, targetWsId);
      applyCameraTransform(camera.x, camera.y, 1, false);
      ambientController?.refreshCardLayout();
    }
  };

  camera.rafId = requestAnimationFrame(tick);
}

function showToast(message, undoAction = null) {
  const stack = document.getElementById("toast-stack");
  const toast = document.createElement("div");
  toast.className = "toast";

  const span = document.createElement("span");
  span.textContent = message;
  toast.appendChild(span);

  if (undoAction) {
    const t = getT(state.config.settings.locale);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "toast-undo-btn";
    btn.textContent = t.undo;
    btn.addEventListener("click", async () => {
      toast.remove();
      await undoAction();
    });
    toast.appendChild(btn);
  }

  stack.replaceChildren(toast);
  setTimeout(() => {
    if (toast.isConnected) {
      toast.remove();
    }
  }, 5200);
}

function getCurrentSearchEngine() {
  const s = state.config.settings;
  const found = SEARCH_ENGINES.find((e) => e.id === s.searchEngine) || SEARCH_ENGINES[0];
  if (found.id === "custom") {
    return {
      ...found,
      url: s.customSearchUrl && s.customSearchUrl.includes("{q}") ? s.customSearchUrl : found.url
    };
  }
  return found;
}

function updateSearchEngineLabel() {
  const engine = getCurrentSearchEngine();
  const t = getT(state.config.settings.locale);
  const labelEl = document.getElementById("omni-engine-label");
  const btnEl = document.getElementById("omni-engine-btn");
  const shortText = engine.id === "system" ? t.searchEngineSystemShort : engine.short;
  const fullName = engine.id === "system" ? t.searchEngineSystemName : engine.name;
  if (labelEl) labelEl.textContent = shortText;
  if (btnEl) btnEl.title = `${t.searchEngineTooltip}: ${fullName}`;
}

function updateSuggestions(resetIndex = true) {
  state.suggestions = findLinkMatches(state.config, state.searchQuery, 6);
  if (resetIndex) {
    state.selectedSuggestionIdx = 0;
  } else if (state.selectedSuggestionIdx >= state.suggestions.length) {
    state.selectedSuggestionIdx = Math.max(0, state.suggestions.length - 1);
  }
  renderSearchSuggestions(
    state.suggestions,
    state.selectedSuggestionIdx,
    state.config.settings
  );
}

let ambientController = null;
let particleClock = null;
let modalController = null;
let wizardController = null;
let contextMenu = null;
let clockTimer = null;
let rotationTimer = null;
let scratchpadSaveTimer = null;
let calcSaveTimer = null;
let latestWorkspaceHandlers = null;
let isBootDeferred = false;

function applyThemeSmoothly() {
  if (!state.config) return;
  applyThemeToDocument(state.config, state.systemIsDark, state.runtimeThemeOverride);
  ambientController?.refreshThemeColors();
  particleClock?.refreshTheme();
}

function pickToneForGeneration() {
  const s = state.config.settings;
  if (s.themeMode === "system") {
    return state.systemIsDark ? "dark" : "light";
  }
  if (s.genTone === "both") {
    return Math.random() < 0.5 ? "dark" : "light";
  }
  return s.genTone === "light" ? "light" : "dark";
}

async function advanceThemeRotation(persistMeta = true) {
  const s = state.config.settings;
  if (s.rotationTrigger === "off") {
    state.runtimeThemeOverride = null;
    return;
  }

  if (s.rotationSource === "generate") {
    const tone = pickToneForGeneration();
    const { hue, seedHex } = generateRandomSeed(rotationMeta.lastHue);
    const pal = generatePaletteFromSeed(seedHex, tone);
    const fullPal = { ...pal, seedColor: seedHex, baseTone: tone };
    state.runtimeThemeOverride = { palette: fullPal };
    rotationMeta.lastHue = hue;
    rotationMeta.lastSwitchTs = Date.now();
    rotationMeta.lastGeneratedPalette = fullPal;
  } else {
    const pool = resolveRotationPool(state.config, state.systemIsDark);
    const key = s.themeMode === "system" ? (state.systemIsDark ? "darkIdx" : "lightIdx") : "manualIdx";
    let nextIdx = ((rotationMeta[key] ?? -1) + 1) % pool.length;
    if (pool.length > 1 && pool[nextIdx] === rotationMeta.lastThemeId) {
      nextIdx = (nextIdx + 1) % pool.length;
    }
    rotationMeta[key] = nextIdx;
    rotationMeta.lastThemeId = pool[nextIdx];
    rotationMeta.lastSwitchTs = Date.now();
    rotationMeta.lastGeneratedPalette = null;
    state.runtimeThemeOverride = { themeId: pool[nextIdx] };
  }

  if (persistMeta) {
    await storageSet(ROTATION_STORAGE_KEY, rotationMeta);
  }
}

async function restoreOrInitRotationOnBoot(blockingSave = true) {
  const s = state.config.settings;
  if (s.rotationTrigger === "off") {
    state.runtimeThemeOverride = null;
    return;
  }

  const runAdvance = async () => {
    await advanceThemeRotation(blockingSave);
    if (!blockingSave) {
      storageSet(ROTATION_STORAGE_KEY, rotationMeta).catch(() => {});
    }
  };

  if (s.rotationTrigger === "on-open") {
    await runAdvance();
    return;
  }

  const intervalMs = Math.max(5, s.rotationIntervalSec || 60) * 1000;
  const elapsed = Date.now() - (rotationMeta.lastSwitchTs || 0);
  if (!rotationMeta.lastSwitchTs || elapsed >= intervalMs) {
    await runAdvance();
    return;
  }

  if (s.rotationSource === "generate") {
    const desiredTone = s.themeMode === "system" ? (state.systemIsDark ? "dark" : "light") : null;
    const saved = rotationMeta.lastGeneratedPalette;
    if (saved && (!desiredTone || saved.baseTone === desiredTone)) {
      state.runtimeThemeOverride = { palette: saved };
    } else {
      await advanceThemeRotation(true);
    }
  } else {
    const pool = resolveRotationPool(state.config, state.systemIsDark);
    const activeId = pool.includes(rotationMeta.lastThemeId) ? rotationMeta.lastThemeId : pool[0];
    state.runtimeThemeOverride = { themeId: activeId };
  }
}

function scheduleRotationTimer() {
  clearTimeout(rotationTimer);
  const s = state.config?.settings;
  if (!s || s.rotationTrigger !== "timer") return;

  const intervalMs = Math.max(5, s.rotationIntervalSec || 60) * 1000;
  const elapsed = Date.now() - (rotationMeta.lastSwitchTs || Date.now());
  const waitMs = Math.max(500, intervalMs - elapsed);

  rotationTimer = setTimeout(async () => {
    if (!document.hidden && !modalController?.isPaletteStudioOpen()) {
      await advanceThemeRotation(true);
      applyThemeSmoothly();
    }
    scheduleRotationTimer();
  }, waitMs);
}

function scheduleClockTick() {
  clearTimeout(clockTimer);
  if (!state.config) return;
  const effSettings = isBootDeferred
    ? { ...state.config.settings, animations: false }
    : state.config.settings;
  renderClockAndGreeting(effSettings, particleClock);
  if (!state.config.settings.showClock) return;
  const delay = state.config.settings.showSeconds
    ? 1000 - (Date.now() % 1000)
    : 60000 - (Date.now() % 60000);
  clockTimer = setTimeout(scheduleClockTick, Math.max(250, delay));
}

async function persistAndRender(snapshotForUndo = null) {
  if (snapshotForUndo) {
    state.undoStack.push(snapshotForUndo);
    if (state.undoStack.length > 10) {
      state.undoStack.shift();
    }
  }
  state.config = await saveConfig(state.config);
  renderAll();
}

function renderAll() {
  renderStaticChromes(state);
  updateSearchEngineLabel();
  scheduleClockTick();
  scheduleRotationTimer();

  ambientController?.setLowDpr(Boolean(state.config.settings.bootOptLowDpr));
  particleClock?.setLowDpr(Boolean(state.config.settings.bootOptLowDpr));
  ambientController?.setAnimationsEnabled(
    !isBootDeferred && state.config.settings.animations
  );
  ambientController?.setCardTilt(
    state.config.settings.cardTiltEnabled,
    state.config.settings.cardTiltStrength
  );
  ambientController?.setVisualStyles({
    gridStyle: state.config.settings.gridStyle,
    cursorStyle: state.config.settings.cursorStyle,
    gridOpacity: state.config.settings.gridOpacity,
    showParticles: state.config.settings.showParticles !== false
  });
  ambientController?.refreshThemeColors();
  particleClock?.refreshTheme();

  renderWorkspaceDock(state.config, {
    onSelectWorkspace: switchWorkspaceWithCamera,
    onAddWorkspace: () => modalController.openWorkspaceModal(state.config, null)
  });

  latestWorkspaceHandlers = {
    onToast: (msg) => showToast(msg),
    onScratchpadInput: (wsId, text) => {
      const ws = state.config.workspaces.find((w) => w.id === wsId);
      if (!ws) return;
      ws.scratchpad = text;
      clearTimeout(scratchpadSaveTimer);
      scratchpadSaveTimer = setTimeout(() => {
        saveConfig(state.config).catch(() => {});
      }, 250);
    },
    onCalcChange: (wsId, partial, immediate = false) => {
      const ws = state.config.workspaces.find((w) => w.id === wsId);
      if (!ws) return;
      Object.assign(ws, partial);
      clearTimeout(calcSaveTimer);
      if (immediate) {
        saveConfig(state.config).catch(() => {});
      } else {
        calcSaveTimer = setTimeout(() => {
          saveConfig(state.config).catch(() => {});
        }, 250);
      }
    },
    onResizeCard: async (wsId, groupId, cardKind, spanCols, spanRows) => {
      const ws = state.config.workspaces.find((w) => w.id === wsId);
      if (!ws) return;
      if (cardKind === "scratchpad") {
        ws.scratchpadCols = spanCols;
        ws.scratchpadRows = spanRows;
      } else if (cardKind === "calculator") {
        ws.calcCols = Math.max(1, Math.round(spanCols));
        ws.calcRows = spanRows;
      } else {
        const grp = ws.groups.find((g) => g.id === groupId);
        if (!grp) return;
        grp.spanCols = spanCols;
        grp.spanRows = spanRows;
      }
      await persistAndRender();
    },
    onReorderCard: reorderWorkspaceCard,
    onAddGroup: (wsId) => modalController.openGroupModal(state.config, null, wsId),
    onEditGroup: (wsId, groupId) => modalController.openGroupModal(state.config, groupId, wsId),
    onMoveGroup: async (wsId, groupId, dir) => {
      const ws = state.config.workspaces.find((w) => w.id === wsId);
      if (!ws) return;
      const idx = ws.groups.findIndex((g) => g.id === groupId);
      const next = idx + dir;
      if (idx < 0 || next < 0 || next >= ws.groups.length) return;
      const [item] = ws.groups.splice(idx, 1);
      ws.groups.splice(next, 0, item);
      await persistAndRender();
    },
    onDeleteGroup: async (wsId, groupId) => {
      const t = getT(state.config.settings.locale);
      const ws = state.config.workspaces.find((w) => w.id === wsId);
      if (!ws) return;
      const idx = ws.groups.findIndex((g) => g.id === groupId);
      if (idx < 0) return;
      const target = ws.groups[idx];
      if (
        target.links.length > 0 &&
        !window.confirm(t.confirmDeleteGroup(target.title, target.links.length))
      ) {
        return;
      }
      const prevSnapshot = cloneConfig(state.config);
      ws.groups.splice(idx, 1);
      await persistAndRender(prevSnapshot);
      showToast(t.toastGroupDeleted(target.title), async () => {
        state.config = prevSnapshot;
        await persistAndRender();
      });
    },
    onAddLink: (wsId, groupId) => modalController.openLinkModal(state.config, groupId, null, wsId),
    onEditLink: (wsId, groupId, linkId) => modalController.openLinkModal(state.config, groupId, linkId, wsId),
    onDeleteLink: async (wsId, groupId, linkId) => {
      const t = getT(state.config.settings.locale);
      const ws = state.config.workspaces.find((w) => w.id === wsId);
      const group = ws?.groups.find((g) => g.id === groupId);
      if (!group) return;
      const idx = group.links.findIndex((l) => l.id === linkId);
      if (idx < 0) return;
      const removed = group.links[idx];
      const prevSnapshot = cloneConfig(state.config);
      group.links.splice(idx, 1);
      await persistAndRender(prevSnapshot);
      showToast(t.toastLinkDeleted(removed.title), async () => {
        state.config = prevSnapshot;
        await persistAndRender();
      });
    },
    onMoveLinkTo: async (wsId, fromGroupId, linkId, toGroupId, beforeLinkId) => {
      if (fromGroupId === toGroupId && linkId === beforeLinkId) return;
      const ws = state.config.workspaces.find((w) => w.id === wsId);
      const fromGroup = ws?.groups.find((g) => g.id === fromGroupId);
      const toGroup = ws?.groups.find((g) => g.id === toGroupId);
      if (!fromGroup || !toGroup) return;

      const srcIdx = fromGroup.links.findIndex((l) => l.id === linkId);
      if (srcIdx < 0) return;
      const [moved] = fromGroup.links.splice(srcIdx, 1);

      if (beforeLinkId) {
        const destIdx = toGroup.links.findIndex((l) => l.id === beforeLinkId);
        if (destIdx >= 0) {
          toGroup.links.splice(destIdx, 0, moved);
        } else {
          toGroup.links.push(moved);
        }
      } else {
        toGroup.links.push(moved);
      }
      await persistAndRender();
    }
  };
  renderAllWorkspaces(state, latestWorkspaceHandlers);

  snapCameraToActiveWorkspace();
  ambientController?.refreshCardLayout();
  requestAnimationFrame(() => ambientController?.refreshCardLayout());

  if (state.searchQuery) {
    updateSuggestions(false);
  }
}

async function importConfigText(rawText) {
  const t = getT(state.config.settings.locale);
  try {
    const parsed = validateAndNormalizeConfig(JSON.parse(rawText));
    state.config = await saveConfig(parsed);
    await restoreOrInitRotationOnBoot();
    renderAll();
    const totalGroups = state.config.workspaces.reduce((acc, w) => acc + w.groups.length, 0);
    const totalLinks = state.config.workspaces.reduce(
      (acc, w) => acc + w.groups.reduce((gAcc, g) => gAcc + g.links.length, 0),
      0
    );
    showToast(t.toastConfigImported(totalGroups, totalLinks));
  } catch {
    showToast(t.errJsonInvalid);
  }
}

async function bootstrap() {
  try {
    const bgBlobPromise = loadWallpaperBlob();
    const [loadedCfg, storedMetaRaw, onboardingRaw, legMeta, legOnb] = await Promise.all([
      loadConfig(),
      storageGet(ROTATION_STORAGE_KEY),
      storageGet(ONBOARDING_STORAGE_KEY),
      storageGet("aethertab_rotation_v1"),
      storageGet("aethertab_onboarding_done_v1")
    ]);
    state.config = loadedCfg;
    const storedMeta = storedMetaRaw ?? legMeta;
    const onboardingDone = onboardingRaw ?? legOnb;
    if (!storedMetaRaw && legMeta) storageSet(ROTATION_STORAGE_KEY, legMeta).catch(() => {});
    if (onboardingRaw === undefined && legOnb !== undefined) {
      storageSet(ONBOARDING_STORAGE_KEY, legOnb).catch(() => {});
    }
    if (storedMeta && typeof storedMeta === "object") {
      rotationMeta = { ...rotationMeta, ...storedMeta };
    }

    await restoreOrInitRotationOnBoot(false);

    ambientController = initAmbientController({ autoStart: false });
    particleClock = initParticleClock();
    contextMenu = createContextMenu();

    document.documentElement.classList.remove("is-boot-reveal");
    if (state.config.settings.bootOptDeferCanvas) {
      isBootDeferred = true;
    }

    colorSchemeQuery.addEventListener("change", async (e) => {
      state.systemIsDark = e.matches;
      if (state.config?.settings.themeMode === "system") {
        if (state.config.settings.rotationTrigger !== "off") {
          await advanceThemeRotation(true);
        }
        applyThemeSmoothly();
      }
    });

    document.addEventListener("visibilitychange", async () => {
      const bgVideo = document.getElementById("bg-wallpaper-video");
      if (bgVideo && !bgVideo.classList.contains("hidden") && bgVideo.getAttribute("src")) {
        if (document.hidden) bgVideo.pause();
        else bgVideo.play().catch(() => {});
      }
      if (!document.hidden && state.config?.settings.rotationTrigger === "timer") {
        const intervalMs = Math.max(5, state.config.settings.rotationIntervalSec || 60) * 1000;
        if (Date.now() - (rotationMeta.lastSwitchTs || 0) >= intervalMs && !modalController?.isPaletteStudioOpen()) {
          await advanceThemeRotation(true);
          applyThemeSmoothly();
        }
        scheduleRotationTimer();
      }
    });

    modalController = createModalController({
      getConfig: () => state.config,
      getSystemIsDark: () => state.systemIsDark,
      getRuntimeOverride: () => state.runtimeThemeOverride,
      onToast: (msg) => showToast(msg),
      onPreviewThemeChanged: () => {
        ambientController?.refreshThemeColors();
        particleClock?.refreshTheme();
      },
      onPreviewGridOpacity: (val) => {
        ambientController?.setVisualStyles({ gridOpacity: val });
      },
      onPreviewCardTilt: (flag, strength) => {
        ambientController?.setCardTilt(flag, strength);
      },
      onSaveLink: async (wsId, origGroupId, linkId, targetGroupId, linkData) => {
        const ws = state.config.workspaces.find((w) => w.id === wsId) || getActiveWorkspace(state.config);
        const targetGroup = ws?.groups.find((g) => g.id === targetGroupId);
        if (!targetGroup) return;

        if (linkId && origGroupId) {
          const origGroup = ws.groups.find((g) => g.id === origGroupId);
          if (origGroup && origGroup.id === targetGroup.id) {
            const idx = origGroup.links.findIndex((l) => l.id === linkId);
            if (idx >= 0) origGroup.links[idx] = linkData;
          } else if (origGroup) {
            origGroup.links = origGroup.links.filter((l) => l.id !== linkId);
            targetGroup.links.push(linkData);
          }
        } else {
          targetGroup.links.push(linkData);
        }
        await persistAndRender();
      },
      onSaveGroup: async (wsId, groupId, groupData) => {
        const ws = state.config.workspaces.find((w) => w.id === wsId) || getActiveWorkspace(state.config);
        if (!ws) return;
        if (groupId) {
          const existing = ws.groups.find((g) => g.id === groupId);
          if (existing) {
            existing.title = groupData.title;
            existing.icon = groupData.icon;
            existing.accent = groupData.accent;
            existing.spanCols = groupData.spanCols || 1;
            existing.spanRows = groupData.spanRows || 1;
          }
        } else {
          ws.groups.push({
            id: makeId("grp"),
            title: groupData.title,
            icon: groupData.icon,
            accent: groupData.accent,
            spanCols: groupData.spanCols || 1,
            spanRows: groupData.spanRows || 1,
            links: []
          });
        }
        await persistAndRender();
      },
      onSaveWorkspace: async (wsId, name) => {
        if (wsId) {
          const existing = state.config.workspaces.find((w) => w.id === wsId);
          if (existing) existing.name = name;
          await persistAndRender();
        } else {
          const newWs = {
            id: makeId("ws"),
            name,
            scratchpad: "",
            groups: []
          };
          state.config.workspaces.push(newWs);
          await persistAndRender();
          await switchWorkspaceWithCamera(newWs.id);
        }
      },
      onUpdateSettings: async (partial) => {
        const keys = Object.keys(partial);
        if (keys.length > 0 && keys.every((k) => k === "searchEngine" || k === "customSearchUrl")) {
          state.config.settings = { ...state.config.settings, ...partial };
          state.config = await saveConfig(state.config);
          updateSearchEngineLabel();
          return;
        }
        const bgKeys = new Set(["bgImageOpacity", "bgImageDim", "bgImageBlur", "bgImageFit"]);
        if (keys.length > 0 && keys.every((k) => bgKeys.has(k))) {
          state.config.settings = { ...state.config.settings, ...partial };
          state.config = await saveConfig(state.config);
          renderWallpaper(state.config.settings, state.localWallpaperUrl);
          return;
        }
        const tiltKeys = new Set(["cardTiltEnabled", "cardTiltStrength"]);
        if (keys.length > 0 && keys.every((k) => tiltKeys.has(k))) {
          state.config.settings = { ...state.config.settings, ...partial };
          state.config = await saveConfig(state.config);
          ambientController?.setCardTilt(
            state.config.settings.cardTiltEnabled,
            state.config.settings.cardTiltStrength
          );
          return;
        }

        const prevTrig = state.config.settings.rotationTrigger;
        const prevSrc = state.config.settings.rotationSource;
        const prevMode = state.config.settings.themeMode;
        const prevTone = state.config.settings.genTone;

        state.config.settings = { ...state.config.settings, ...partial };
        const cur = state.config.settings;

        if (cur.rotationTrigger === "off") {
          state.runtimeThemeOverride = null;
        } else if (
          cur.rotationTrigger !== prevTrig ||
          cur.rotationSource !== prevSrc ||
          cur.themeMode !== prevMode ||
          cur.genTone !== prevTone
        ) {
          await advanceThemeRotation(true);
        }

        await persistAndRender();
      },
      onGenerateThemeNow: async () => {
        await advanceThemeRotation(true);
        applyThemeSmoothly();
        scheduleRotationTimer();
      },
      onSaveEphemeralPalette: async () => {
        const pal = state.runtimeThemeOverride?.palette;
        if (!pal) return;
        const t = getT(state.config.settings.locale);
        const count = (state.config.customThemes || []).length + 1;
        const savedName = `Generated #${count}`;
        const savedObj = {
          id: makeId("theme"),
          name: savedName,
          role: pal.baseTone === "light" ? "light" : "dark",
          bgBase: pal.bgBase,
          surface: pal.surface,
          textPrimary: pal.textPrimary,
          accentPrimary: pal.accentPrimary,
          accentSecondary: pal.accentSecondary,
          seedColor: pal.seedColor || pal.accentPrimary,
          baseTone: pal.baseTone || "dark"
        };
        state.config.customThemes = [...(state.config.customThemes || []), savedObj];
        await persistAndRender();
        showToast(t.toastPaletteSaved(savedName));
      },
      onReturnToWizard: () => {
        wizardController?.resume(2);
      },
      onSaveCustomPalette: async (existingId, paletteData) => {
        state.config.customThemes = state.config.customThemes || [];
        if (existingId) {
          const idx = state.config.customThemes.findIndex((c) => c.id === existingId);
          if (idx >= 0) state.config.customThemes[idx] = paletteData;
          else state.config.customThemes.push(paletteData);
        } else {
          state.config.customThemes.push(paletteData);
        }
        state.config.settings.rotationTrigger = "off";
        state.runtimeThemeOverride = null;
        if (state.config.settings.themeMode === "system") {
          if (paletteData.role === "dark") state.config.settings.darkThemeId = paletteData.id;
          else if (paletteData.role === "light") state.config.settings.lightThemeId = paletteData.id;
          else if (state.systemIsDark) state.config.settings.darkThemeId = paletteData.id;
          else state.config.settings.lightThemeId = paletteData.id;
        } else {
          state.config.settings.theme = paletteData.id;
        }
        await persistAndRender();
      },
      onDeleteCustomPalette: async (paletteId) => {
        state.config.customThemes = (state.config.customThemes || []).filter((c) => c.id !== paletteId);
        if (state.config.settings.theme === paletteId) state.config.settings.theme = "obsidian-aurora";
        if (state.config.settings.darkThemeId === paletteId) state.config.settings.darkThemeId = "obsidian-aurora";
        if (state.config.settings.lightThemeId === paletteId) state.config.settings.lightThemeId = "paper-light";
        await persistAndRender();
      },
      onExportConfig: () => {
        const t = getT(state.config.settings.locale);
        exportConfigAsJson(state.config);
        showToast(t.toastConfigExported);
      },
      onTriggerImport: () => {
        document.getElementById("config-file-input").click();
      },
      onReplaceConfig: async (newCfg) => {
        state.config = await saveConfig(newCfg);
        await restoreOrInitRotationOnBoot();
        renderAll();
        const t = getT(state.config.settings.locale);
        const totalGroups = state.config.workspaces.reduce((acc, w) => acc + w.groups.length, 0);
        const totalLinks = state.config.workspaces.reduce(
          (acc, w) => acc + w.groups.reduce((gAcc, g) => gAcc + g.links.length, 0),
          0
        );
        showToast(t.toastConfigImported(totalGroups, totalLinks));
      },
      onToggleWorkspaceCard: async (wsId, field, value) => {
        const ws = state.config.workspaces.find((w) => w.id === wsId);
        if (!ws || (field !== "showScratchpad" && field !== "showCalculator")) return;
        ws[field] = Boolean(value);
        await persistAndRender();
      },
      onTriggerBgUpload: () => {
        document.getElementById("bg-file-input")?.click();
      },
      onSetBgUrl: async (url) => {
        state.config.settings.bgImageSource = "url";
        state.config.settings.bgMediaType = "image";
        state.config.settings.bgImageUrl = url;
        state.config = await saveConfig(state.config);
        renderWallpaper(state.config.settings, state.localWallpaperUrl);
        showToast(getT(state.config.settings.locale).toastBgSaved);
      },
      onRemoveBg: async () => {
        state.config.settings.bgImageSource = "none";
        state.config.settings.bgMediaType = "image";
        state.config.settings.bgImageUrl = "";
        setLocalWallpaperBlob(null);
        clearWallpaperPoster();
        await clearWallpaperBlob();
        state.config = await saveConfig(state.config);
        renderWallpaper(state.config.settings, "");
        showToast(getT(state.config.settings.locale).toastBgRemoved);
      },
      onOpenWizard: () => {
        wizardController?.open(false);
      },
      onToggleWallpaperPoster: async (enabledFlag) => {
        state.config.settings.bootOptWallpaperPoster = Boolean(enabledFlag);
        if (!enabledFlag) {
          clearWallpaperPoster();
          document.documentElement.style.removeProperty("--bg-boot-poster");
        } else if (state.config.settings.bgImageSource === "local") {
          const blob = await loadWallpaperBlob();
          if (blob) {
            const poster = await createWallpaperPoster(blob, state.config.settings.bgMediaType);
            if (poster) {
              saveWallpaperPoster(poster);
              document.documentElement.style.setProperty("--bg-boot-poster", `url("${poster}")`);
            }
          }
        }
        await persistAndRender();
      },
      onResetDefault: async () => {
        state.config = await resetConfigToDefault();
        state.runtimeThemeOverride = null;
        renderAll();
        const t = getT(state.config.settings.locale);
        showToast(t.toastConfigReset);
      }
    });

    wizardController = createWizardController({
      getConfig: () => state.config,
      getSystemIsDark: () => state.systemIsDark,
      getCorePosition: () => ambientController?.getCorePosition(),
      onToast: (msg) => showToast(msg),
      onWizardOrbit: (active, getRectFn) => {
        ambientController?.setWizardOrbit(active, getRectFn);
      },
      onOpenPaletteStudio: () => {
        modalController.openPaletteModal(state.config, null, { returnToWizard: true });
      },
      onTriggerBgUpload: () => {
        document.getElementById("bg-file-input")?.click();
      },
      onSetBgUrl: async (url) => {
        state.config.settings.bgImageSource = "url";
        state.config.settings.bgMediaType = "image";
        state.config.settings.bgImageUrl = url;
        state.config = await saveConfig(state.config);
        renderWallpaper(state.config.settings, state.localWallpaperUrl);
        showToast(getT(state.config.settings.locale).toastBgSaved);
      },
      onRemoveBg: async () => {
        state.config.settings.bgImageSource = "none";
        state.config.settings.bgMediaType = "image";
        state.config.settings.bgImageUrl = "";
        setLocalWallpaperBlob(null);
        clearWallpaperPoster();
        await clearWallpaperBlob();
        state.config = await saveConfig(state.config);
        renderWallpaper(state.config.settings, "");
        showToast(getT(state.config.settings.locale).toastBgRemoved);
      },
      onGenerateThemeNow: async () => {
        await advanceThemeRotation(true);
        applyThemeSmoothly();
        scheduleRotationTimer();
      },
      onPatchSettings: async (partial) => {
        const keys = Object.keys(partial);
        if (keys.length > 0 && keys.every((k) => k === "searchEngine" || k === "customSearchUrl")) {
          state.config.settings = { ...state.config.settings, ...partial };
          state.config = await saveConfig(state.config);
          updateSearchEngineLabel();
          return;
        }

        const prevTrig = state.config.settings.rotationTrigger;
        const prevSrc = state.config.settings.rotationSource;
        const prevMode = state.config.settings.themeMode;
        const prevTone = state.config.settings.genTone;

        state.config.settings = { ...state.config.settings, ...partial };
        const cur = state.config.settings;
        if (cur.rotationTrigger === "off") {
          state.runtimeThemeOverride = null;
        } else if (
          cur.rotationTrigger !== prevTrig ||
          cur.rotationSource !== prevSrc ||
          cur.themeMode !== prevMode ||
          cur.genTone !== prevTone
        ) {
          await advanceThemeRotation(true);
        }
        await persistAndRender();
      },
      onToggleWsCard: async (wsId, field, value) => {
        const ws = state.config.workspaces.find((w) => w.id === wsId);
        if (!ws || (field !== "showScratchpad" && field !== "showCalculator")) return;
        ws[field] = Boolean(value);
        await persistAndRender();
      },
      onApplyDefaultsOnly: async () => {
        state.config.settings = {
          ...cloneConfig(DEFAULT_SETTINGS),
          activeWorkspaceId: state.config.settings.activeWorkspaceId
        };
        await advanceThemeRotation(true);
        await persistAndRender();
      },
      onComplete: async () => {
        await storageSet(ONBOARDING_STORAGE_KEY, true);
      }
    });

    const omniWrapper = document.getElementById("omni-wrapper");
    const omniForm = document.getElementById("omni-search-form");
    const omniInput = document.getElementById("omni-input");
    const omniClear = document.getElementById("omni-clear-btn");
    const omniEngineBtn = document.getElementById("omni-engine-btn");

    omniInput.addEventListener("input", () => {
      state.searchQuery = omniInput.value;
      omniClear.classList.toggle("hidden", !state.searchQuery);
      updateSuggestions(true);
    });

    omniInput.addEventListener("focus", () => {
      if (state.searchQuery.trim()) {
        updateSuggestions(false);
      }
    });

    let forceWebSearchOnSubmit = false;
    omniInput.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" && state.suggestions.length > 0) {
        e.preventDefault();
        state.selectedSuggestionIdx = (state.selectedSuggestionIdx + 1) % state.suggestions.length;
        renderSearchSuggestions(state.suggestions, state.selectedSuggestionIdx, state.config.settings);
      } else if (e.key === "ArrowUp" && state.suggestions.length > 0) {
        e.preventDefault();
        state.selectedSuggestionIdx =
          (state.selectedSuggestionIdx - 1 + state.suggestions.length) % state.suggestions.length;
        renderSearchSuggestions(state.suggestions, state.selectedSuggestionIdx, state.config.settings);
      } else if (e.key === "Enter") {
        forceWebSearchOnSubmit = e.shiftKey;
      }
    });

    document.addEventListener("pointerdown", (e) => {
      if (!omniWrapper.contains(e.target)) {
        renderSearchSuggestions([], 0, state.config.settings);
      }
    });

    omniClear.addEventListener("click", () => {
      state.searchQuery = "";
      omniInput.value = "";
      omniClear.classList.add("hidden");
      updateSuggestions(true);
      omniInput.focus();
    });

    omniEngineBtn.addEventListener("click", async () => {
      const idx = SEARCH_ENGINES.findIndex((e) => e.id === state.config.settings.searchEngine);
      const next = SEARCH_ENGINES[(idx + 1) % SEARCH_ENGINES.length];
      state.config.settings.searchEngine = next.id;
      state.config = await saveConfig(state.config);
      updateSearchEngineLabel();
    });

    omniForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const q = omniInput.value.trim();
      if (!q) return;

      const selected = !forceWebSearchOnSubmit && state.suggestions[state.selectedSuggestionIdx];
      forceWebSearchOnSubmit = false;

      if (selected) {
        const url = selected.link.url;
        if (state.config.settings.openInNewTab) {
          window.open(url, "_blank", "noopener,noreferrer");
        } else {
          window.location.assign(url);
        }
        return;
      }

      const eng = getCurrentSearchEngine();
      if (eng.id === "system") {
        const handled = await executeBrowserSearch(q, state.config.settings.openInNewTab);
        if (handled) return;
        window.location.assign(`https://duckduckgo.com/?q=${encodeURIComponent(q)}`);
        return;
      }
      const searchUrl = eng.url.replace("{q}", encodeURIComponent(q));
      if (state.config.settings.openInNewTab) {
        window.open(searchUrl, "_blank", "noopener,noreferrer");
      } else {
        window.location.assign(searchUrl);
      }
    });

    document.getElementById("fab-settings").addEventListener("click", (e) => {
      if (e.detail > 0) e.currentTarget.blur();
      state.editMode = !state.editMode;
      renderAll();
    });

    document.getElementById("btn-open-appearance").addEventListener("click", () => {
      modalController.openSettingsModal(state.config);
    });

    document.getElementById("btn-export-config").addEventListener("click", () => {
      const t = getT(state.config.settings.locale);
      exportConfigAsJson(state.config);
      showToast(t.toastConfigExported);
    });

    document.getElementById("btn-import-config").addEventListener("click", () => {
      document.getElementById("config-file-input").click();
    });

    document.getElementById("btn-open-json").addEventListener("click", () => {
      modalController.openJsonModal(state.config);
    });

    const fileInput = document.getElementById("config-file-input");
    fileInput.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      fileInput.value = "";
      if (!file) return;
      await importConfigText(await file.text());
    });

    const bgFileInput = document.getElementById("bg-file-input");
    bgFileInput?.addEventListener("change", async () => {
      const file = bgFileInput.files?.[0];
      bgFileInput.value = "";
      if (!file) return;
      const t = getT(state.config.settings.locale);
      try {
        const { blob, mediaType } = await prepareWallpaperFile(file);
        if (state.config.settings.bootOptWallpaperPoster) {
          const posterUrl = await createWallpaperPoster(blob, mediaType);
          saveWallpaperPoster(posterUrl);
          if (posterUrl) {
            document.documentElement.style.setProperty("--bg-boot-poster", `url("${posterUrl}")`);
          }
        } else {
          clearWallpaperPoster();
        }
        await saveWallpaperBlob(blob);
        setLocalWallpaperBlob(blob);
        state.config.settings.bgImageSource = "local";
        state.config.settings.bgMediaType = mediaType;
        state.config = await saveConfig(state.config);
        renderWallpaper(state.config.settings, state.localWallpaperUrl);
        showToast(t.toastBgSaved);
        if (wizardController?.isOpen()) {
          wizardController.refresh();
        } else if (modalController.isModalOpen()) {
          modalController.openSettingsModal(state.config);
        }
      } catch (err) {
        const msg = err?.message;
        if (msg === "FileTooLarge") showToast(t.toastBgTooLarge);
        else if (msg === "VideoUnsupported") showToast(t.toastBgVideoUnsupported);
        else showToast(t.toastBgError);
      }
    });

    const dropOverlay = document.getElementById("drop-config-overlay");
    let dragDepth = 0;

    window.addEventListener("dragenter", (e) => {
      if (e.dataTransfer?.types?.includes("Files")) {
        dragDepth += 1;
        dropOverlay.classList.remove("hidden");
      }
    });
    window.addEventListener("dragleave", () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) dropOverlay.classList.add("hidden");
    });
    window.addEventListener("dragover", (e) => {
      if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
    });
    window.addEventListener("drop", async (e) => {
      if (!e.dataTransfer?.files?.length) return;
      e.preventDefault();
      dragDepth = 0;
      dropOverlay.classList.add("hidden");
      const file = e.dataTransfer.files[0];
      if (file && (file.name.endsWith(".json") || file.type.includes("json"))) {
        await importConfigText(await file.text());
      }
    });

    // Reposition spatial panes cleanly on window resize
    let wsResizeTimer = null;
    window.addEventListener("resize", () => {
      clearTimeout(wsResizeTimer);
      wsResizeTimer = setTimeout(() => {
        if (!state.config) return;
        const { vpW, vpH, stepX, stepY } = getWorkspacePitch();
        document.querySelectorAll(".workspace-pane").forEach((pane) => {
          const col = Number(pane.dataset.col || 0);
          const row = Number(pane.dataset.row || 0);
          pane.style.width = `${vpW}px`;
          pane.style.height = `${vpH}px`;
          pane.style.left = `${col * stepX}px`;
          pane.style.top = `${row * stepY}px`;
        });
        updateHudTopOffset(state.config.settings);
        updateWorkspaceDockActive(state.config);
        snapCameraToActiveWorkspace();
        syncAllStageLayouts(state.config.settings, { activeOnly: true });
        syncAllScratchpadHeights();
        syncAllCardsScrollRails();
        ambientController?.refreshCardLayout();
      }, 100);
    });

    // Global keyboard shortcuts + Alt+1..9 workspace jump
    window.addEventListener("keydown", (e) => {
      const active = document.activeElement;
      const isTyping =
        active &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.tagName === "SELECT" ||
          active.isContentEditable);

      if (e.key === "Escape") {
        if (closeAllCustomSelects(true)) {
          return;
        }
        if (contextMenu?.isOpen()) {
          contextMenu.close();
        } else if (wizardController?.isOpen()) {
          wizardController.close();
        } else if (modalController.isModalOpen()) {
          modalController.closeModal();
        } else if (document.getElementById("omni-suggestions")?.classList.contains("is-open")) {
          renderSearchSuggestions([], 0, state.config.settings);
        } else if (state.searchQuery) {
          state.searchQuery = "";
          omniInput.value = "";
          omniClear.classList.add("hidden");
        } else if (state.editMode) {
          state.editMode = false;
          renderAll();
        }
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-9]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        const target = state.config.workspaces[idx];
        if (target) {
          e.preventDefault();
          switchWorkspaceWithCamera(target.id);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        omniInput.focus();
        omniInput.select();
        return;
      }

      if (isTyping || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      if (
        e.key === "/" &&
        state.config.settings.showSearch &&
        !modalController.isModalOpen() &&
        !wizardController?.isOpen()
      ) {
        e.preventDefault();
        omniInput.focus();
      } else if (
        e.key.toLowerCase() === "e" &&
        !modalController.isModalOpen() &&
        !wizardController?.isOpen()
      ) {
        e.preventDefault();
        state.editMode = !state.editMode;
        renderAll();
      }
    });

    // Tactile grid shockwaves on mouse click
    window.addEventListener(
      "pointerdown",
      (e) => {
        if (e.button !== 0 || !state.config) return;
        const s = state.config.settings;
        if (s.clickShockMode && s.clickShockMode !== "off") {
          ambientController?.triggerShock(e.clientX, e.clientY, s.clickShockMode, s.clickShockStrength);
        }
      },
      { passive: true }
    );

    // Tactile grid shockwaves on keyboard typing
    let lastKeyShockTs = 0;
    window.addEventListener(
      "keydown",
      (e) => {
        if (!state.config) return;
        if (["Shift", "Control", "Alt", "Meta", "CapsLock", "Tab", "Escape"].includes(e.key)) return;
        const now = performance.now();
        if (now - lastKeyShockTs < 35) return;
        lastKeyShockTs = now;

        const s = state.config.settings;
        if (!s.typeShockMode || s.typeShockMode === "off") return;

        let ox;
        let oy;
        const active = document.activeElement;
        if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) {
          const rect = active.getBoundingClientRect();
          const len = String(active.value || "").length;
          ox = Math.min(rect.right - 24, rect.left + 28 + len * 7.5);
          oy = rect.top + rect.height * 0.5;
        } else {
          const pos = ambientController?.getCorePosition();
          ox = pos ? pos.x : window.innerWidth * 0.5;
          oy = pos ? pos.y : window.innerHeight * 0.5;
        }
        ambientController?.triggerShock(ox, oy, s.typeShockMode, s.typeShockStrength);
      },
      { passive: true }
    );

    // Thematic Right-Click Context Menu for all elements (links, groups, scratchpad, workspaces, clock, search, background)
    window.addEventListener("contextmenu", (e) => {
      if (!state.config) return;
      if (e.target.closest(".modal-card input, .modal-card textarea, .modal-card select")) {
        return;
      }
      e.preventDefault();
      if (modalController.isModalOpen()) {
        contextMenu.close();
        return;
      }

      const t = getT(state.config.settings.locale);
      const s = state.config.settings;
      const wsPillEl = e.target.closest(".ws-pill");
      const scratchEl = e.target.closest(".scratchpad-card");
      const calcEl = e.target.closest(".calculator-card");
      const tileEl = e.target.closest(".link-tile");
      const cardEl = e.target.closest(".group-card:not(.scratchpad-card):not(.calculator-card)");
      const clockEl = e.target.closest(".clock-block");
      const searchEl = e.target.closest(".omni-wrapper");

      if (wsPillEl) {
        const wsId = wsPillEl.dataset.wsId;
        const idx = state.config.workspaces.findIndex((w) => w.id === wsId);
        const ws = state.config.workspaces[idx];
        if (!ws) return;

        const items = [
          {
            icon: "edit",
            label: t.ctxRenameWorkspace,
            onClick: () => modalController.openWorkspaceModal(state.config, ws.id)
          },
          {
            icon: "plus",
            label: t.ctxNewWorkspace,
            onClick: () => modalController.openWorkspaceModal(state.config, null)
          }
        ];
        if (idx > 0) {
          items.push({
            icon: "arrow-left",
            label: t.ctxMoveLeft,
            onClick: async () => {
              const [m] = state.config.workspaces.splice(idx, 1);
              state.config.workspaces.splice(idx - 1, 0, m);
              await persistAndRender();
            }
          });
        }
        if (idx < state.config.workspaces.length - 1) {
          items.push({
            icon: "arrow-right",
            label: t.ctxMoveRight,
            onClick: async () => {
              const [m] = state.config.workspaces.splice(idx, 1);
              state.config.workspaces.splice(idx + 1, 0, m);
              await persistAndRender();
            }
          });
        }
        if (state.config.workspaces.length > 1) {
          items.push(
            { type: "sep" },
            {
              icon: "trash",
              danger: true,
              label: t.ctxDeleteWorkspace,
              onClick: async () => {
                if (!window.confirm(t.confirmDeleteWorkspace(ws.name))) return;
                state.config.workspaces.splice(idx, 1);
                if (state.config.settings.activeWorkspaceId === ws.id) {
                  state.config.settings.activeWorkspaceId = state.config.workspaces[0].id;
                }
                await persistAndRender();
              }
            }
          );
        }
        contextMenu.open(e.clientX, e.clientY, items);
        return;
      }

      if (scratchEl) {
        const wsId = scratchEl.dataset.wsId;
        const ws = state.config.workspaces.find((w) => w.id === wsId);
        const ta = scratchEl.querySelector(".scratchpad-textarea");
        if (!ws || !ta) return;

        const scratchItems = [
          {
            icon: "copy",
            label: t.btnCopyNote,
            onClick: async () => {
              await navigator.clipboard.writeText(ta.value);
              showToast(t.toastNoteCopied);
            }
          },
          {
            icon: "paste",
            label: t.btnPasteNote,
            onClick: async () => {
              try {
                const clip = await navigator.clipboard.readText();
                ta.value += clip;
                ws.scratchpad = ta.value;
                await saveConfig(state.config);
              } catch {
                showToast(t.toastPasteFallback);
              }
            }
          },
          { type: "sep" },
          {
            icon: "trash",
            danger: true,
            label: t.ctxClearNote,
            onClick: async () => {
              ta.value = "";
              ws.scratchpad = "";
              await saveConfig(state.config);
            }
          },
          {
            icon: "eye-off",
            label: t.ctxHideNote,
            onClick: async () => {
              ws.showScratchpad = false;
              await persistAndRender();
            }
          }
        ];
        const visItems = getOrderedWorkspaceCards(ws, true, ws.showCalculator !== false);
        const padVisIdx = visItems.findIndex((x) => x.type === "scratchpad");
        if (padVisIdx > 0) {
          scratchItems.splice(scratchItems.length - 1, 0, {
            icon: "arrow-left",
            label: t.ctxMoveEarlier,
            onClick: () => reorderWorkspaceCard(ws.id, padVisIdx, padVisIdx - 1)
          });
        }
        if (padVisIdx >= 0 && padVisIdx < visItems.length - 1) {
          scratchItems.splice(scratchItems.length - 1, 0, {
            icon: "arrow-right",
            label: t.ctxMoveLater,
            onClick: () => reorderWorkspaceCard(ws.id, padVisIdx, padVisIdx + 1)
          });
        }
        if ((ws.scratchpadCols || 1) !== 1 || (ws.scratchpadRows || 1) !== 1) {
          scratchItems.splice(scratchItems.length - 1, 0, {
            icon: "sliders",
            label: t.ctxResetCardSize,
            onClick: async () => {
              ws.scratchpadCols = 1;
              ws.scratchpadRows = 1;
              await persistAndRender();
            }
          });
        }
        contextMenu.open(e.clientX, e.clientY, scratchItems);
        return;
      }

      if (calcEl) {
        const wsId = calcEl.dataset.wsId;
        const ws = state.config.workspaces.find((w) => w.id === wsId);
        if (!ws) return;

        const visItems = getOrderedWorkspaceCards(ws, ws.showScratchpad !== false, true);
        const calcVisIdx = visItems.findIndex((x) => x.type === "calculator");
        const calcItems = [
          {
            icon: "trash",
            danger: true,
            label: t.ctxClearCalc,
            onClick: async () => {
              ws.calcExpression = "";
              ws.calcHistory = [];
              await persistAndRender();
            }
          },
          {
            icon: "eye-off",
            label: t.ctxHideCalc,
            onClick: async () => {
              ws.showCalculator = false;
              await persistAndRender();
            }
          }
        ];
        if (calcVisIdx > 0) {
          calcItems.splice(1, 0, {
            icon: "arrow-left",
            label: t.ctxMoveEarlier,
            onClick: () => reorderWorkspaceCard(ws.id, calcVisIdx, calcVisIdx - 1)
          });
        }
        if (calcVisIdx >= 0 && calcVisIdx < visItems.length - 1) {
          calcItems.splice(1, 0, {
            icon: "arrow-right",
            label: t.ctxMoveLater,
            onClick: () => reorderWorkspaceCard(ws.id, calcVisIdx, calcVisIdx + 1)
          });
        }
        if ((ws.calcCols || 1) !== 1 || (ws.calcRows || 1) !== 1) {
          calcItems.splice(1, 0, {
            icon: "sliders",
            label: t.ctxResetCardSize,
            onClick: async () => {
              ws.calcCols = 1;
              ws.calcRows = 1;
              await persistAndRender();
            }
          });
        }
        contextMenu.open(e.clientX, e.clientY, calcItems);
        return;
      }

      if (tileEl && cardEl) {
        const wsId = cardEl.dataset.wsId;
        const ws = state.config.workspaces.find((w) => w.id === wsId) || getActiveWorkspace(state.config);
        const group = ws?.groups.find((g) => g.id === cardEl.dataset.groupId);
        const link = group?.links.find((l) => l.id === tileEl.dataset.linkId);
        if (!group || !link) return;

        contextMenu.open(e.clientX, e.clientY, [
          {
            icon: "external",
            label: t.ctxOpenNewTab,
            onClick: () => window.open(link.url, "_blank", "noopener,noreferrer")
          },
          {
            icon: "copy",
            label: t.ctxCopyUrl,
            onClick: async () => {
              await navigator.clipboard.writeText(link.url);
              showToast(t.toastUrlCopied);
            }
          },
          { type: "sep" },
          {
            icon: "edit",
            label: t.ctxEditLink,
            onClick: () => modalController.openLinkModal(state.config, group.id, link.id, ws.id)
          },
          {
            icon: "plus",
            label: t.ctxDuplicateLink,
            onClick: async () => {
              const copy = { ...link, id: makeId("link"), title: `${link.title} (2)` };
              const idx = group.links.findIndex((l) => l.id === link.id);
              group.links.splice(idx + 1, 0, copy);
              await persistAndRender();
              showToast(t.toastDuplicated(link.title));
            }
          },
          { type: "sep" },
          {
            icon: "trash",
            danger: true,
            label: t.ctxDeleteLink,
            onClick: async () => {
              const idx = group.links.findIndex((l) => l.id === link.id);
              if (idx < 0) return;
              const prevSnapshot = cloneConfig(state.config);
              group.links.splice(idx, 1);
              await persistAndRender(prevSnapshot);
              showToast(t.toastLinkDeleted(link.title), async () => {
                state.config = prevSnapshot;
                await persistAndRender();
              });
            }
          }
        ]);
        return;
      }

      if (cardEl) {
        const wsId = cardEl.dataset.wsId;
        const ws = state.config.workspaces.find((w) => w.id === wsId) || getActiveWorkspace(state.config);
        const idx = ws?.groups.findIndex((g) => g.id === cardEl.dataset.groupId) ?? -1;
        const group = ws?.groups[idx];
        if (!group) return;

        const items = [
          {
            icon: "plus",
            label: t.ctxAddLinkHere,
            onClick: () => modalController.openLinkModal(state.config, group.id, null, ws.id)
          },
          {
            icon: "edit",
            label: t.ctxEditGroup,
            onClick: () => modalController.openGroupModal(state.config, group.id, ws.id)
          }
        ];
        if ((group.spanCols || 1) !== 1 || (group.spanRows || 1) !== 1) {
          items.push({
            icon: "sliders",
            label: t.ctxResetCardSize,
            onClick: async () => {
              group.spanCols = 1;
              group.spanRows = 1;
              await persistAndRender();
            }
          });
        }
        const visCards = getOrderedWorkspaceCards(ws, ws.showScratchpad !== false, ws.showCalculator !== false);
        const visIdx = visCards.findIndex((x) => x.type === "group" && x.group.id === group.id);
        if (visIdx > 0) {
          items.push({
            icon: "arrow-left",
            label: t.ctxMoveEarlier,
            onClick: () => reorderWorkspaceCard(ws.id, visIdx, visIdx - 1)
          });
        }
        if (visIdx >= 0 && visIdx < visCards.length - 1) {
          items.push({
            icon: "arrow-right",
            label: t.ctxMoveLater,
            onClick: () => reorderWorkspaceCard(ws.id, visIdx, visIdx + 1)
          });
        }
        items.push(
          { type: "sep" },
          {
            icon: "trash",
            danger: true,
            label: t.ctxDeleteGroup,
            onClick: async () => {
              if (group.links.length > 0 && !window.confirm(t.confirmDeleteGroup(group.title, group.links.length))) {
                return;
              }
              const prevSnapshot = cloneConfig(state.config);
              ws.groups.splice(idx, 1);
              await persistAndRender(prevSnapshot);
              showToast(t.toastGroupDeleted(group.title), async () => {
                state.config = prevSnapshot;
                await persistAndRender();
              });
            }
          }
        );
        contextMenu.open(e.clientX, e.clientY, items);
        return;
      }

      if (clockEl) {
        contextMenu.open(e.clientX, e.clientY, [
          {
            icon: "sliders",
            label: s.showSeconds ? t.ctxHideSeconds : t.ctxShowSeconds,
            onClick: async () => {
              s.showSeconds = !s.showSeconds;
              await persistAndRender();
            }
          },
          {
            icon: "eye-off",
            label: t.ctxHideClock,
            onClick: async () => {
              s.showClock = false;
              await persistAndRender();
            }
          },
          { type: "sep" },
          {
            icon: "settings",
            label: t.ctxSettings,
            onClick: () => modalController.openSettingsModal(state.config)
          }
        ]);
        return;
      }

      if (searchEl) {
        const curEng = getCurrentSearchEngine();
        const engLabel = curEng.id === "system" ? t.searchEngineSystemName : curEng.name;
        contextMenu.open(e.clientX, e.clientY, [
          {
            icon: "search",
            label: t.ctxSwitchEngine(engLabel),
            onClick: async () => {
              const idx = SEARCH_ENGINES.findIndex((eng) => eng.id === s.searchEngine);
              s.searchEngine = SEARCH_ENGINES[(idx + 1) % SEARCH_ENGINES.length].id;
              state.config = await saveConfig(state.config);
              updateSearchEngineLabel();
            }
          },
          {
            icon: "eye-off",
            label: t.ctxHideSearch,
            onClick: async () => {
              s.showSearch = false;
              await persistAndRender();
            }
          },
          { type: "sep" },
          {
            icon: "settings",
            label: t.ctxSettings,
            onClick: () => modalController.openSettingsModal(state.config)
          }
        ]);
        return;
      }

      const activeWs = getActiveWorkspace(state.config);
      const bgItems = [
        {
          icon: "plus",
          label: t.ctxNewGroup,
          onClick: () => modalController.openGroupModal(state.config, null, activeWs?.id)
        },
        {
          icon: "plus",
          label: t.ctxNewWorkspace,
          onClick: () => modalController.openWorkspaceModal(state.config, null)
        },
        {
          icon: state.editMode ? "check" : "edit",
          label: state.editMode ? t.ctxExitEdit : t.ctxEnterEdit,
          shortcut: "E",
          onClick: () => {
            state.editMode = !state.editMode;
            renderAll();
          }
        },
        {
          icon: "sliders",
          label: t.ctxSettings,
          onClick: () => modalController.openSettingsModal(state.config)
        }
      ];

      const padHidden = activeWs && activeWs.showScratchpad === false;
      const calcHidden = activeWs && activeWs.showCalculator === false;
      if (!s.showClock || !s.showSearch || padHidden || calcHidden) {
        bgItems.push({ type: "sep" });
        if (!s.showClock) {
          bgItems.push({
            icon: "eye",
            label: t.ctxShowClock,
            onClick: async () => {
              s.showClock = true;
              await persistAndRender();
            }
          });
        }
        if (!s.showSearch) {
          bgItems.push({
            icon: "eye",
            label: t.ctxShowSearch,
            onClick: async () => {
              s.showSearch = true;
              await persistAndRender();
            }
          });
        }
        if (padHidden) {
          bgItems.push({
            icon: "note",
            label: t.ctxShowNote,
            onClick: async () => {
              activeWs.showScratchpad = true;
              await persistAndRender();
            }
          });
        }
        if (calcHidden) {
          bgItems.push({
            icon: "sliders",
            label: t.ctxShowCalc,
            onClick: async () => {
              activeWs.showCalculator = true;
              await persistAndRender();
            }
          });
        }
      }

      bgItems.push(
        { type: "sep" },
        {
          icon: "download",
          label: t.ctxExport,
          onClick: () => {
            exportConfigAsJson(state.config);
            showToast(t.toastConfigExported);
          }
        },
        {
          icon: "code",
          label: t.ctxJson,
          onClick: () => modalController.openJsonModal(state.config)
        }
      );

      contextMenu.open(e.clientX, e.clientY, bgItems);
    });

    renderAll();
    ambientController?.renderFrameNow();

    requestAnimationFrame(() => {
      document.documentElement.classList.add("orb-boot-done");
      ambientController?.refreshCardLayout();
      if (isBootDeferred) {
        setTimeout(() => {
          isBootDeferred = false;
          ambientController?.setAnimationsEnabled(state.config.settings.animations);
          scheduleClockTick();
        }, 360);
      }
      if (!onboardingDone) {
        wizardController?.open(true);
      }
    });

    bgBlobPromise
      .then(async (bgBlob) => {
        if (!bgBlob) return;
        setLocalWallpaperBlob(bgBlob);
        if (state.config?.settings?.bgImageSource === "local") {
          renderWallpaper(state.config.settings, state.localWallpaperUrl);
          if (state.config.settings.bootOptWallpaperPoster && !getWallpaperPoster()) {
            const poster = await createWallpaperPoster(bgBlob, state.config.settings.bgMediaType);
            if (poster) {
              saveWallpaperPoster(poster);
              document.documentElement.style.setProperty("--bg-boot-poster", `url("${poster}")`);
            }
          }
        }
      })
      .catch(() => {});
  } catch (err) {
    console.error("[OrbTab] Bootstrap error:", err);
    document.documentElement.classList.add("orb-boot-done");
    showToast(`Init error: ${err?.message || err}`);
  }
}

bootstrap();
