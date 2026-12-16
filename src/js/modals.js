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

import {
  ACCENT_SWATCHES,
  SEARCH_ENGINES,
  applyThemeToDocument,
  exportConfigAsJson,
  getActiveWorkspace,
  getAllThemes,
  makeId,
  normalizeUrl,
  resolveActiveThemeId,
  resolveRotationPool,
  sanitizeHexColor,
  validateAndNormalizeConfig
} from "./config.js";
import { closeAllCustomSelects, createCustomSelect } from "./customSelect.js";
import { getT } from "./i18n.js";
import { GROUP_ICON_NAMES, createGroupIcon, createUiIcon } from "./icons.js";
import { evaluatePalette, generatePaletteFromSeed, inferToneFromHex } from "./palette.js";

export function createModalController(callbacks) {
  const overlay = document.getElementById("modal-overlay");
  const card = document.getElementById("modal-card");
  const titleEl = document.getElementById("modal-title");
  const bodyEl = document.getElementById("modal-body");
  const footerEl = document.getElementById("modal-footer");
  const closeBtn = document.getElementById("modal-close-btn");

  let activeCancelHandler = null;
  let paletteStudioOpen = false;

  function closeModal() {
    closeAllCustomSelects();
    paletteStudioOpen = false;
    if (activeCancelHandler) {
      const fn = activeCancelHandler;
      activeCancelHandler = null;
      fn();
    }
    const bgLayer = document.getElementById("modal-backdrop-layer");
    bgLayer?.classList.add("hidden");
    bgLayer?.classList.remove("is-wizard");
    overlay.classList.add("hidden");
    overlay.classList.remove("is-wizard-overlay", "is-wizard-closing");
    card.classList.remove("is-wide", "is-wizard-card");
    card.style.height = "";
    card.style.transition = "";
    card.onpointermove = null;
    card.onpointerleave = null;
    bodyEl.replaceChildren();
    footerEl.replaceChildren();
  }

  function showModalWithBackdrop() {
    const bgLayer = document.getElementById("modal-backdrop-layer");
    bgLayer?.classList.remove("hidden", "is-wizard");
    overlay.classList.remove("hidden", "is-wizard-overlay", "is-wizard-closing");
    card.classList.remove("is-wizard-card");
    card.style.height = "";
    card.style.transition = "";
    card.onpointermove = null;
    card.onpointerleave = null;
  }

  closeBtn.addEventListener("click", () => {
    if (overlay.classList.contains("is-wizard-overlay")) return;
    closeModal();
  });
  overlay.addEventListener("click", (e) => {
    if (overlay.classList.contains("is-wizard-overlay")) return;
    if (e.target === overlay) {
      closeModal();
    }
  });

  function isModalOpen() {
    return !overlay.classList.contains("hidden");
  }

  function isPaletteStudioOpen() {
    return isModalOpen() && paletteStudioOpen;
  }

  function makeField(labelText, inputEl, hintText = "") {
    const wrap = document.createElement("div");
    wrap.className = "form-field";
    const lbl = document.createElement("label");
    lbl.className = "form-label";
    lbl.textContent = labelText;
    wrap.append(lbl, inputEl);
    if (hintText) {
      const hint = document.createElement("div");
      hint.className = "form-hint";
      hint.textContent = hintText;
      wrap.appendChild(hint);
    }
    return wrap;
  }

  function makeToggle(labelText, checked, onChange) {
    const row = document.createElement("label");
    row.className = "toggle-row";
    const span = document.createElement("span");
    span.textContent = labelText;

    const sw = document.createElement("span");
    sw.className = "toggle-switch";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = Boolean(checked);
    input.addEventListener("change", () => onChange(input.checked));
    const slider = document.createElement("span");
    slider.className = "toggle-slider";

    sw.append(input, slider);
    row.append(span, sw);
    return row;
  }

  function openLinkModal(config, groupId, linkId = null, wsId = null) {
    try {
      paletteStudioOpen = false;
      activeCancelHandler = null;
      const t = getT(config.settings.locale);
      const ws = (wsId && config.workspaces.find((w) => w.id === wsId)) || getActiveWorkspace(config);
      const groups = ws?.groups || [];
      const group = groups.find((g) => g.id === groupId) || groups[0];
      const existing = linkId ? group?.links.find((l) => l.id === linkId) : null;

      card.classList.remove("is-wide");
      titleEl.textContent = existing ? t.editLink : t.addLink;

      const form = document.createElement("form");
      form.className = "modal-form";

      const errBox = document.createElement("div");
      errBox.className = "form-error hidden";

      const titleInput = document.createElement("input");
      titleInput.className = "form-input";
      titleInput.type = "text";
      titleInput.value = existing?.title || "";
      titleInput.placeholder = "GitHub";

      const urlInput = document.createElement("input");
      urlInput.className = "form-input";
      urlInput.type = "text";
      urlInput.value = existing?.url || "";
      urlInput.placeholder = "https://github.com";

      const subInput = document.createElement("input");
      subInput.className = "form-input";
      subInput.type = "text";
      subInput.value = existing?.subtitle || "";
      subInput.placeholder = "Open-source репозитории";

      const groupSelect = createCustomSelect({
        options: groups.map((g) => ({
          value: g.id,
          label: g.title,
          dot: g.accent
        })),
        value: group?.id || ""
      });

      const iconInput = document.createElement("input");
      iconInput.className = "form-input";
      iconInput.type = "text";
      iconInput.value = existing?.icon || "";
      iconInput.placeholder = "★  /  https://example.com/icon.png";

      form.append(
        errBox,
        makeField(t.fieldTitle, titleInput),
        makeField(t.fieldUrl, urlInput),
        makeField(t.fieldSubtitle, subInput),
        makeField(t.fieldGroup, groupSelect),
        makeField(t.fieldIcon, iconInput, t.fieldIconHint)
      );

      const submitSave = () => {
        const cleanTitle = titleInput.value.trim();
        const safeUrl = normalizeUrl(urlInput.value);
        if (!cleanTitle) {
          errBox.textContent = t.errTitleRequired;
          errBox.classList.remove("hidden");
          titleInput.focus();
          return;
        }
        if (!safeUrl) {
          errBox.textContent = t.errUrlInvalid;
          errBox.classList.remove("hidden");
          urlInput.focus();
          return;
        }

        const payload = {
          id: existing?.id || makeId("link"),
          title: cleanTitle,
          url: safeUrl,
          subtitle: subInput.value.trim(),
          icon: iconInput.value.trim()
        };
        callbacks.onSaveLink(ws.id, group?.id, existing?.id || null, groupSelect.value, payload);
        closeModal();
      };

      form.addEventListener("submit", (e) => {
        e.preventDefault();
        submitSave();
      });

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "btn";
      cancelBtn.textContent = t.cancel;
      cancelBtn.addEventListener("click", closeModal);

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "btn btn-primary";
      saveBtn.textContent = t.save;
      saveBtn.addEventListener("click", submitSave);

      bodyEl.replaceChildren(form);
      footerEl.replaceChildren(cancelBtn, saveBtn);
      showModalWithBackdrop();
      setTimeout(() => titleInput.focus(), 20);
    } catch (err) {
      callbacks.onToast(`Modal error: ${err?.message || err}`);
    }
  }

  function openGroupModal(config, groupId = null, wsId = null) {
    paletteStudioOpen = false;
    activeCancelHandler = null;
    const t = getT(config.settings.locale);
    const ws = (wsId && config.workspaces.find((w) => w.id === wsId)) || getActiveWorkspace(config);
    const existing = groupId ? ws?.groups.find((g) => g.id === groupId) : null;

    card.classList.remove("is-wide");
    titleEl.textContent = existing ? t.editGroup : t.addGroupModal;

    const errBox = document.createElement("div");
    errBox.className = "form-error hidden";

    const titleInput = document.createElement("input");
    titleInput.className = "form-input";
    titleInput.type = "text";
    titleInput.value = existing?.title || "";
    titleInput.placeholder = "Разработка и Linux";

    let selectedIcon = existing?.icon || "bookmark";
    const iconGrid = document.createElement("div");
    iconGrid.className = "icon-picker-grid";
    GROUP_ICON_NAMES.forEach((name) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.title = name;
      btn.className = `icon-pick-btn${name === selectedIcon ? " is-active" : ""}`;
      btn.appendChild(createGroupIcon(name, 18));
      btn.addEventListener("click", () => {
        selectedIcon = name;
        iconGrid.querySelectorAll(".icon-pick-btn").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
      });
      iconGrid.appendChild(btn);
    });

    let selectedColor = existing?.accent || ACCENT_SWATCHES[0];
    const swatchGrid = document.createElement("div");
    swatchGrid.className = "swatch-grid";
    const colorNative = document.createElement("input");
    colorNative.type = "color";
    colorNative.value = sanitizeHexColor(selectedColor);
    colorNative.style.width = "34px";
    colorNative.style.height = "28px";
    colorNative.style.border = "none";
    colorNative.style.background = "transparent";
    colorNative.style.cursor = "pointer";

    const syncSwatchActive = () => {
      swatchGrid.querySelectorAll(".swatch-btn").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.color === selectedColor.toLowerCase());
      });
    };

    ACCENT_SWATCHES.forEach((hex) => {
      const sw = document.createElement("button");
      sw.type = "button";
      sw.className = "swatch-btn";
      sw.dataset.color = hex.toLowerCase();
      sw.style.backgroundColor = hex;
      sw.addEventListener("click", () => {
        selectedColor = hex;
        colorNative.value = hex;
        syncSwatchActive();
      });
      swatchGrid.appendChild(sw);
    });

    colorNative.addEventListener("input", () => {
      selectedColor = colorNative.value;
      syncSwatchActive();
    });
    swatchGrid.appendChild(colorNative);
    syncSwatchActive();

    const curCols = existing?.spanCols ?? 1;
    const spanColsSelect = createCustomSelect({
      options: [0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((v) => ({
        value: String(v),
        label: v === 0.5 ? t.spanMiniOption : String(v)
      })),
      value: String(curCols)
    });

    const curRows = existing?.spanRows ?? 1;
    const spanRowsSelect = createCustomSelect({
      options: [0.5, 1, 2, 3, 4, 5, 6].map((v) => ({
        value: String(v),
        label: v === 0.5 ? t.spanMiniOption : String(v)
      })),
      value: String(curRows)
    });

    const spanRow = document.createElement("div");
    spanRow.className = "form-row";
    spanRow.append(
      makeField(t.lblSpanCols, spanColsSelect),
      makeField(t.lblSpanRows, spanRowsSelect)
    );

    const saveGroup = () => {
      const title = titleInput.value.trim();
      if (!title) {
        errBox.textContent = t.errTitleRequired;
        errBox.classList.remove("hidden");
        titleInput.focus();
        return;
      }
      callbacks.onSaveGroup(ws.id, existing?.id || null, {
        title,
        icon: selectedIcon,
        accent: sanitizeHexColor(selectedColor),
        spanCols: Number(spanColsSelect.value) || 1,
        spanRows: Number(spanRowsSelect.value) || 1
      });
      closeModal();
    };

    titleInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        saveGroup();
      }
    });

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn";
    cancelBtn.textContent = t.cancel;
    cancelBtn.addEventListener("click", closeModal);

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "btn btn-primary";
    saveBtn.textContent = t.save;
    saveBtn.addEventListener("click", saveGroup);

    bodyEl.replaceChildren(
      errBox,
      makeField(t.fieldTitle, titleInput),
      spanRow,
      makeField(t.fieldGroupIcon, iconGrid),
      makeField(t.fieldAccentColor, swatchGrid)
    );
    footerEl.replaceChildren(cancelBtn, saveBtn);
    showModalWithBackdrop();
    setTimeout(() => titleInput.focus(), 20);
  }

  function openWorkspaceModal(config, wsId = null) {
    paletteStudioOpen = false;
    activeCancelHandler = null;
    const t = getT(config.settings.locale);
    const existing = wsId ? config.workspaces.find((w) => w.id === wsId) : null;

    card.classList.remove("is-wide");
    titleEl.textContent = existing ? t.wsEditModal : t.wsNewModal;

    const errBox = document.createElement("div");
    errBox.className = "form-error hidden";

    const nameInput = document.createElement("input");
    nameInput.className = "form-input";
    nameInput.type = "text";
    nameInput.value = existing?.name || "";
    nameInput.placeholder = t.wsDefaultName(config.workspaces.length + 1);

    const submit = async () => {
      const clean = nameInput.value.trim();
      if (!clean) {
        errBox.textContent = t.errTitleRequired;
        errBox.classList.remove("hidden");
        nameInput.focus();
        return;
      }
      await callbacks.onSaveWorkspace(existing?.id || null, clean);
      closeModal();
    };

    nameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
      }
    });

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn";
    cancelBtn.textContent = t.cancel;
    cancelBtn.addEventListener("click", closeModal);

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "btn btn-primary";
    saveBtn.textContent = t.save;
    saveBtn.addEventListener("click", submit);

    bodyEl.replaceChildren(errBox, makeField(t.fieldTitle, nameInput));
    footerEl.replaceChildren(cancelBtn, saveBtn);
    showModalWithBackdrop();
    setTimeout(() => nameInput.focus(), 20);
  }

  function openPaletteModal(config, paletteId = null, options = {}) {
    const { returnToWizard = false } = options || {};
    paletteStudioOpen = true;
    const t = getT(config.settings.locale);
    const existing = paletteId ? (config.customThemes || []).find((c) => c.id === paletteId) : null;

    card.classList.add("is-wide");
    titleEl.textContent = existing ? t.editPalette : t.addPalette;

    let studioMode = existing ? "advanced" : "simple";
    const seedColor = existing?.seedColor || existing?.accentPrimary || "#ec4899";
    const baseTone = existing?.baseTone || (existing ? inferToneFromHex(existing.bgBase) : "dark");

    const generatedInit = generatePaletteFromSeed(seedColor, baseTone);
    const draft = {
      id: existing?.id || makeId("theme"),
      name: existing?.name || "",
      role: existing?.role || generatedInit.role,
      seedColor,
      baseTone,
      bgBase: existing?.bgBase || generatedInit.bgBase,
      surface: existing?.surface || generatedInit.surface,
      textPrimary: existing?.textPrimary || generatedInit.textPrimary,
      accentPrimary: existing?.accentPrimary || generatedInit.accentPrimary,
      accentSecondary: existing?.accentSecondary || generatedInit.accentSecondary
    };

    const revertPreview = () => {
      applyThemeToDocument(
        callbacks.getConfig(),
        callbacks.getSystemIsDark(),
        callbacks.getRuntimeOverride()
      );
      callbacks.onPreviewThemeChanged();
    };
    activeCancelHandler = revertPreview;

    const previewLive = () => {
      applyThemeToDocument(config, callbacks.getSystemIsDark(), { palette: { ...draft } });
      callbacks.onPreviewThemeChanged();
    };

    const errBox = document.createElement("div");
    errBox.className = "form-error hidden";

    const tabsWrap = document.createElement("div");
    tabsWrap.className = "segmented-tabs";
    const tabSimple = document.createElement("button");
    tabSimple.type = "button";
    tabSimple.className = "segmented-tab";
    tabSimple.textContent = t.modeSimple;
    const tabAdv = document.createElement("button");
    tabAdv.type = "button";
    tabAdv.className = "segmented-tab";
    tabAdv.textContent = t.modeAdvanced;
    tabsWrap.append(tabSimple, tabAdv);

    const nameInput = document.createElement("input");
    nameInput.className = "form-input";
    nameInput.type = "text";
    nameInput.value = draft.name;
    nameInput.placeholder = "Rose Aurora";

    const roleSelect = createCustomSelect({
      options: [
        { value: "dark", label: t.roleDark },
        { value: "light", label: t.roleLight },
        { value: "neutral", label: t.roleNeutral }
      ],
      value: draft.role,
      onChange: (val) => {
        draft.role = val;
      }
    });

    const topMetaRow = document.createElement("div");
    topMetaRow.className = "form-row";
    topMetaRow.append(makeField(t.lblPaletteName, nameInput), makeField(t.lblPaletteRole, roleSelect));

    const seedPicker = document.createElement("input");
    seedPicker.type = "color";
    seedPicker.value = sanitizeHexColor(draft.seedColor);
    const seedHex = document.createElement("input");
    seedHex.type = "text";
    seedHex.className = "form-input";
    seedHex.style.maxWidth = "110px";
    seedHex.value = draft.seedColor;

    const toneTabs = document.createElement("div");
    toneTabs.className = "segmented-tabs";
    const btnToneDark = document.createElement("button");
    btnToneDark.type = "button";
    btnToneDark.className = "segmented-tab";
    btnToneDark.append(createUiIcon("moon", 13), document.createTextNode(` ${t.toneDark}`));
    const btnToneLight = document.createElement("button");
    btnToneLight.type = "button";
    btnToneLight.className = "segmented-tab";
    btnToneLight.append(createUiIcon("sun", 13), document.createTextNode(` ${t.toneLight}`));
    toneTabs.append(btnToneDark, btnToneLight);

    const seedPresets = ["#ec4899", "#38bdf8", "#a78bfa", "#10b981", "#f97316", "#ef4444", "#eab308"];
    const seedSwatches = document.createElement("div");
    seedSwatches.className = "swatch-grid";

    const previewStrip = document.createElement("div");
    previewStrip.className = "palette-preview-strip";
    const meterBox = document.createElement("div");
    meterBox.className = "palette-meter";

    const advControls = {};
    const syncAdvInputs = () => {
      for (const [k, ctrl] of Object.entries(advControls)) {
        ctrl.picker.value = draft[k];
        ctrl.hex.value = draft[k];
      }
    };

    const tierLabel = (tier) =>
      tier === "bad" ? t.rateBad : tier === "medium" ? t.rateMedium : tier === "good" ? t.rateGood : t.rateGreat;

    const refreshPreviewAndValidation = () => {
      previewStrip.style.background = draft.bgBase;
      previewStrip.style.borderColor = draft.accentPrimary;
      previewStrip.replaceChildren();

      const sampleSurface = document.createElement("div");
      sampleSurface.style.display = "flex";
      sampleSurface.style.alignItems = "center";
      sampleSurface.style.padding = "7px 12px";
      sampleSurface.style.borderRadius = "10px";
      sampleSurface.style.background = draft.surface;
      sampleSurface.style.color = draft.textPrimary;
      sampleSurface.style.fontWeight = "600";
      sampleSurface.style.fontSize = "0.86rem";
      sampleSurface.textContent = draft.name.trim() || "OrbTab Preview";

      const dotsWrap = document.createElement("div");
      dotsWrap.style.display = "flex";
      dotsWrap.style.gap = "6px";
      [draft.accentPrimary, draft.accentSecondary, draft.textPrimary].forEach((c) => {
        const d = document.createElement("span");
        d.style.width = "14px";
        d.style.height = "14px";
        d.style.borderRadius = "50%";
        d.style.background = c;
        dotsWrap.appendChild(d);
      });
      previewStrip.append(sampleSurface, dotsWrap);

      const ev = evaluatePalette(draft);
      meterBox.replaceChildren();
      const mTitle = document.createElement("div");
      mTitle.className = "palette-meter-title";
      mTitle.textContent = t.valTitle;
      meterBox.appendChild(mTitle);

      const rows = [
        [t.valTextContrast, `${ev.textRatio}:1`, ev.textTier],
        [t.valAccentContrast, `${ev.accentRatio}:1`, ev.accentTier],
        [t.valHarmony, `${ev.harmonyScore}%`, ev.harmonyTier],
        [t.valOverall, `${ev.overallScore}/100`, ev.overallTier]
      ];
      rows.forEach(([lbl, val, tier]) => {
        const r = document.createElement("div");
        r.className = "meter-row";
        const left = document.createElement("span");
        left.textContent = lbl;
        const badge = document.createElement("span");
        badge.className = `meter-badge is-${tier}`;
        badge.textContent = `${val} · ${tierLabel(tier)}`;
        r.append(left, badge);
        meterBox.appendChild(r);
      });

      btnToneDark.classList.toggle("is-active", draft.baseTone === "dark");
      btnToneLight.classList.toggle("is-active", draft.baseTone === "light");
      seedSwatches.querySelectorAll(".swatch-btn").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.color === draft.seedColor.toLowerCase());
      });

      previewLive();
    };

    const applySeedGeneration = (updateRole = true) => {
      const gen = generatePaletteFromSeed(draft.seedColor, draft.baseTone);
      draft.bgBase = gen.bgBase;
      draft.surface = gen.surface;
      draft.textPrimary = gen.textPrimary;
      draft.accentPrimary = gen.accentPrimary;
      draft.accentSecondary = gen.accentSecondary;
      if (updateRole && draft.role !== "neutral") {
        draft.role = gen.role;
        roleSelect.value = gen.role;
      }
      syncAdvInputs();
      refreshPreviewAndValidation();
    };

    seedPresets.forEach((hex) => {
      const sw = document.createElement("button");
      sw.type = "button";
      sw.className = "swatch-btn";
      sw.dataset.color = hex;
      sw.style.backgroundColor = hex;
      sw.addEventListener("click", () => {
        draft.seedColor = hex;
        seedPicker.value = hex;
        seedHex.value = hex;
        applySeedGeneration(true);
      });
      seedSwatches.appendChild(sw);
    });

    seedPicker.addEventListener("input", () => {
      draft.seedColor = seedPicker.value;
      seedHex.value = seedPicker.value;
      applySeedGeneration(true);
    });
    seedHex.addEventListener("change", () => {
      const clean = sanitizeHexColor(seedHex.value, draft.seedColor);
      draft.seedColor = clean;
      seedPicker.value = clean;
      seedHex.value = clean;
      applySeedGeneration(true);
    });
    btnToneDark.addEventListener("click", () => {
      draft.baseTone = "dark";
      applySeedGeneration(true);
    });
    btnToneLight.addEventListener("click", () => {
      draft.baseTone = "light";
      applySeedGeneration(true);
    });

    const seedRow = document.createElement("div");
    seedRow.className = "seed-hero-box";
    const seedColorRow = document.createElement("div");
    seedColorRow.className = "color-input-row";
    seedColorRow.append(seedPicker, seedHex);
    seedRow.append(makeField(t.lblSeedColor, seedColorRow), makeField(t.lblBaseTone, toneTabs), seedSwatches);

    const advSection = document.createElement("div");
    advSection.className = "modal-form";

    const makeColorField = (label, key) => {
      const row = document.createElement("div");
      row.className = "color-input-row";
      const picker = document.createElement("input");
      picker.type = "color";
      picker.value = draft[key];
      const hex = document.createElement("input");
      hex.type = "text";
      hex.className = "form-input";
      hex.value = draft[key];

      advControls[key] = { picker, hex };

      picker.addEventListener("input", () => {
        draft[key] = picker.value;
        hex.value = picker.value;
        refreshPreviewAndValidation();
      });
      hex.addEventListener("change", () => {
        const clean = sanitizeHexColor(hex.value, draft[key]);
        draft[key] = clean;
        picker.value = clean;
        hex.value = clean;
        refreshPreviewAndValidation();
      });

      row.append(picker, hex);
      return makeField(label, row);
    };

    const advRow1 = document.createElement("div");
    advRow1.className = "form-row";
    advRow1.append(makeColorField(t.lblColorBg, "bgBase"), makeColorField(t.lblColorSurface, "surface"));
    const advRow2 = document.createElement("div");
    advRow2.className = "form-row";
    advRow2.append(makeColorField(t.lblColorText, "textPrimary"), makeColorField(t.lblColorAccent1, "accentPrimary"));
    const regenBtn = document.createElement("button");
    regenBtn.type = "button";
    regenBtn.className = "btn";
    regenBtn.style.alignSelf = "flex-end";
    regenBtn.textContent = t.btnRegenerate;
    regenBtn.addEventListener("click", () => applySeedGeneration(false));
    const advRow3 = document.createElement("div");
    advRow3.className = "form-row";
    advRow3.append(makeColorField(t.lblColorAccent2, "accentSecondary"), regenBtn);

    advSection.append(advRow1, advRow2, advRow3);

    const syncModeView = () => {
      tabSimple.classList.toggle("is-active", studioMode === "simple");
      tabAdv.classList.toggle("is-active", studioMode === "advanced");
      advSection.classList.toggle("hidden", studioMode !== "advanced");
    };
    tabSimple.addEventListener("click", () => {
      studioMode = "simple";
      syncModeView();
    });
    tabAdv.addEventListener("click", () => {
      studioMode = "advanced";
      syncModeView();
    });

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn";
    cancelBtn.textContent = t.cancel;
    cancelBtn.addEventListener("click", () => {
      paletteStudioOpen = false;
      activeCancelHandler = null;
      revertPreview();
      if (returnToWizard && callbacks.onReturnToWizard) {
        callbacks.onReturnToWizard();
      } else {
        openSettingsModal(callbacks.getConfig());
      }
    });

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "btn btn-primary";
    saveBtn.textContent = t.save;
    saveBtn.addEventListener("click", async () => {
      const nextNum = (callbacks.getConfig().customThemes || []).length + 1;
      const cleanName = nameInput.value.trim() || `Custom Theme #${nextNum}`;
      draft.name = cleanName;
      draft.role = roleSelect.value;
      paletteStudioOpen = false;
      activeCancelHandler = null;
      await callbacks.onSaveCustomPalette(existing?.id || null, draft);
      if (returnToWizard && callbacks.onReturnToWizard) {
        callbacks.onReturnToWizard();
      } else {
        openSettingsModal(callbacks.getConfig());
      }
    });

    syncModeView();
    refreshPreviewAndValidation();

    bodyEl.replaceChildren(errBox, tabsWrap, topMetaRow, seedRow, advSection, previewStrip, meterBox);
    footerEl.replaceChildren(cancelBtn, saveBtn);
    showModalWithBackdrop();
    setTimeout(() => nameInput.focus(), 20);
  }

  function openSettingsModal(config) {
    paletteStudioOpen = false;
    activeCancelHandler = null;
    const t = getT(config.settings.locale);
    const s = config.settings;
    const prevScroll =
      !overlay.classList.contains("hidden") && titleEl.textContent === t.settingsModal
        ? bodyEl.scrollTop
        : 0;

    card.classList.add("is-wide");
    titleEl.textContent = t.settingsModal;

    // 1. Themes, System Mode & Rotation
    const secTheme = document.createElement("section");
    secTheme.className = "settings-section";
    const hTheme = document.createElement("h3");
    hTheme.className = "settings-section-title";
    hTheme.textContent = t.secTheme;

    const isSystem = s.themeMode === "system";
    const rotTrigger = s.rotationTrigger || "off";
    const rotSource = s.rotationSource || "list";
    const sysDark = callbacks.getSystemIsDark();
    const allThemes = getAllThemes(config);

    // Base mode switcher: Manual | System
    const modeTabs = document.createElement("div");
    modeTabs.className = "segmented-tabs";
    const btnManual = document.createElement("button");
    btnManual.type = "button";
    btnManual.className = `segmented-tab${!isSystem ? " is-active" : ""}`;
    btnManual.textContent = t.themeModeManual;
    const btnSystem = document.createElement("button");
    btnSystem.type = "button";
    btnSystem.className = `segmented-tab${isSystem ? " is-active" : ""}`;
    btnSystem.textContent = t.themeModeSystem;
    modeTabs.append(btnManual, btnSystem);

    btnManual.addEventListener("click", async () => {
      if (!isSystem) return;
      await callbacks.onUpdateSettings({ themeMode: "manual" });
      openSettingsModal(callbacks.getConfig());
    });
    btnSystem.addEventListener("click", async () => {
      if (isSystem) return;
      await callbacks.onUpdateSettings({ themeMode: "system" });
      openSettingsModal(callbacks.getConfig());
    });

    // Rotation panel: Trigger + Source + Interval / Base Tone
    const rotPanel = document.createElement("div");
    rotPanel.className = "rotation-panel";

    const trigTabs = document.createElement("div");
    trigTabs.className = "segmented-tabs";
    [
      ["off", t.rotOff],
      ["on-open", t.rotOnOpen],
      ["timer", t.rotTimer]
    ].forEach(([val, lbl]) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `segmented-tab${rotTrigger === val ? " is-active" : ""}`;
      btn.textContent = lbl;
      btn.addEventListener("click", async () => {
        await callbacks.onUpdateSettings({ rotationTrigger: val });
        openSettingsModal(callbacks.getConfig());
      });
      trigTabs.appendChild(btn);
    });
    rotPanel.appendChild(makeField(t.lblRotation, trigTabs));

    if (rotTrigger !== "off") {
      const srcTabs = document.createElement("div");
      srcTabs.className = "segmented-tabs";
      [
        ["list", t.rotSourceList],
        ["generate", t.rotSourceGen]
      ].forEach(([val, lbl]) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `segmented-tab${rotSource === val ? " is-active" : ""}`;
        btn.textContent = lbl;
        btn.addEventListener("click", async () => {
          await callbacks.onUpdateSettings({ rotationSource: val });
          openSettingsModal(callbacks.getConfig());
        });
        srcTabs.appendChild(btn);
      });
      rotPanel.appendChild(makeField(t.lblRotationSource, srcTabs));

      if (rotTrigger === "timer") {
        const presets = [
          [10, t.intPreset10s],
          [30, t.intPreset30s],
          [60, t.intPreset1m],
          [300, t.intPreset5m],
          [900, t.intPreset15m],
          [1800, t.intPreset30m],
          [3600, t.intPreset1h]
        ];
        const isPreset = presets.some(([sec]) => sec === s.rotationIntervalSec);
        const customSecInput = document.createElement("input");
        customSecInput.type = "number";
        customSecInput.min = "5";
        customSecInput.max = "86400";
        customSecInput.className = "form-input";
        customSecInput.value = String(s.rotationIntervalSec || 60);
        const customSecWrap = makeField(t.lblRotCustomSec, customSecInput);
        customSecWrap.classList.toggle("hidden", isPreset);

        const intSelect = createCustomSelect({
          options: [
            ...presets.map(([sec, lbl]) => ({ value: String(sec), label: lbl })),
            { value: "custom", label: t.intPresetCustom }
          ],
          value: isPreset ? String(s.rotationIntervalSec) : "custom",
          onChange: async (val) => {
            if (val === "custom") {
              customSecWrap.classList.remove("hidden");
              customSecInput.focus();
            } else {
              customSecWrap.classList.add("hidden");
              await callbacks.onUpdateSettings({ rotationIntervalSec: Number(val) });
            }
          }
        });
        customSecInput.addEventListener("change", async () => {
          const v = Math.min(86400, Math.max(5, Math.round(Number(customSecInput.value) || 60)));
          customSecInput.value = String(v);
          await callbacks.onUpdateSettings({ rotationIntervalSec: v });
        });

        const intRow = document.createElement("div");
        intRow.className = "form-row";
        intRow.append(makeField(t.lblRotInterval, intSelect), customSecWrap);
        rotPanel.appendChild(intRow);
      }

      if (rotSource === "generate") {
        if (!isSystem) {
          const toneSelTabs = document.createElement("div");
          toneSelTabs.className = "segmented-tabs";
          [
            ["dark", t.genToneDark],
            ["light", t.genToneLight],
            ["both", t.genToneBoth]
          ].forEach(([val, lbl]) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `segmented-tab${s.genTone === val ? " is-active" : ""}`;
            btn.textContent = lbl;
            btn.addEventListener("click", async () => {
              await callbacks.onUpdateSettings({ genTone: val });
              openSettingsModal(callbacks.getConfig());
            });
            toneSelTabs.appendChild(btn);
          });
          rotPanel.appendChild(makeField(t.lblGenTone, toneSelTabs));
        }

        const genBtns = document.createElement("div");
        genBtns.className = "inline-actions-row";
        const btnGenNow = document.createElement("button");
        btnGenNow.type = "button";
        btnGenNow.className = "btn";
        btnGenNow.textContent = t.btnGenNow;
        btnGenNow.addEventListener("click", async () => {
          await callbacks.onGenerateThemeNow();
          openSettingsModal(callbacks.getConfig());
        });
        genBtns.appendChild(btnGenNow);

        if (callbacks.getRuntimeOverride()?.palette) {
          const btnSaveGen = document.createElement("button");
          btnSaveGen.type = "button";
          btnSaveGen.className = "btn btn-primary";
          btnSaveGen.textContent = t.btnSaveEphemeral;
          btnSaveGen.addEventListener("click", async () => {
            await callbacks.onSaveEphemeralPalette();
            openSettingsModal(callbacks.getConfig());
          });
          genBtns.appendChild(btnSaveGen);
        }
        rotPanel.appendChild(genBtns);
      } else {
        const hint = document.createElement("div");
        hint.className = "form-hint";
        hint.textContent = isSystem ? t.hintSystemList : t.hintManualList;
        rotPanel.appendChild(hint);
      }
    }

    // System status banner (without dropdowns)
    if (isSystem) {
      const statusBanner = document.createElement("div");
      statusBanner.className = "auto-status-banner";
      if (rotTrigger === "off") {
        const resolvedId = resolveActiveThemeId(config, sysDark, null);
        const activeName = (allThemes.find((th) => th.id === resolvedId) || allThemes[0]).name;
        statusBanner.textContent = t.systemStatusStatic(sysDark, activeName);
      } else if (rotSource === "generate") {
        statusBanner.textContent = t.systemStatusGen(sysDark);
      } else {
        const pool = resolveRotationPool(config, sysDark);
        statusBanner.textContent = t.systemStatusList(sysDark, pool.length);
      }
      rotPanel.appendChild(statusBanner);
    }

    // Theme Cards Grid
    const themeGrid = document.createElement("div");
    themeGrid.className = "theme-grid";

    const roleLabel = (r) => (r === "dark" ? t.roleDark : r === "light" ? t.roleLight : t.roleNeutral);
    const toggleIdInList = (arr, id) => {
      const list = Array.isArray(arr) ? [...arr] : [];
      const idx = list.indexOf(id);
      if (idx >= 0) {
        if (list.length > 1) list.splice(idx, 1);
      } else {
        list.push(id);
      }
      return list;
    };

    allThemes.forEach((theme) => {
      const isDarkSlot = theme.id === s.darkThemeId;
      const isLightSlot = theme.id === s.lightThemeId;
      const manualListIdx = (s.rotationList || []).indexOf(theme.id);
      const darkListIdx = (s.rotationDarkList || []).indexOf(theme.id);
      const lightListIdx = (s.rotationLightList || []).indexOf(theme.id);

      let isHighlighted = false;
      if (rotTrigger === "off") {
        isHighlighted = isSystem ? isDarkSlot || isLightSlot : s.theme === theme.id;
      } else if (rotSource === "list") {
        if (isSystem) {
          isHighlighted =
            (theme.role === "dark" && darkListIdx >= 0) ||
            (theme.role === "light" && lightListIdx >= 0) ||
            (theme.role === "neutral" && (darkListIdx >= 0 || lightListIdx >= 0));
        } else {
          isHighlighted = manualListIdx >= 0;
        }
      } else {
        isHighlighted = !callbacks.getRuntimeOverride()?.palette && s.theme === theme.id;
      }

      const cardEl = document.createElement("div");
      cardEl.className = `theme-card${isHighlighted ? " is-active" : ""}`;
      cardEl.setAttribute("role", "button");
      cardEl.tabIndex = 0;

      const handleCardClick = async () => {
        if (rotTrigger !== "off" && rotSource === "list") {
          if (!isSystem) {
            await callbacks.onUpdateSettings({ rotationList: toggleIdInList(s.rotationList, theme.id) });
          } else if (theme.role === "dark") {
            await callbacks.onUpdateSettings({
              rotationDarkList: toggleIdInList(s.rotationDarkList, theme.id)
            });
          } else if (theme.role === "light") {
            await callbacks.onUpdateSettings({
              rotationLightList: toggleIdInList(s.rotationLightList, theme.id)
            });
          } else {
            // Neutral card click toggles in current system scheme list
            if (sysDark) {
              await callbacks.onUpdateSettings({
                rotationDarkList: toggleIdInList(s.rotationDarkList, theme.id)
              });
            } else {
              await callbacks.onUpdateSettings({
                rotationLightList: toggleIdInList(s.rotationLightList, theme.id)
              });
            }
          }
          openSettingsModal(callbacks.getConfig());
          return;
        }

        if (rotTrigger !== "off" && rotSource === "generate") {
          // Explicit card selection switches back to static chosen theme
          if (!isSystem) {
            await callbacks.onUpdateSettings({ rotationTrigger: "off", theme: theme.id });
          } else if (theme.role === "dark") {
            await callbacks.onUpdateSettings({ rotationTrigger: "off", darkThemeId: theme.id });
          } else if (theme.role === "light") {
            await callbacks.onUpdateSettings({ rotationTrigger: "off", lightThemeId: theme.id });
          } else {
            await callbacks.onUpdateSettings({
              rotationTrigger: "off",
              ...(sysDark ? { darkThemeId: theme.id } : { lightThemeId: theme.id })
            });
          }
          openSettingsModal(callbacks.getConfig());
          return;
        }

        // Static selection (rotationTrigger === "off")
        if (!isSystem) {
          await callbacks.onUpdateSettings({ theme: theme.id });
        } else if (theme.role === "dark") {
          await callbacks.onUpdateSettings({ darkThemeId: theme.id });
        } else if (theme.role === "light") {
          await callbacks.onUpdateSettings({ lightThemeId: theme.id });
        } else {
          // Neutral theme in System mode: replace one active slot, or alternate if already assigned
          const fallbackDark =
            allThemes.find((x) => x.role === "dark" && x.id !== theme.id)?.id || "obsidian-aurora";
          const fallbackLight =
            allThemes.find((x) => x.role === "light" && x.id !== theme.id)?.id || "paper-light";

          if (isDarkSlot && !isLightSlot) {
            await callbacks.onUpdateSettings({ darkThemeId: fallbackDark, lightThemeId: theme.id });
          } else if (isLightSlot && !isDarkSlot) {
            await callbacks.onUpdateSettings({ lightThemeId: fallbackLight, darkThemeId: theme.id });
          } else {
            await callbacks.onUpdateSettings(
              sysDark ? { darkThemeId: theme.id } : { lightThemeId: theme.id }
            );
          }
        }
        openSettingsModal(callbacks.getConfig());
      };

      cardEl.addEventListener("click", handleCardClick);
      cardEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleCardClick();
        }
      });

      const topRow = document.createElement("div");
      topRow.className = "theme-card-top";

      const titleWrap = document.createElement("div");
      titleWrap.className = "theme-select-btn";

      const dots = document.createElement("span");
      dots.className = "theme-preview-dots";
      theme.dots.forEach((c) => {
        const dot = document.createElement("span");
        dot.className = "theme-preview-dot";
        dot.style.backgroundColor = c;
        dots.appendChild(dot);
      });

      const nameSpan = document.createElement("span");
      nameSpan.textContent = theme.name;
      titleWrap.append(dots, nameSpan);
      topRow.appendChild(titleWrap);

      const bottomRow = document.createElement("div");
      bottomRow.className = "theme-card-bottom";

      const leftTags = document.createElement("div");
      leftTags.style.display = "flex";
      leftTags.style.flexWrap = "wrap";
      leftTags.style.alignItems = "center";
      leftTags.style.gap = "5px";

      // Static non-clickable role tag (role is only editable inside Custom Palette Studio)
      const roleTag = document.createElement("span");
      roleTag.className = "role-tag";
      roleTag.dataset.role = theme.role;
      roleTag.textContent = roleLabel(theme.role);
      leftTags.appendChild(roleTag);

      if (rotTrigger === "off" && isSystem) {
        if (isDarkSlot) {
          const st = document.createElement("span");
          st.className = "slot-tag";
          st.append(createUiIcon("moon", 11), document.createTextNode(t.slotDark));
          leftTags.appendChild(st);
        }
        if (isLightSlot) {
          const st = document.createElement("span");
          st.className = "slot-tag";
          st.append(createUiIcon("sun", 11), document.createTextNode(t.slotLight));
          leftTags.appendChild(st);
        }
      } else if (rotTrigger !== "off" && rotSource === "list") {
        if (!isSystem && manualListIdx >= 0) {
          const st = document.createElement("span");
          st.className = "slot-tag";
          st.textContent = `${t.inList} #${manualListIdx + 1}`;
          leftTags.appendChild(st);
        } else if (isSystem) {
          if (theme.role === "neutral") {
            const bD = document.createElement("button");
            bD.type = "button";
            bD.className = `assign-slot-btn${darkListIdx >= 0 ? " is-assigned" : ""}`;
            bD.textContent = darkListIdx >= 0 ? `${t.inDarkList} #${darkListIdx + 1}` : t.inDarkList;
            bD.addEventListener("click", async (e) => {
              e.stopPropagation();
              await callbacks.onUpdateSettings({
                rotationDarkList: toggleIdInList(s.rotationDarkList, theme.id)
              });
              openSettingsModal(callbacks.getConfig());
            });
            const bL = document.createElement("button");
            bL.type = "button";
            bL.className = `assign-slot-btn${lightListIdx >= 0 ? " is-assigned" : ""}`;
            bL.textContent = lightListIdx >= 0 ? `${t.inLightList} #${lightListIdx + 1}` : t.inLightList;
            bL.addEventListener("click", async (e) => {
              e.stopPropagation();
              await callbacks.onUpdateSettings({
                rotationLightList: toggleIdInList(s.rotationLightList, theme.id)
              });
              openSettingsModal(callbacks.getConfig());
            });
            leftTags.append(bD, bL);
          } else if (theme.role === "dark" && darkListIdx >= 0) {
            const st = document.createElement("span");
            st.className = "slot-tag";
            st.append(createUiIcon("moon", 11), document.createTextNode(`${t.inDarkList} #${darkListIdx + 1}`));
            leftTags.appendChild(st);
          } else if (theme.role === "light" && lightListIdx >= 0) {
            const st = document.createElement("span");
            st.className = "slot-tag";
            st.append(createUiIcon("sun", 11), document.createTextNode(`${t.inLightList} #${lightListIdx + 1}`));
            leftTags.appendChild(st);
          }
        }
      }

      bottomRow.appendChild(leftTags);

      if (theme.isCustom) {
        const customBtns = document.createElement("div");
        customBtns.style.display = "flex";
        customBtns.style.gap = "4px";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "icon-btn";
        editBtn.appendChild(createUiIcon("edit", 13));
        editBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          openPaletteModal(callbacks.getConfig(), theme.id);
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "icon-btn is-danger";
        delBtn.appendChild(createUiIcon("trash", 13));
        delBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          await callbacks.onDeleteCustomPalette(theme.id);
          openSettingsModal(callbacks.getConfig());
        });

        customBtns.append(editBtn, delBtn);
        bottomRow.appendChild(customBtns);
      }

      cardEl.append(topRow, bottomRow);
      themeGrid.appendChild(cardEl);
    });

    const addPaletteBtn = document.createElement("button");
    addPaletteBtn.type = "button";
    addPaletteBtn.className = "btn";
    addPaletteBtn.style.alignSelf = "flex-start";
    addPaletteBtn.textContent = t.addCustomPalette;
    addPaletteBtn.addEventListener("click", () => openPaletteModal(callbacks.getConfig(), null));

    secTheme.append(hTheme, modeTabs, rotPanel, themeGrid, addPaletteBtn);

    // 1.5. Background Wallpaper
    const secWallpaper = document.createElement("section");
    secWallpaper.className = "settings-section";
    const hWallpaper = document.createElement("h3");
    hWallpaper.className = "settings-section-title";
    hWallpaper.textContent = t.secWallpaper;

    const bgStatus = document.createElement("div");
    bgStatus.className = "auto-status-banner";
    if (s.bgImageSource === "local") {
      bgStatus.textContent = s.bgMediaType === "video" ? t.bgStatusLocalVideo : t.bgStatusLocal;
    } else if (s.bgImageSource === "url" && s.bgImageUrl) {
      bgStatus.textContent = t.bgStatusUrl;
    } else {
      bgStatus.textContent = t.bgStatusNone;
    }

    const bgBtnsRow = document.createElement("div");
    bgBtnsRow.className = "inline-actions-row";

    const btnUploadBg = document.createElement("button");
    btnUploadBg.type = "button";
    btnUploadBg.className = "btn btn-primary";
    btnUploadBg.textContent = t.btnUploadBg;
    btnUploadBg.addEventListener("click", () => callbacks.onTriggerBgUpload());
    bgBtnsRow.appendChild(btnUploadBg);

    if (s.bgImageSource !== "none") {
      const btnRemoveBg = document.createElement("button");
      btnRemoveBg.type = "button";
      btnRemoveBg.className = "btn btn-danger";
      btnRemoveBg.textContent = t.btnRemoveBg;
      btnRemoveBg.addEventListener("click", async () => {
        await callbacks.onRemoveBg();
        openSettingsModal(callbacks.getConfig());
      });
      bgBtnsRow.appendChild(btnRemoveBg);
    }

    const bgUrlRow = document.createElement("div");
    bgUrlRow.className = "inline-actions-row";
    const bgUrlInput = document.createElement("input");
    bgUrlInput.type = "text";
    bgUrlInput.className = "form-input";
    bgUrlInput.style.flex = "1";
    bgUrlInput.placeholder = "https://example.com/wallpaper.jpg";
    bgUrlInput.value = s.bgImageSource === "url" ? (s.bgImageUrl || "") : "";

    const btnApplyUrl = document.createElement("button");
    btnApplyUrl.type = "button";
    btnApplyUrl.className = "btn";
    btnApplyUrl.textContent = t.btnApplyBgUrl;
    btnApplyUrl.addEventListener("click", async () => {
      const safe = normalizeUrl(bgUrlInput.value);
      if (!safe) {
        callbacks.onToast(t.errUrlInvalid);
        bgUrlInput.focus();
        return;
      }
      await callbacks.onSetBgUrl(safe);
      openSettingsModal(callbacks.getConfig());
    });
    bgUrlRow.append(bgUrlInput, btnApplyUrl);

    secWallpaper.append(hWallpaper, bgStatus, bgBtnsRow, makeField(t.lblBgUrl, bgUrlRow));

    if (s.bgImageSource !== "none") {
      const makeBgSlider = (label, min, max, step, val, unit, formatVal, onLive, key) => {
        const valSpan = document.createElement("span");
        valSpan.style.color = "var(--accent-primary)";
        valSpan.textContent = formatVal(val);

        const sl = document.createElement("input");
        sl.type = "range";
        sl.min = String(min);
        sl.max = String(max);
        sl.step = String(step);
        sl.value = String(val);
        sl.style.width = "100%";
        sl.style.accentColor = "var(--accent-primary)";
        sl.addEventListener("input", () => {
          const v = Number(sl.value);
          valSpan.textContent = formatVal(v);
          onLive(v);
        });
        sl.addEventListener("change", () => {
          callbacks.onUpdateSettings({ [key]: Number(sl.value) });
        });
        const f = makeField(label, sl);
        f.querySelector(".form-label").append(" — ", valSpan);
        return f;
      };

      const bgOpWrap = makeBgSlider(
        t.lblBgOpacity, 0.08, 1.0, 0.02, s.bgImageOpacity ?? 0.78, "%",
        (v) => `${Math.round(v * 100)}%`,
        (v) => document.documentElement.style.setProperty("--bg-image-opacity", String(v)),
        "bgImageOpacity"
      );

      const bgDimWrap = makeBgSlider(
        t.lblBgDim, 0.0, 0.88, 0.02, s.bgImageDim ?? 0.36, "%",
        (v) => `${Math.round(v * 100)}%`,
        (v) => document.documentElement.style.setProperty("--bg-image-dim", String(v)),
        "bgImageDim"
      );

      const bgBlurWrap = makeBgSlider(
        t.lblBgBlur, 0, 24, 1, s.bgImageBlur ?? 0, "px",
        (v) => `${Math.round(v)}px`,
        (v) => {
          document.documentElement.style.setProperty("--bg-image-blur", `${v}px`);
          document.documentElement.style.setProperty(
            "--bg-image-scale",
            v > 0 ? (1 + v * 0.003).toFixed(3) : "1"
          );
        },
        "bgImageBlur"
      );

      const bgFitSel = createCustomSelect({
        options: [
          { value: "cover", label: t.bgFitCover },
          { value: "contain", label: t.bgFitContain }
        ],
        value: s.bgImageFit || "cover",
        onChange: (val) => callbacks.onUpdateSettings({ bgImageFit: val })
      });

      const bgRow1 = document.createElement("div");
      bgRow1.className = "form-row";
      bgRow1.append(bgOpWrap, bgDimWrap);

      const bgRow2 = document.createElement("div");
      bgRow2.className = "form-row";
      bgRow2.append(bgBlurWrap, makeField(t.lblBgFit, bgFitSel));

      secWallpaper.append(bgRow1, bgRow2);
    }

    // 2. Layout & Interface
    const secLayout = document.createElement("section");
    secLayout.className = "settings-section";
    const hLayout = document.createElement("h3");
    hLayout.className = "settings-section-title";
    hLayout.textContent = t.secLayout;

    const colSelect = createCustomSelect({
      options: [
        { value: "auto", label: t.colAuto },
        ...Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))
      ],
      value: String(s.columns),
      onChange: (val) => callbacks.onUpdateSettings({ columns: val })
    });

    const densitySelect = createCustomSelect({
      options: [
        { value: "comfortable", label: t.densityComfort },
        { value: "compact", label: t.densityCompact }
      ],
      value: s.cardDensity,
      onChange: (val) => callbacks.onUpdateSettings({ cardDensity: val })
    });

    const rowLayout = document.createElement("div");
    rowLayout.className = "form-row";
    rowLayout.append(makeField(t.lblMaxColumns, colSelect), makeField(t.lblDensity, densitySelect));

    const opacityValEl = document.createElement("span");
    opacityValEl.style.color = "var(--accent-primary)";
    opacityValEl.textContent = `${Math.round((s.glassOpacity ?? 0.46) * 100)}%`;

    const opacitySlider = document.createElement("input");
    opacitySlider.type = "range";
    opacitySlider.min = "0.08";
    opacitySlider.max = "0.90";
    opacitySlider.step = "0.02";
    opacitySlider.value = String(s.glassOpacity ?? 0.46);
    opacitySlider.style.width = "100%";
    opacitySlider.style.accentColor = "var(--accent-primary)";
    opacitySlider.addEventListener("input", () => {
      const val = Number(opacitySlider.value);
      opacityValEl.textContent = `${Math.round(val * 100)}%`;
      document.documentElement.style.setProperty("--glass-opacity", String(val));
    });
    opacitySlider.addEventListener("change", () => {
      callbacks.onUpdateSettings({ glassOpacity: Number(opacitySlider.value) });
    });

    const blurValEl = document.createElement("span");
    blurValEl.style.color = "var(--accent-primary)";
    blurValEl.textContent = `${s.glassBlur ?? 12}px`;

    const blurSlider = document.createElement("input");
    blurSlider.type = "range";
    blurSlider.min = "0";
    blurSlider.max = "32";
    blurSlider.step = "1";
    blurSlider.value = String(s.glassBlur ?? 12);
    blurSlider.style.width = "100%";
    blurSlider.style.accentColor = "var(--accent-primary)";
    blurSlider.addEventListener("input", () => {
      const val = Number(blurSlider.value);
      blurValEl.textContent = `${val}px`;
      document.documentElement.style.setProperty("--glass-blur", `${val}px`);
    });
    blurSlider.addEventListener("change", () => {
      callbacks.onUpdateSettings({ glassBlur: Number(blurSlider.value) });
    });

    const wrapOpacity = makeField(t.lblGlassOpacity, opacitySlider);
    wrapOpacity.querySelector(".form-label").append(" — ", opacityValEl);
    const wrapBlur = makeField(t.lblGlassBlur, blurSlider);
    wrapBlur.querySelector(".form-label").append(" — ", blurValEl);
    const rowGlass = document.createElement("div");
    rowGlass.className = "form-row";
    rowGlass.append(wrapOpacity, wrapBlur);

    const langSelect = createCustomSelect({
      options: [
        { value: "ru", label: "Русский" },
        { value: "en", label: "English" }
      ],
      value: s.locale,
      onChange: async (val) => {
        await callbacks.onUpdateSettings({ locale: val });
        openSettingsModal(callbacks.getConfig());
      }
    });

    const gridSelect = createCustomSelect({
      options: [
        { value: "square", label: t.gridSquare },
        { value: "hex", label: t.gridHex },
        { value: "triangle", label: t.gridTriangle },
        { value: "dots", label: t.gridDots },
        { value: "polar", label: t.gridPolar },
        { value: "none", label: t.gridNone }
      ],
      value: s.gridStyle || "square",
      onChange: (val) => callbacks.onUpdateSettings({ gridStyle: val })
    });

    const cursorSelect = createCustomSelect({
      options: [
        { value: "singularity", label: t.curSingularity },
        { value: "planet-ring", label: t.curPlanetRing },
        { value: "pulsar", label: t.curPulsar },
        { value: "orbital-atoms", label: t.curOrbitalAtoms },
        { value: "prism-crystal", label: t.curPrismCrystal },
        { value: "comet-flare", label: t.curCometFlare },
        { value: "aurora-veil", label: t.curAuroraVeil }
      ],
      value: s.cursorStyle || "singularity",
      onChange: (val) => callbacks.onUpdateSettings({ cursorStyle: val })
    });

    const rowSpace = document.createElement("div");
    rowSpace.className = "form-row";
    rowSpace.append(makeField(t.lblGridStyle, gridSelect), makeField(t.lblCursorStyle, cursorSelect));

    const gridOpValEl = document.createElement("span");
    gridOpValEl.style.color = "var(--accent-primary)";
    gridOpValEl.textContent = `${Math.round((s.gridOpacity ?? 0.30) * 100)}%`;

    const gridOpacitySlider = document.createElement("input");
    gridOpacitySlider.type = "range";
    gridOpacitySlider.min = "0.05";
    gridOpacitySlider.max = "1.00";
    gridOpacitySlider.step = "0.05";
    gridOpacitySlider.value = String(s.gridOpacity ?? 0.30);
    gridOpacitySlider.style.width = "100%";
    gridOpacitySlider.style.accentColor = "var(--accent-primary)";
    gridOpacitySlider.addEventListener("input", () => {
      const val = Number(gridOpacitySlider.value);
      gridOpValEl.textContent = `${Math.round(val * 100)}%`;
      callbacks.onPreviewGridOpacity(val);
    });
    gridOpacitySlider.addEventListener("change", () => {
      callbacks.onUpdateSettings({ gridOpacity: Number(gridOpacitySlider.value) });
    });
    const wrapGridOp = makeField(t.lblGridOpacity, gridOpacitySlider);
    wrapGridOp.querySelector(".form-label").append(" — ", gridOpValEl);

    const makeShockRow = (modeKey, strengthKey, modeLbl, strengthLbl) => {
      const mSel = createCustomSelect({
        options: [
          { value: "off", label: t.shockOff },
          { value: "ripple", label: t.shockRipple },
          { value: "tremor", label: t.shockTremor },
          { value: "pulse-wave", label: t.shockPulse },
          { value: "elastic", label: t.shockElastic }
        ],
        value: s[modeKey] || "off",
        onChange: (val) => callbacks.onUpdateSettings({ [modeKey]: val })
      });

      const sValEl = document.createElement("span");
      sValEl.style.color = "var(--accent-primary)";
      sValEl.textContent = `${Math.round((s[strengthKey] ?? 1.0) * 100)}%`;

      const sSlider = document.createElement("input");
      sSlider.type = "range";
      sSlider.min = "0.1";
      sSlider.max = "2.0";
      sSlider.step = "0.1";
      sSlider.value = String(s[strengthKey] ?? 1.0);
      sSlider.style.width = "100%";
      sSlider.style.accentColor = "var(--accent-primary)";
      sSlider.addEventListener("input", () => {
        sValEl.textContent = `${Math.round(Number(sSlider.value) * 100)}%`;
      });
      sSlider.addEventListener("change", () => {
        callbacks.onUpdateSettings({ [strengthKey]: Number(sSlider.value) });
      });

      const sWrap = makeField(strengthLbl, sSlider);
      sWrap.querySelector(".form-label").append(" — ", sValEl);

      const row = document.createElement("div");
      row.className = "form-row";
      row.append(makeField(modeLbl, mSel), sWrap);
      return row;
    };

    const rowClickShock = makeShockRow(
      "clickShockMode",
      "clickShockStrength",
      t.lblClickShockMode,
      t.lblClickShockStrength
    );
    const rowTypeShock = makeShockRow(
      "typeShockMode",
      "typeShockStrength",
      t.lblTypeShockMode,
      t.lblTypeShockStrength
    );

    secLayout.append(
      hLayout,
      rowLayout,
      rowGlass,
      rowSpace,
      wrapGridOp,
      rowClickShock,
      rowTypeShock,
      (() => {
        const wsLayoutSel = createCustomSelect({
          options: [
            { value: "cols-3", label: t.wsLayoutCols3 },
            { value: "cols-2", label: t.wsLayoutCols2 },
            { value: "cols-4", label: t.wsLayoutCols4 },
            { value: "row", label: t.wsLayoutRow },
            { value: "col", label: t.wsLayoutCol }
          ],
          value: s.workspaceLayout || "cols-3",
          onChange: (val) => callbacks.onUpdateSettings({ workspaceLayout: val })
        });
        return makeField(t.lblWorkspaceLayout, wsLayoutSel);
      })(),
      (() => {
        const makeEdgeSelect = (settingKey) =>
          createCustomSelect({
            options: [
              { value: "bottom", label: t.edgeBottom },
              { value: "top", label: t.edgeTop },
              { value: "left", label: t.edgeLeft },
              { value: "right", label: t.edgeRight }
            ],
            value: s[settingKey] || "bottom",
            onChange: (val) => callbacks.onUpdateSettings({ [settingKey]: val })
          });
        const rowDocks = document.createElement("div");
        rowDocks.className = "form-row";
        rowDocks.append(
          makeField(t.lblWorkspaceDockPos, makeEdgeSelect("workspaceDockPosition")),
          makeField(t.lblControlDockPos, makeEdgeSelect("controlDockPosition"))
        );
        return rowDocks;
      })(),
      makeField(t.lblLanguage, langSelect),
      (() => {
        const activeWs = getActiveWorkspace(config);
        return makeToggle(t.lblShowScratchpad, activeWs?.showScratchpad !== false, (v) =>
          callbacks.onToggleWorkspaceCard(activeWs.id, "showScratchpad", v)
        );
      })(),
      (() => {
        const activeWs = getActiveWorkspace(config);
        return makeToggle(t.lblShowCalculator, activeWs?.showCalculator !== false, (v) =>
          callbacks.onToggleWorkspaceCard(activeWs.id, "showCalculator", v)
        );
      })(),
      makeToggle(t.lblAnimations, s.animations, (v) => callbacks.onUpdateSettings({ animations: v })),
      makeToggle(t.lblShowNebulae, s.showNebulae !== false, (v) =>
        callbacks.onUpdateSettings({ showNebulae: v })
      ),
      makeToggle(t.lblShowParticles, s.showParticles !== false, (v) =>
        callbacks.onUpdateSettings({ showParticles: v })
      ),
      (() => {
        const tiltValEl = document.createElement("span");
        tiltValEl.style.color = "var(--accent-primary)";
        tiltValEl.textContent = `${Math.round((s.cardTiltStrength ?? 1.0) * 100)}%`;

        const tiltSlider = document.createElement("input");
        tiltSlider.type = "range";
        tiltSlider.min = "0.1";
        tiltSlider.max = "2.0";
        tiltSlider.step = "0.1";
        tiltSlider.value = String(s.cardTiltStrength ?? 1.0);
        tiltSlider.style.width = "100%";
        tiltSlider.style.accentColor = "var(--accent-primary)";

        const tiltWrap = makeField(t.lblCardTiltStrength, tiltSlider);
        tiltWrap.querySelector(".form-label").append(" — ", tiltValEl);
        tiltWrap.classList.toggle("hidden", s.cardTiltEnabled === false);

        tiltSlider.addEventListener("input", () => {
          const v = Number(tiltSlider.value);
          tiltValEl.textContent = `${Math.round(v * 100)}%`;
          callbacks.onPreviewCardTilt(true, v);
        });
        tiltSlider.addEventListener("change", () => {
          callbacks.onUpdateSettings({ cardTiltStrength: Number(tiltSlider.value) });
        });

        const toggleRow = makeToggle(t.lblCardTiltEnabled, s.cardTiltEnabled !== false, (v) => {
          tiltWrap.classList.toggle("hidden", !v);
          callbacks.onPreviewCardTilt(v, Number(tiltSlider.value));
          callbacks.onUpdateSettings({ cardTiltEnabled: v });
        });

        const group = document.createElement("div");
        group.className = "modal-form";
        group.style.gap = "10px";
        group.append(toggleRow, tiltWrap);
        return group;
      })(),
      makeToggle(t.lblShowClock, s.showClock, (v) => callbacks.onUpdateSettings({ showClock: v })),
      makeToggle(t.lblShowSeconds, s.showSeconds, (v) => callbacks.onUpdateSettings({ showSeconds: v })),
      makeToggle(t.lblShowSearch, s.showSearch, (v) => callbacks.onUpdateSettings({ showSearch: v }))
    );

    // 3. Behavior & Icons
    const secBehav = document.createElement("section");
    secBehav.className = "settings-section";
    const hBehav = document.createElement("h3");
    hBehav.className = "settings-section-title";
    hBehav.textContent = t.secBehavior;

    const customUrlInput = document.createElement("input");
    customUrlInput.className = "form-input";
    customUrlInput.type = "text";
    customUrlInput.value = s.customSearchUrl || "";
    customUrlInput.placeholder = "https://search.disroot.org/search?q={q}";
    const customUrlWrap = makeField(t.lblCustomSearchUrl, customUrlInput);
    customUrlWrap.classList.toggle("hidden", s.searchEngine !== "custom");

    const engineSelect = createCustomSelect({
      options: SEARCH_ENGINES.map((eng) => ({
        value: eng.id,
        label: eng.id === "system" ? t.searchEngineSystemName : eng.name
      })),
      value: s.searchEngine,
      onChange: (val) => {
        customUrlWrap.classList.toggle("hidden", val !== "custom");
        callbacks.onUpdateSettings({ searchEngine: val });
      }
    });

    customUrlInput.addEventListener("change", () => {
      if (customUrlInput.value.includes("{q}")) {
        callbacks.onUpdateSettings({ customSearchUrl: customUrlInput.value.trim() });
      }
    });

    const iconModeSelect = createCustomSelect({
      options: [
        { value: "themed", label: t.iconThemed },
        { value: "brand", label: t.iconBrand },
        { value: "ddg", label: t.iconDdg },
        { value: "direct", label: t.iconDirect },
        { value: "browser", label: t.iconBrowser },
        { value: "monogram", label: t.iconMonogram }
      ],
      value: s.iconMode,
      onChange: (val) => callbacks.onUpdateSettings({ iconMode: val })
    });

    const rowBehav = document.createElement("div");
    rowBehav.className = "form-row";
    rowBehav.append(makeField(t.lblSearchEngine, engineSelect), makeField(t.lblIconMode, iconModeSelect));

    secBehav.append(
      hBehav,
      rowBehav,
      customUrlWrap,
      makeToggle(t.lblShowIconBackdrop, s.showIconBackdrop !== false, (v) =>
        callbacks.onUpdateSettings({ showIconBackdrop: v })
      ),
      makeToggle(t.lblRecolorFavicons, s.recolorFavicons, (v) =>
        callbacks.onUpdateSettings({ recolorFavicons: v })
      ),
      makeToggle(t.lblOpenNewTab, s.openInNewTab, (v) =>
        callbacks.onUpdateSettings({ openInNewTab: v })
      )
    );

    // 3.5 Startup Optimization (all OFF by default)
    const secBootOpt = document.createElement("section");
    secBootOpt.className = "settings-section";
    const hBootOpt = document.createElement("h3");
    hBootOpt.className = "settings-section-title";
    hBootOpt.textContent = t.secBootOpt;
    const bootHint = document.createElement("div");
    bootHint.className = "form-hint";
    bootHint.textContent = t.bootOptHint;
    secBootOpt.append(
      hBootOpt,
      bootHint,
      makeToggle(t.lblBootOptWallpaperPoster, Boolean(s.bootOptWallpaperPoster), (v) =>
        callbacks.onToggleWallpaperPoster(v)
      ),
      makeToggle(t.lblBootOptDeferCanvas, Boolean(s.bootOptDeferCanvas), (v) =>
        callbacks.onUpdateSettings({ bootOptDeferCanvas: v })
      ),
      makeToggle(t.lblBootOptLazyPanes, Boolean(s.bootOptLazyPanes), (v) =>
        callbacks.onUpdateSettings({ bootOptLazyPanes: v })
      ),
      makeToggle(t.lblBootOptLowDpr, Boolean(s.bootOptLowDpr), (v) =>
        callbacks.onUpdateSettings({ bootOptLowDpr: v })
      )
    );

    // 4. Config File
    const secCfg = document.createElement("section");
    secCfg.className = "settings-section";
    const hCfg = document.createElement("h3");
    hCfg.className = "settings-section-title";
    hCfg.textContent = t.secConfig;

    const cfgRow = document.createElement("div");
    cfgRow.className = "swatch-grid";

    const btnExp = document.createElement("button");
    btnExp.type = "button";
    btnExp.className = "btn";
    btnExp.textContent = t.btnExport;
    btnExp.addEventListener("click", () => callbacks.onExportConfig());

    const btnImp = document.createElement("button");
    btnImp.type = "button";
    btnImp.className = "btn";
    btnImp.textContent = t.btnImport;
    btnImp.addEventListener("click", () => callbacks.onTriggerImport());

    const btnJson = document.createElement("button");
    btnJson.type = "button";
    btnJson.className = "btn";
    btnJson.textContent = t.btnEditJson;
    btnJson.addEventListener("click", () => openJsonModal(callbacks.getConfig()));

    const btnReset = document.createElement("button");
    btnReset.type = "button";
    btnReset.className = "btn btn-danger";
    btnReset.textContent = t.resetDefault;
    btnReset.addEventListener("click", async () => {
      await callbacks.onResetDefault();
      closeModal();
    });

    const btnWizard = document.createElement("button");
    btnWizard.type = "button";
    btnWizard.className = "btn";
    btnWizard.textContent = t.btnRunWizard;
    btnWizard.addEventListener("click", () => {
      closeModal();
      callbacks.onOpenWizard();
    });

    cfgRow.append(btnExp, btnImp, btnJson, btnWizard, btnReset);
    secCfg.append(hCfg, cfgRow);

    // 5. About
    const secAbout = document.createElement("section");
    secAbout.className = "settings-section";
    const hAbout = document.createElement("h3");
    hAbout.className = "settings-section-title";
    hAbout.textContent = t.secAbout;

    const badge = document.createElement("div");
    badge.className = "about-badge";
    const leftText = document.createElement("span");
    leftText.textContent = `OrbTab v1.0.0 · ${t.aboutText}`;
    const rightText = document.createElement("strong");
    rightText.textContent = "GPL-3.0-or-later";
    badge.append(leftText, rightText);
    secAbout.append(hAbout, badge);

    const closeFooterBtn = document.createElement("button");
    closeFooterBtn.type = "button";
    closeFooterBtn.className = "btn btn-primary";
    closeFooterBtn.textContent = t.close;
    closeFooterBtn.addEventListener("click", closeModal);

    bodyEl.replaceChildren(secTheme, secWallpaper, secLayout, secBehav, secBootOpt, secCfg, secAbout);
    footerEl.replaceChildren(closeFooterBtn);
    showModalWithBackdrop();
    if (prevScroll > 0) bodyEl.scrollTop = prevScroll;
  }

  function openJsonModal(config) {
    paletteStudioOpen = false;
    activeCancelHandler = null;
    const t = getT(config.settings.locale);
    card.classList.add("is-wide");
    titleEl.textContent = t.jsonModal;

    const errBox = document.createElement("div");
    errBox.className = "form-error hidden";

    const textarea = document.createElement("textarea");
    textarea.className = "form-textarea";
    textarea.spellcheck = false;
    textarea.value = JSON.stringify(config, null, 2);

    const btnFormat = document.createElement("button");
    btnFormat.type = "button";
    btnFormat.className = "btn";
    btnFormat.textContent = t.formatJson;
    btnFormat.addEventListener("click", () => {
      try {
        const parsed = validateAndNormalizeConfig(JSON.parse(textarea.value));
        textarea.value = JSON.stringify(parsed, null, 2);
        errBox.classList.add("hidden");
      } catch {
        errBox.textContent = t.errJsonInvalid;
        errBox.classList.remove("hidden");
      }
    });

    const btnCopy = document.createElement("button");
    btnCopy.type = "button";
    btnCopy.className = "btn";
    btnCopy.textContent = t.copy;
    btnCopy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(textarea.value);
        callbacks.onToast(t.toastCopied);
      } catch {
        textarea.select();
      }
    });

    const btnDownload = document.createElement("button");
    btnDownload.type = "button";
    btnDownload.className = "btn";
    btnDownload.textContent = t.exportShort;
    btnDownload.addEventListener("click", () => {
      try {
        const parsed = validateAndNormalizeConfig(JSON.parse(textarea.value));
        exportConfigAsJson(parsed);
      } catch {
        errBox.textContent = t.errJsonInvalid;
        errBox.classList.remove("hidden");
      }
    });

    const btnCancel = document.createElement("button");
    btnCancel.type = "button";
    btnCancel.className = "btn";
    btnCancel.textContent = t.cancel;
    btnCancel.addEventListener("click", closeModal);

    const btnApply = document.createElement("button");
    btnApply.type = "button";
    btnApply.className = "btn btn-primary";
    btnApply.textContent = t.apply;
    btnApply.addEventListener("click", async () => {
      try {
        const parsed = validateAndNormalizeConfig(JSON.parse(textarea.value));
        await callbacks.onReplaceConfig(parsed);
        closeModal();
      } catch {
        errBox.textContent = t.errJsonInvalid;
        errBox.classList.remove("hidden");
      }
    });

    bodyEl.replaceChildren(errBox, textarea);
    footerEl.replaceChildren(btnFormat, btnCopy, btnDownload, btnCancel, btnApply);
    showModalWithBackdrop();
    setTimeout(() => textarea.focus(), 20);
  }

  return {
    closeModal,
    isModalOpen,
    isPaletteStudioOpen,
    openLinkModal,
    openGroupModal,
    openWorkspaceModal,
    openPaletteModal,
    openSettingsModal,
    openJsonModal
  };
}
