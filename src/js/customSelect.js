/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 * Copyright (C) 2026 OrbTab Contributors
 *
 * Accessible custom glassmorphic select component with viewport-aware portal menu,
 * keyboard navigation, and optional theme/accent color dots.
 */

import { createUiIcon, svgEl } from "./icons.js";

let activeSelect = null;
let globalListenersBound = false;

export function hasOpenCustomSelect() {
  return Boolean(activeSelect);
}

export function closeAllCustomSelects(restoreFocus = false) {
  if (!activeSelect) return false;
  activeSelect.close(restoreFocus);
  return true;
}

function ensureGlobalListeners() {
  if (globalListenersBound) return;
  globalListenersBound = true;

  window.addEventListener(
    "pointerdown",
    (e) => {
      if (!activeSelect) return;
      if (activeSelect.containsEventTarget(e.target)) return;
      activeSelect.close(false);
    },
    true
  );

  window.addEventListener(
    "scroll",
    (e) => {
      if (!activeSelect) return;
      if (activeSelect.menuContains(e.target)) return;
      activeSelect.close(false);
    },
    true
  );

  window.addEventListener("resize", () => closeAllCustomSelects(false));
  window.addEventListener("blur", () => closeAllCustomSelects(false));

  window.addEventListener(
    "keydown",
    (e) => {
      if (!activeSelect) return;
      activeSelect.handleMenuKeyDown(e);
    },
    true
  );
}

function buildSwatchesNode(opt) {
  if (Array.isArray(opt.dots) && opt.dots.length > 0) {
    const dots = document.createElement("span");
    dots.className = "theme-preview-dots";
    opt.dots.forEach((c) => {
      const d = document.createElement("span");
      d.className = "theme-preview-dot";
      d.style.backgroundColor = c;
      dots.appendChild(d);
    });
    return dots;
  }
  if (opt.dot) {
    const d = document.createElement("span");
    d.className = "custom-select-dot";
    d.style.backgroundColor = opt.dot;
    return d;
  }
  return null;
}

export function createCustomSelect({
  options = [],
  value = "",
  onChange = null,
  ariaLabel = ""
} = {}) {
  ensureGlobalListeners();

  let items = Array.isArray(options) ? [...options] : [];
  let currentValue = String(value ?? "");
  if (!items.some((o) => String(o.value) === currentValue) && items.length > 0) {
    currentValue = String(items[0].value);
  }

  const wrap = document.createElement("div");
  wrap.className = "custom-select";

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "form-select custom-select-trigger";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  if (ariaLabel) {
    trigger.setAttribute("aria-label", ariaLabel);
  }

  const valWrap = document.createElement("span");
  valWrap.className = "custom-select-value";

  const chevron = document.createElement("span");
  chevron.className = "custom-select-chevron";
  chevron.setAttribute("aria-hidden", "true");
  chevron.appendChild(
    svgEl(
      "svg",
      {
        viewBox: "0 0 24 24",
        width: 15,
        height: 15,
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "2.1",
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
      },
      [svgEl("polyline", { points: "6 9 12 15 18 9" })]
    )
  );

  trigger.append(valWrap, chevron);
  wrap.appendChild(trigger);

  let menuEl = null;
  let optionBtns = [];
  let focusedIdx = -1;

  const renderTrigger = () => {
    const selected = items.find((o) => String(o.value) === currentValue) || items[0] || null;
    valWrap.replaceChildren();
    if (!selected) return;
    const sw = buildSwatchesNode(selected);
    if (sw) valWrap.appendChild(sw);
    const txt = document.createElement("span");
    txt.className = "custom-select-text";
    txt.textContent = selected.label;
    valWrap.appendChild(txt);
  };

  const setFocusedIndex = (idx) => {
    if (optionBtns.length === 0) {
      focusedIdx = -1;
      return;
    }
    const clamped = ((idx % optionBtns.length) + optionBtns.length) % optionBtns.length;
    focusedIdx = clamped;
    optionBtns.forEach((b, i) => b.classList.toggle("is-focused", i === clamped));
    optionBtns[clamped]?.scrollIntoView({ block: "nearest" });
  };

  const closeMenu = (restoreFocus = false) => {
    if (!menuEl) return;
    menuEl.remove();
    menuEl = null;
    optionBtns = [];
    focusedIdx = -1;
    trigger.classList.remove("is-open");
    trigger.setAttribute("aria-expanded", "false");
    if (activeSelect === controller) {
      activeSelect = null;
    }
    if (restoreFocus && trigger.isConnected) {
      trigger.focus();
    }
  };

  const commitValue = (nextVal, emit = true) => {
    const nextStr = String(nextVal);
    const changed = nextStr !== currentValue;
    currentValue = nextStr;
    renderTrigger();
    closeMenu(true);
    if (emit && changed) {
      wrap.dispatchEvent(new Event("change", { bubbles: true }));
      onChange?.(currentValue);
    }
  };

  const openMenu = () => {
    if (items.length === 0) return;
    if (activeSelect && activeSelect !== controller) {
      activeSelect.close(false);
    }
    if (menuEl) {
      closeMenu(false);
      return;
    }

    menuEl = document.createElement("div");
    menuEl.className = "custom-select-menu";
    menuEl.setAttribute("role", "listbox");

    optionBtns = items.map((opt, idx) => {
      const isSelected = String(opt.value) === currentValue;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `custom-select-option${isSelected ? " is-selected" : ""}`;
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", String(isSelected));

      const left = document.createElement("span");
      left.className = "custom-select-option-main";
      const sw = buildSwatchesNode(opt);
      if (sw) left.appendChild(sw);

      const lbl = document.createElement("span");
      lbl.className = "custom-select-option-label";
      lbl.textContent = opt.label;
      left.appendChild(lbl);

      btn.appendChild(left);
      if (isSelected) {
        const chk = document.createElement("span");
        chk.className = "custom-select-check";
        chk.appendChild(createUiIcon("check", 14));
        btn.appendChild(chk);
      }

      btn.addEventListener("pointerenter", () => setFocusedIndex(idx));
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        commitValue(opt.value, true);
      });
      menuEl.appendChild(btn);
      return btn;
    });

    const rect = trigger.getBoundingClientRect();
    const vpW = window.innerWidth;
    const vpH = window.innerHeight;
    const spaceBelow = vpH - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
    const availH = openAbove ? spaceAbove : spaceBelow;
    const maxH = Math.max(120, Math.min(280, availH));
    const width = Math.min(vpW - 20, Math.max(rect.width, 160));
    const left = Math.max(10, Math.min(rect.left, vpW - width - 10));

    menuEl.style.width = `${width}px`;
    menuEl.style.left = `${left}px`;
    menuEl.style.maxHeight = `${maxH}px`;

    if (openAbove) {
      menuEl.classList.add("is-above");
      menuEl.style.bottom = `${Math.max(10, vpH - rect.top + 6)}px`;
    } else {
      menuEl.style.top = `${Math.max(10, rect.bottom + 6)}px`;
    }

    document.body.appendChild(menuEl);
    trigger.classList.add("is-open");
    trigger.setAttribute("aria-expanded", "true");
    activeSelect = controller;

    const selIdx = Math.max(
      0,
      items.findIndex((o) => String(o.value) === currentValue)
    );
    setFocusedIndex(selIdx);
  };

  const controller = {
    close: closeMenu,
    containsEventTarget: (target) =>
      Boolean(wrap.contains(target) || (menuEl && menuEl.contains(target))),
    menuContains: (target) =>
      Boolean(menuEl && (menuEl === target || menuEl.contains(target))),
    handleMenuKeyDown: (e) => {
      if (!menuEl) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocusedIndex(focusedIdx + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusedIndex(focusedIdx - 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        setFocusedIndex(0);
      } else if (e.key === "End") {
        e.preventDefault();
        setFocusedIndex(optionBtns.length - 1);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (focusedIdx >= 0 && items[focusedIdx]) {
          commitValue(items[focusedIdx].value, true);
        } else {
          closeMenu(true);
        }
      } else if (e.key === "Tab") {
        closeMenu(false);
      }
    }
  };

  trigger.addEventListener("click", (e) => {
    e.stopPropagation();
    if (menuEl) closeMenu(false);
    else openMenu();
  });

  trigger.addEventListener("keydown", (e) => {
    if (!menuEl && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      openMenu();
    }
  });

  Object.defineProperty(wrap, "value", {
    get: () => currentValue,
    set: (v) => {
      const next = String(v ?? "");
      if (items.some((o) => String(o.value) === next)) {
        currentValue = next;
        renderTrigger();
      }
    }
  });

  wrap.setOptions = (newOptions, nextValue) => {
    items = Array.isArray(newOptions) ? [...newOptions] : [];
    if (nextValue !== undefined) currentValue = String(nextValue);
    if (!items.some((o) => String(o.value) === currentValue) && items.length > 0) {
      currentValue = String(items[0].value);
    }
    renderTrigger();
  };

  renderTrigger();
  return wrap;
}
