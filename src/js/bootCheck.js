/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 * Copyright (C) 2026 OrbTab Contributors
 */
(function () {
  const errors = [];
  window.addEventListener("error", (e) => {
    errors.push(`${e.message || "Error"} (${e.filename || ""}:${e.lineno || ""})`);
  });
  window.addEventListener("unhandledrejection", (e) => {
    errors.push(String(e.reason?.message || e.reason || "Promise rejection"));
  });

  setTimeout(() => {
    if (document.documentElement.classList.contains("orb-booted")) {
      return;
    }
    const guard = document.querySelector(".boot-guard");
    if (!guard || location.protocol === "file:") {
      return;
    }
    const detail = errors.length
      ? errors.join(" | ")
      : "Module failed to initialize (check browser DevTools Console F12).";
    guard.textContent = `OrbTab boot error [${location.protocol}]: ${detail}`;
  }, 550);
})();
