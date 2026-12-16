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

import { createUiIcon } from "./icons.js";

export function createContextMenu() {
  const menu = document.createElement("div");
  menu.className = "context-menu hidden";
  menu.setAttribute("role", "menu");
  document.body.appendChild(menu);

  function close() {
    if (!menu.classList.contains("hidden")) {
      menu.classList.add("hidden");
      menu.replaceChildren();
    }
  }

  function open(clientX, clientY, entries) {
    const frag = document.createDocumentFragment();
    entries.forEach((entry) => {
      if (entry.type === "sep") {
        const sep = document.createElement("div");
        sep.className = "context-sep";
        frag.appendChild(sep);
        return;
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `context-item${entry.danger ? " is-danger" : ""}`;
      btn.setAttribute("role", "menuitem");

      const ic = document.createElement("span");
      ic.className = "context-item-icon";
      if (entry.icon) {
        ic.appendChild(createUiIcon(entry.icon, 15));
      }

      const lbl = document.createElement("span");
      lbl.className = "context-item-label";
      lbl.textContent = entry.label;

      btn.append(ic, lbl);

      if (entry.shortcut) {
        const sc = document.createElement("span");
        sc.className = "context-shortcut";
        sc.textContent = entry.shortcut;
        btn.appendChild(sc);
      }

      btn.addEventListener("click", async () => {
        close();
        await entry.onClick?.();
      });
      frag.appendChild(btn);
    });

    menu.replaceChildren(frag);
    menu.classList.remove("hidden");

    const pad = 10;
    const rect = menu.getBoundingClientRect();
    let x = clientX;
    let y = clientY;
    if (x + rect.width + pad > window.innerWidth) {
      x = Math.max(pad, window.innerWidth - rect.width - pad);
    }
    if (y + rect.height + pad > window.innerHeight) {
      y = Math.max(pad, window.innerHeight - rect.height - pad);
    }
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;
  }

  document.addEventListener("pointerdown", (e) => {
    if (!menu.contains(e.target)) {
      close();
    }
  });
  window.addEventListener("scroll", close, { passive: true });
  window.addEventListener("resize", close);
  window.addEventListener("blur", close);

  return { open, close, isOpen: () => !menu.classList.contains("hidden") };
}
