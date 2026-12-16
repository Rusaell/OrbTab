/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 * Copyright (C) 2026 OrbTab Contributors
 *
 * 7-step Setup Wizard with smooth animated height adaptation, full-step space grid,
 * dual-slot system theme selection, offline wallpaper setup, and zero-flicker widgets.
 */

import { SEARCH_ENGINES, getActiveWorkspace, getAllThemes, normalizeUrl } from "./config.js";
import { closeAllCustomSelects, createCustomSelect, hasOpenCustomSelect } from "./customSelect.js";
import { getT } from "./i18n.js";

export function createWizardController(callbacks) {
  const overlay = document.getElementById("modal-overlay");
  const backdropLayer = document.getElementById("modal-backdrop-layer");
  const card = document.getElementById("modal-card");
  const titleEl = document.getElementById("modal-title");
  const bodyEl = document.getElementById("modal-body");
  const footerEl = document.getElementById("modal-footer");
  const closeBtn = document.getElementById("modal-close-btn");

  const TOTAL_STEPS = 7;
  let step = 1;
  let prevStep = 1;
  let isOpen = false;
  let isFirstRunMode = false;
  let advancedThemeOpen = false;
  let justOpenedAdv = false;

  let spaceCanvasRaf = null;
  let spaceResizeObserver = null;
  let spaceShocks = [];
  let heightAnimTimer = null;

  let tiltPreviewEnabled = true;
  let tiltPreviewStrength = 1.0;
  let tiltWinBound = false;
  let winCursorActive = false;
  let winMouseX = window.innerWidth * 0.5;
  let winMouseY = window.innerHeight * 0.5;
  let tiltSmoothX = winMouseX;
  let tiltSmoothY = winMouseY;

  const onWinTiltMove = (e) => {
    winCursorActive = true;
    winMouseX = e.clientX;
    winMouseY = e.clientY;
  };
  const onWinTiltLeave = () => {
    winCursorActive = false;
  };
  const stopTiltPreview = () => {
    if (tiltWinBound) {
      tiltWinBound = false;
      window.removeEventListener("pointermove", onWinTiltMove);
      document.documentElement.removeEventListener("mouseleave", onWinTiltLeave);
      window.removeEventListener("blur", onWinTiltLeave);
    }
    card.querySelectorAll(".wizard-tilt-target").forEach((el) => {
      el.style.transform = "";
    });
  };

  const getCardRect = () => card.getBoundingClientRect();

  const makeField = (labelText, control) => {
    const wrap = document.createElement("div");
    wrap.className = "form-field";
    const lbl = document.createElement("label");
    lbl.className = "form-label";
    lbl.textContent = labelText;
    wrap.append(lbl, control);
    return wrap;
  };

  const makeToggle = (labelText, checked, onChange) => {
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
  };

  const stopSpaceCanvas = () => {
    if (spaceCanvasRaf) {
      cancelAnimationFrame(spaceCanvasRaf);
      spaceCanvasRaf = null;
    }
    if (spaceResizeObserver) {
      spaceResizeObserver.disconnect();
      spaceResizeObserver = null;
    }
    spaceShocks.length = 0;
  };

  const suspendForSubModal = () => {
    closeAllCustomSelects();
    if (!isOpen) return;
    isOpen = false;
    clearTimeout(heightAnimTimer);
    stopSpaceCanvas();
    stopTiltPreview();
    callbacks.onWizardOrbit(false, null);
    overlay.classList.remove("is-wizard-overlay", "is-wizard-closing");
    card.classList.remove("is-wizard-card");
    card.style.height = "";
    card.style.transition = "";
    card.onpointermove = null;
    card.onpointerleave = null;
  };

  const closeSmoothly = async (onComplete) => {
    closeAllCustomSelects();
    if (!isOpen) return;
    isOpen = false;
    clearTimeout(heightAnimTimer);
    stopSpaceCanvas();
    stopTiltPreview();
    callbacks.onWizardOrbit(false, null);
    backdropLayer?.classList.add("hidden");
    backdropLayer?.classList.remove("is-wizard");
    overlay.classList.add("is-wizard-closing");
    await new Promise((r) => setTimeout(r, 240));
    overlay.classList.add("hidden");
    overlay.classList.remove("is-wizard-overlay", "is-wizard-closing");
    card.classList.remove("is-wizard-card", "is-wide");
    card.style.height = "";
    card.style.transition = "";
    card.onpointermove = null;
    card.onpointerleave = null;
    bodyEl.replaceChildren();
    footerEl.replaceChildren();
    if (onComplete) await onComplete();
  };

  const triggerSpaceShock = (canvasEl, cx, cy, mode, strength) => {
    if (!mode || mode === "off" || !Number.isFinite(cx) || !Number.isFinite(cy)) return;
    const dur = mode === "tremor" ? 0.45 : mode === "elastic" ? 0.75 : 0.65;
    const hostW = canvasEl.parentElement?.clientWidth || 700;
    const hostH = canvasEl.parentElement?.clientHeight || 500;
    spaceShocks.push({
      x: cx,
      y: cy,
      mode,
      r: 0,
      maxR: Math.max(hostW, hostH) * 0.68,
      age: 0,
      duration: dur,
      strength: Math.min(2.0, Math.max(0.1, Number(strength) || 0.5))
    });
    if (spaceShocks.length > 6) spaceShocks.shift();
  };

  const updateWizardTiltFrame = (dt) => {
    if (!isOpen || step !== 4 || !tiltPreviewEnabled || hasOpenCustomSelect()) return;

    const corePos = callbacks.getCorePosition?.();
    const goalX = winCursorActive ? winMouseX : (corePos ? corePos.x : window.innerWidth * 0.5);
    const goalY = winCursorActive ? winMouseY : (corePos ? corePos.y : window.innerHeight * 0.5);
    const lerp = winCursorActive ? Math.min(1, 0.24 * dt) : Math.min(1, 0.07 * dt);
    tiltSmoothX += (goalX - tiltSmoothX) * lerp;
    tiltSmoothY += (goalY - tiltSmoothY) * lerp;

    const maxAngle = 8.0 * Math.min(2.0, Math.max(0.1, tiltPreviewStrength));
    card.querySelectorAll(".wizard-tilt-target").forEach((el) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width * 0.5;
      const cy = r.top + r.height * 0.5;
      const dx = tiltSmoothX - cx;
      const dy = tiltSmoothY - cy;
      const dist3D = Math.hypot(dx, dy, 380);
      const rx = (-(dy / dist3D) * maxAngle).toFixed(2);
      const ry = ((dx / dist3D) * maxAngle).toFixed(2);
      el.style.transform = `perspective(1600px) rotateX(${rx}deg) rotateY(${ry}deg)`;
    });
  };

  const startSpaceStepCanvas = (canvasEl, gridStyle, shockMode, shockStrength, gridOpacity = 0.25) => {
    stopSpaceCanvas();
    const ctx = canvasEl.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    const resizeCanvas = () => {
      const parent = canvasEl.parentElement;
      const nextW = parent ? parent.clientWidth : 700;
      const nextH = parent ? parent.clientHeight : 500;
      if (nextW <= 0 || nextH <= 0 || (nextW === w && nextH === h)) return;
      const dpr = callbacks.getConfig().settings.bootOptLowDpr ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      w = nextW;
      h = nextH;
      canvasEl.width = Math.floor(w * dpr);
      canvasEl.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeCanvas();

    if (typeof ResizeObserver === "function" && canvasEl.parentElement) {
      spaceResizeObserver = new ResizeObserver(resizeCanvas);
      spaceResizeObserver.observe(canvasEl.parentElement);
    }

    const cs = getComputedStyle(document.documentElement);
    const rawGrid = cs.getPropertyValue("--grid-rgba").trim();
    const m = rawGrid.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    const gridRgb = m ? `${m[1]}, ${m[2]}, ${m[3]}` : "148, 163, 184";
    const warpRgb = cs.getPropertyValue("--grid-warp-rgb").trim() || "56, 189, 248";
    const coreSecRgb = cs.getPropertyValue("--core-sec-rgb").trim() || "167, 139, 250";
    const visAlpha = Math.max(0.16, Math.min(0.45, gridOpacity * 0.65));
    const strokeColor = `rgba(${gridRgb}, ${visAlpha.toFixed(3)})`;
    const dotColor = `rgba(${gridRgb}, ${Math.min(0.65, visAlpha * 1.45).toFixed(3)})`;
    const warpColor = cs.getPropertyValue("--accent-primary").trim() || "#38bdf8";

    const WARP_R = 250;
    const WARP_STRENGTH = 0.28;
    const makeWellGrad = () => {
      const g = ctx.createRadialGradient(0, 0, 10, 0, 0, WARP_R * 0.94);
      g.addColorStop(0, `rgba(${warpRgb}, 0.72)`);
      g.addColorStop(0.45, `rgba(${coreSecRgb}, 0.30)`);
      g.addColorStop(1, `rgba(${warpRgb}, 0)`);
      return g;
    };
    const wellGrad = makeWellGrad();
    const strokeWellOverlay = (gx, gy) => {
      ctx.save();
      ctx.translate(gx, gy);
      ctx.strokeStyle = wellGrad;
      ctx.stroke();
      ctx.restore();
    };

    triggerSpaceShock(canvasEl, w * 0.5, h * 0.42, shockMode, shockStrength);

    const warpPt = [0, 0];
    const computeWarp = (px, py, gx, gy, withWell) => {
      let wx = px;
      let wy = py;

      if (withWell) {
        const dx = px - gx;
        const dy = py - gy;
        const distSq = dx * dx + dy * dy;
        const rSq = WARP_R * WARP_R;
        if (distSq < rSq && distSq > 0.001) {
          const dist = Math.sqrt(distSq);
          const t = 1 - dist / WARP_R;
          const wPull = t * t * (3 - 2 * t);
          const pull = WARP_STRENGTH * wPull;
          wx -= dx * pull;
          wy -= dy * pull;
        }
      }

      for (let i = 0; i < spaceShocks.length; i += 1) {
        const s = spaceShocks[i];
        const dx = px - s.x;
        const dy = py - s.y;
        const distSq = dx * dx + dy * dy;
        if (distSq >= s.maxR * s.maxR || distSq < 0.001) continue;
        const dist = Math.sqrt(distSq);
        const decay = 1 - s.age / s.duration;
        const amp = 14 * s.strength * decay * decay;

        if (s.mode === "ripple") {
          const band = 72;
          const diff = dist - s.r;
          if (Math.abs(diff) < band) {
            const norm = diff / band;
            const wave = Math.cos(norm * Math.PI * 0.5) * Math.sin(norm * Math.PI);
            const disp = wave * amp * 1.2;
            wx += (dx / dist) * disp;
            wy += (dy / dist) * disp;
          }
        } else if (s.mode === "tremor") {
          const falloff = 1 - dist / s.maxR;
          wx += Math.sin(s.age * 54 + dist * 0.08) * falloff * amp * 0.72;
          wy += Math.cos(s.age * 47 - dist * 0.07) * falloff * amp * 0.72;
        } else if (s.mode === "pulse-wave") {
          const falloff = 1 - dist / s.maxR;
          const env = falloff * falloff;
          const bounce = Math.sin(s.age * 18) * Math.exp(-s.age * 3.8);
          const push = (0.45 + bounce) * amp * env * 1.35;
          wx += (dx / dist) * push;
          wy += (dy / dist) * push;
        } else if (s.mode === "elastic") {
          const falloff = 1 - dist / s.maxR;
          const ripple = Math.sin(dist * 0.06 - s.age * 24) * falloff * amp * 0.85;
          wx += (dx / dist) * ripple;
          wy += (dy / dist) * ripple;
        }
      }
      warpPt[0] = wx;
      warpPt[1] = wy;
      return warpPt;
    };

    let lastTs = performance.now();
    const draw = (now) => {
      if (!isOpen || step !== 4) {
        spaceCanvasRaf = null;
        return;
      }
      resizeCanvas();
      const rawDtMs = Math.min(48, Math.max(4, now - lastTs));
      const dtSec = rawDtMs / 1000;
      const dt = rawDtMs / 16.667;
      lastTs = now;

      updateWizardTiltFrame(dt);

      ctx.clearRect(0, 0, w, h);

      for (let i = spaceShocks.length - 1; i >= 0; i -= 1) {
        const s = spaceShocks[i];
        s.age += dtSec;
        s.r = (s.age / s.duration) * s.maxR;
        if (s.age >= s.duration) spaceShocks.splice(i, 1);
      }

      const cRect = canvasEl.getBoundingClientRect();
      const corePos = callbacks.getCorePosition?.();
      const gx = corePos ? corePos.x - cRect.left : -9999;
      const gy = corePos ? corePos.y - cRect.top : -9999;
      const withWell = Boolean(corePos) && callbacks.getConfig().settings.animations !== false;

      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = dotColor;
      ctx.lineWidth = 1;

      if (gridStyle === "dots") {
        const stepPx = 28;
        ctx.beginPath();
        for (let x = -stepPx * 2; x <= w + stepPx * 2; x += stepPx) {
          for (let y = -stepPx * 2; y <= h + stepPx * 2; y += stepPx) {
            if (withWell && (x - gx) ** 2 + (y - gy) ** 2 < WARP_R * WARP_R) continue;
            const [wx, wy] = computeWarp(x, y, gx, gy, false);
            if (wx < -4 || wx > w + 4 || wy < -4 || wy > h + 4) continue;
            ctx.moveTo(wx + 1.35, wy);
            ctx.arc(wx, wy, 1.35, 0, Math.PI * 2);
          }
        }
        ctx.fill();

        if (withWell) {
          ctx.fillStyle = `rgba(${warpRgb}, 0.72)`;
          ctx.beginPath();
          for (let x = -stepPx * 2; x <= w + stepPx * 2; x += stepPx) {
            for (let y = -stepPx * 2; y <= h + stepPx * 2; y += stepPx) {
              const d = Math.hypot(x - gx, y - gy);
              if (d >= WARP_R) continue;
              const t = 1 - d / WARP_R;
              const [wx, wy] = computeWarp(x, y, gx, gy, true);
              if (wx < -4 || wx > w + 4 || wy < -4 || wy > h + 4) continue;
              const rad = 1.35 + t * 1.45;
              ctx.moveTo(wx + rad, wy);
              ctx.arc(wx, wy, rad, 0, Math.PI * 2);
            }
          }
          ctx.fill();
        }
      } else if (gridStyle === "hex") {
        const rHex = 26;
        const wHex = Math.sqrt(3) * rHex;
        const rowH = 1.5 * rHex;
        const tracePt = (px, py, move) => {
          const [wx, wy] = computeWarp(px, py, gx, gy, withWell);
          if (move) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        };
        const drawHexPass = (onlyWell) => {
          ctx.beginPath();
          for (let row = -3; row <= Math.ceil(h / rowH) + 3; row += 1) {
            const cy = row * rowH;
            const offX = row % 2 !== 0 ? wHex * 0.5 : 0;
            for (let col = -3; col <= Math.ceil(w / wHex) + 3; col += 1) {
              const cx = col * wHex + offX;
              if (onlyWell && (cx - gx) ** 2 + (cy - gy) ** 2 > (WARP_R + 52) ** 2) continue;
              tracePt(cx - wHex * 0.5, cy - rHex * 0.5, true);
              tracePt(cx, cy - rHex, false);
              tracePt(cx + wHex * 0.5, cy - rHex * 0.5, false);
              tracePt(cx + wHex * 0.5, cy + rHex * 0.5, false);
            }
          }
          if (onlyWell) strokeWellOverlay(gx, gy);
          else ctx.stroke();
        };
        drawHexPass(false);
        if (withWell) {
          ctx.lineWidth = 1.15;
          drawHexPass(true);
        }
      } else if (gridStyle === "triangle") {
        const side = 42;
        const rowH = side * (Math.sqrt(3) * 0.5);
        const seg = 14;
        const s3 = Math.sqrt(3);
        const drawTriPass = (onlyWell) => {
          ctx.beginPath();
          for (let y = -rowH * 2; y <= h + rowH * 2; y += rowH) {
            if (onlyWell && Math.abs(y - gy) > WARP_R) continue;
            for (let x = -side * 2; x <= w + side * 2; x += seg) {
              const [wx, wy] = computeWarp(x, y, gx, gy, withWell);
              if (x === -side * 2) ctx.moveTo(wx, wy);
              else ctx.lineTo(wx, wy);
            }
          }
          for (let x = -side * 4; x <= w + side * 4; x += side) {
            for (let y = -rowH * 2; y <= h + rowH * 2; y += seg) {
              const [wx, wy] = computeWarp(x + y / s3, y, gx, gy, withWell);
              if (y === -rowH * 2) ctx.moveTo(wx, wy);
              else ctx.lineTo(wx, wy);
            }
            for (let y = -rowH * 2; y <= h + rowH * 2; y += seg) {
              const [wx, wy] = computeWarp(x - y / s3, y, gx, gy, withWell);
              if (y === -rowH * 2) ctx.moveTo(wx, wy);
              else ctx.lineTo(wx, wy);
            }
          }
          if (onlyWell) strokeWellOverlay(gx, gy);
          else ctx.stroke();
        };
        drawTriPass(false);
        if (withWell) {
          ctx.lineWidth = 1.15;
          drawTriPass(true);
        }
      } else if (gridStyle === "polar") {
        const cx = w * 0.5;
        const cy = h * 0.45;
        const maxR = Math.hypot(w, h) * 0.65;
        const drawPolarPass = (onlyWell) => {
          ctx.beginPath();
          for (let rad = 32; rad <= maxR; rad += 38) {
            const segs = 48;
            for (let i = 0; i <= segs; i += 1) {
              const a = (i / segs) * Math.PI * 2;
              const [wx, wy] = computeWarp(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, gx, gy, withWell);
              if (i === 0) ctx.moveTo(wx, wy);
              else ctx.lineTo(wx, wy);
            }
          }
          for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
            const ca = Math.cos(a);
            const sa = Math.sin(a);
            for (let r = 0; r <= maxR; r += 16) {
              const [wx, wy] = computeWarp(cx + ca * r, cy + sa * r, gx, gy, withWell);
              if (r === 0) ctx.moveTo(wx, wy);
              else ctx.lineTo(wx, wy);
            }
          }
          if (onlyWell) strokeWellOverlay(gx, gy);
          else ctx.stroke();
        };
        drawPolarPass(false);
        if (withWell) {
          ctx.lineWidth = 1.15;
          drawPolarPass(true);
        }
      } else if (gridStyle !== "none") {
        const stepPx = 36;
        const seg = 14;
        const drawSquarePass = (onlyWell) => {
          ctx.beginPath();
          for (let x = -stepPx * 2; x <= w + stepPx * 2; x += stepPx) {
            if (onlyWell && Math.abs(x - gx) > WARP_R) continue;
            for (let y = -stepPx * 2; y <= h + stepPx * 2; y += seg) {
              const [wx, wy] = computeWarp(x, y, gx, gy, withWell);
              if (y === -stepPx * 2) ctx.moveTo(wx, wy);
              else ctx.lineTo(wx, wy);
            }
          }
          for (let y = -stepPx * 2; y <= h + stepPx * 2; y += stepPx) {
            if (onlyWell && Math.abs(y - gy) > WARP_R) continue;
            for (let x = -stepPx * 2; x <= w + stepPx * 2; x += seg) {
              const [wx, wy] = computeWarp(x, y, gx, gy, withWell);
              if (x === -stepPx * 2) ctx.moveTo(wx, wy);
              else ctx.lineTo(wx, wy);
            }
          }
          if (onlyWell) strokeWellOverlay(gx, gy);
          else ctx.stroke();
        };
        drawSquarePass(false);
        if (withWell) {
          ctx.lineWidth = 1.15;
          drawSquarePass(true);
        }
      }

      for (let i = 0; i < spaceShocks.length; i += 1) {
        const s = spaceShocks[i];
        if (s.mode === "tremor") continue;
        const decay = 1 - s.age / s.duration;
        const alpha = decay * decay * Math.min(0.68, 0.30 * s.strength);
        ctx.strokeStyle = warpColor;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = s.mode === "pulse-wave" ? 2.2 : 1.7;
        ctx.beginPath();
        ctx.arc(s.x, s.y, Math.max(4, s.r), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      spaceCanvasRaf = requestAnimationFrame(draw);
    };
    spaceCanvasRaf = requestAnimationFrame(draw);
  };

  const bind3DTiltPreview = (cardEl, tiltEnabled, strength = 1.0) => {
    tiltPreviewEnabled = Boolean(tiltEnabled);
    tiltPreviewStrength = strength;

    if (!tiltPreviewEnabled) {
      stopTiltPreview();
      return;
    }

    if (!tiltWinBound) {
      tiltWinBound = true;
      window.addEventListener("pointermove", onWinTiltMove, { passive: true });
      document.documentElement.addEventListener("mouseleave", onWinTiltLeave);
      window.addEventListener("blur", onWinTiltLeave);
    }
  };

  const animateHeightChange = (renderFn) => {
    clearTimeout(heightAnimTimer);
    const prevTransition = card.style.transition;
    card.style.transition = "none";
    const startH = card.offsetHeight;

    renderFn();
    card.style.height = "auto";
    const endH = card.offsetHeight;

    if (startH > 50 && Math.abs(startH - endH) > 2) {
      card.style.height = `${startH}px`;
      void card.offsetHeight;
      card.style.transition = prevTransition || "";
      card.style.height = `${endH}px`;
      heightAnimTimer = setTimeout(() => {
        if (isOpen) {
          card.style.transition = "none";
          card.style.height = "auto";
          void card.offsetHeight;
          card.style.transition = prevTransition || "";
        }
      }, 320);
    } else {
      card.style.height = "auto";
      void card.offsetHeight;
      card.style.transition = prevTransition || "";
    }
  };

  const goToStep = (targetStep) => {
    if (targetStep === step) return;
    closeAllCustomSelects();
    prevStep = step;
    step = targetStep;
    animateHeightChange(() => renderStep(true));
  };

  const renderStep = (animateSlide = false) => {
    if (!isOpen) return;
    const cfg = callbacks.getConfig();
    const s = cfg.settings;
    const ws = getActiveWorkspace(cfg);
    const t = getT(s.locale);
    const w = t.wizard;
    const sysDark = callbacks.getSystemIsDark();

    const prevContentEl = bodyEl.querySelector(".wizard-step-content");
    const prevScrollTop = !animateSlide && prevContentEl ? prevContentEl.scrollTop : 0;

    stopSpaceCanvas();
    card.classList.add("is-wizard-card", "is-wide");

    const animDir = animateSlide ? (step >= prevStep ? "slide-next" : "slide-prev") : "";

    // Header: step of X + clickable dots
    const progress = document.createElement("div");
    progress.className = "wizard-progress-wrap";

    const stepLbl = document.createElement("span");
    stepLbl.className = "wizard-step-label";
    stepLbl.textContent = w.stepOf(step, TOTAL_STEPS);

    const dots = document.createElement("div");
    dots.className = "wizard-dots";
    for (let i = 1; i <= TOTAL_STEPS; i += 1) {
      const d = document.createElement("button");
      d.type = "button";
      d.className = `wizard-dot${i === step ? " is-active" : i < step ? " is-done" : ""}`;
      d.title = w.stepOf(i, TOTAL_STEPS);
      d.setAttribute("aria-label", w.stepOf(i, TOTAL_STEPS));
      d.addEventListener("click", () => goToStep(i));
      dots.appendChild(d);
    }
    progress.append(stepLbl, dots);

    const content = document.createElement("div");
    content.className = animDir ? `wizard-step-content ${animDir}` : "wizard-step-content";
    content.appendChild(progress);

    let step4Canvas = null;

    if (step === 1) {
      titleEl.textContent = w.s1Title;
      stopTiltPreview();

      const lead = document.createElement("p");
      lead.className = "wizard-lead";
      lead.textContent = w.s1Lead;
      const hint = document.createElement("p");
      hint.className = "wizard-hint";
      hint.textContent = w.s1Hint;

      const langGrid = document.createElement("div");
      langGrid.className = "wizard-choice-grid";
      [
        ["ru", "Русский"],
        ["en", "English"]
      ].forEach(([code, lbl]) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `wizard-choice-btn${s.locale === code ? " is-active" : ""}`;
        b.textContent = lbl;
        b.addEventListener("click", async () => {
          await callbacks.onPatchSettings({ locale: code });
          animateHeightChange(() => renderStep(false));
        });
        langGrid.appendChild(b);
      });

      content.append(lead, hint, makeField(w.s1Lang, langGrid));
    } else if (step === 2) {
      // Step 2: Full theme system & manual configuration
      titleEl.textContent = w.s2Title;
      stopTiltPreview();

      const lead = document.createElement("p");
      lead.className = "wizard-lead";
      lead.textContent = w.s2Lead;

      const isSystem = s.themeMode === "system";
      const isGen = s.rotationTrigger !== "off" && s.rotationSource === "generate";

      const modeTabs = document.createElement("div");
      modeTabs.className = "segmented-tabs";
      const bSys = document.createElement("button");
      bSys.type = "button";
      bSys.className = `segmented-tab${isSystem ? " is-active" : ""}`;
      bSys.textContent = w.s2ModeSystem;
      bSys.addEventListener("click", async () => {
        if (!isSystem) {
          await callbacks.onPatchSettings({ themeMode: "system" });
          animateHeightChange(() => renderStep(false));
        }
      });
      const bMan = document.createElement("button");
      bMan.type = "button";
      bMan.className = `segmented-tab${!isSystem ? " is-active" : ""}`;
      bMan.textContent = w.s2ModeManual;
      bMan.addEventListener("click", async () => {
        if (isSystem) {
          await callbacks.onPatchSettings({ themeMode: "manual" });
          animateHeightChange(() => renderStep(false));
        }
      });
      modeTabs.append(bSys, bMan);

      const sourceTabs = document.createElement("div");
      sourceTabs.className = "segmented-tabs";
      const bGen = document.createElement("button");
      bGen.type = "button";
      bGen.className = `segmented-tab${isGen ? " is-active" : ""}`;
      bGen.textContent = w.s2SourceGen;
      bGen.addEventListener("click", async () => {
        if (!isGen) {
          await callbacks.onPatchSettings({ rotationTrigger: "on-open", rotationSource: "generate" });
          animateHeightChange(() => renderStep(false));
        }
      });
      const bList = document.createElement("button");
      bList.type = "button";
      bList.className = `segmented-tab${!isGen ? " is-active" : ""}`;
      bList.textContent = w.s2SourceList;
      bList.addEventListener("click", async () => {
        if (isGen) {
          await callbacks.onPatchSettings({ rotationTrigger: "off" });
          animateHeightChange(() => renderStep(false));
        }
      });
      sourceTabs.append(bGen, bList);

      content.append(lead, modeTabs, sourceTabs);

      if (isGen) {
        const genPanel = document.createElement("div");
        genPanel.className = "rotation-panel";

        if (isSystem) {
          const sysBadge = document.createElement("div");
          sysBadge.className = "auto-status-banner";
          sysBadge.textContent = `${w.s2SysStatus(sysDark)} · ${
            s.locale === "en"
              ? `palette adapts to ${sysDark ? "dark" : "light"} OS mode`
              : `палитра подбирается под ${sysDark ? "тёмную" : "светлую"} тему ОС`
          }`;
          genPanel.appendChild(sysBadge);
        } else {
          const toneTabs = document.createElement("div");
          toneTabs.className = "segmented-tabs";
          [
            ["dark", t.genToneDark],
            ["light", t.genToneLight],
            ["both", t.genToneBoth]
          ].forEach(([val, lbl]) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `segmented-tab${(s.genTone || "dark") === val ? " is-active" : ""}`;
            btn.textContent = lbl;
            btn.addEventListener("click", async () => {
              await callbacks.onPatchSettings({ genTone: val });
              animateHeightChange(() => renderStep(false));
            });
            toneTabs.appendChild(btn);
          });
          genPanel.appendChild(makeField(w.s2ToneLbl, toneTabs));
        }

        const btnGenNow = document.createElement("button");
        btnGenNow.type = "button";
        btnGenNow.className = "btn btn-primary";
        btnGenNow.textContent = w.s2GenNow;
        btnGenNow.addEventListener("click", async () => {
          await callbacks.onGenerateThemeNow();
          animateHeightChange(() => renderStep(false));
        });
        genPanel.appendChild(btnGenNow);
        content.appendChild(genPanel);
      } else if (isSystem) {
        // System Mode with Theme List: Dual-Slot dark/light selectors
        const dualPanel = document.createElement("div");
        dualPanel.className = "rotation-panel";

        const sysBanner = document.createElement("div");
        sysBanner.className = "auto-status-banner";
        sysBanner.textContent = `${w.s2SysStatus(sysDark)} · ${
          s.locale === "en"
            ? `${sysDark ? "dark" : "light"} slot active`
            : `сейчас активна ${sysDark ? "тёмная" : "светлая"} тема`
        }`;
        dualPanel.appendChild(sysBanner);

        const allThemes = getAllThemes(cfg);
        const darkOptions = allThemes.filter((th) => th.role === "dark" || th.role === "neutral");
        const lightOptions = allThemes.filter((th) => th.role === "light" || th.role === "neutral");

        const selDark = createCustomSelect({
          options: darkOptions.map((th) => ({
            value: th.id,
            label: th.name,
            dots: th.dots
          })),
          value: s.darkThemeId,
          onChange: async (val) => {
            await callbacks.onPatchSettings({ darkThemeId: val });
            animateHeightChange(() => renderStep(false));
          }
        });

        const selLight = createCustomSelect({
          options: lightOptions.map((th) => ({
            value: th.id,
            label: th.name,
            dots: th.dots
          })),
          value: s.lightThemeId,
          onChange: async (val) => {
            await callbacks.onPatchSettings({ lightThemeId: val });
            animateHeightChange(() => renderStep(false));
          }
        });

        const slotRow = document.createElement("div");
        slotRow.className = "form-row";
        slotRow.append(makeField(w.s2DarkThemeSlot, selDark), makeField(w.s2LightThemeSlot, selLight));
        dualPanel.appendChild(slotRow);
        content.appendChild(dualPanel);
      } else {
        // Manual mode: direct theme card picker
        const allThemes = getAllThemes(cfg);
        const themesGrid = document.createElement("div");
        themesGrid.className = "theme-grid";

        allThemes.forEach((th) => {
          const isAct = s.theme === th.id;
          const tb = document.createElement("button");
          tb.type = "button";
          tb.className = `theme-option${isAct ? " is-active" : ""}`;

          const dotsWrap = document.createElement("span");
          dotsWrap.className = "theme-preview-dots";
          th.dots.forEach((c) => {
            const d = document.createElement("span");
            d.className = "theme-preview-dot";
            d.style.backgroundColor = c;
            dotsWrap.appendChild(d);
          });
          const nameSpan = document.createElement("span");
          nameSpan.textContent = th.name;
          tb.append(dotsWrap, nameSpan);

          tb.addEventListener("click", async () => {
            await callbacks.onPatchSettings({ theme: th.id, rotationTrigger: "off" });
            animateHeightChange(() => renderStep(false));
          });
          themesGrid.appendChild(tb);
        });
        content.appendChild(themesGrid);
      }

      const advBtn = document.createElement("button");
      advBtn.type = "button";
      advBtn.className = "btn";
      advBtn.style.alignSelf = "flex-start";
      advBtn.textContent = `${w.s2AdvToggle} ${advancedThemeOpen ? "▲" : "▼"}`;
      advBtn.addEventListener("click", () => {
        advancedThemeOpen = !advancedThemeOpen;
        justOpenedAdv = advancedThemeOpen;
        animateHeightChange(() => renderStep(false));
      });
      content.appendChild(advBtn);

      if (advancedThemeOpen) {
        const advBox = document.createElement("div");
        advBox.className = justOpenedAdv ? "rotation-panel is-just-opened" : "rotation-panel";
        justOpenedAdv = false;

        const trigTabs = document.createElement("div");
        trigTabs.className = "segmented-tabs";
        [
          ["off", t.rotOff],
          ["on-open", t.rotOnOpen],
          ["timer", t.rotTimer]
        ].forEach(([val, lbl]) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `segmented-tab${(s.rotationTrigger || "on-open") === val ? " is-active" : ""}`;
          btn.textContent = lbl;
          btn.addEventListener("click", async () => {
            await callbacks.onPatchSettings({ rotationTrigger: val });
            animateHeightChange(() => renderStep(false));
          });
          trigTabs.appendChild(btn);
        });

        const btnCreatePalette = document.createElement("button");
        btnCreatePalette.type = "button";
        btnCreatePalette.className = "btn";
        btnCreatePalette.textContent = w.s2CreatePalette;
        btnCreatePalette.addEventListener("click", () => {
          suspendForSubModal();
          callbacks.onOpenPaletteStudio();
        });

        advBox.append(makeField(t.lblRotation, trigTabs), btnCreatePalette);
        content.appendChild(advBox);
      } else {
        justOpenedAdv = false;
      }
    } else if (step === 3) {
      // Step 3: Background Wallpaper (Photos & Videos)
      titleEl.textContent = w.s3Title;
      stopTiltPreview();

      const lead = document.createElement("p");
      lead.className = "wizard-lead";
      lead.textContent = w.s3Lead;

      const bgStatus = document.createElement("div");
      bgStatus.className = "auto-status-banner";
      if (s.bgImageSource === "local") {
        bgStatus.textContent = s.bgMediaType === "video" ? t.bgStatusLocalVideo : t.bgStatusLocal;
      } else if (s.bgImageSource === "url" && s.bgImageUrl) {
        bgStatus.textContent = t.bgStatusUrl;
      } else {
        bgStatus.textContent = t.bgStatusNone;
      }

      const btnsRow = document.createElement("div");
      btnsRow.className = "inline-actions-row";

      const btnUpload = document.createElement("button");
      btnUpload.type = "button";
      btnUpload.className = "btn btn-primary";
      btnUpload.textContent = w.s3BtnUpload;
      btnUpload.addEventListener("click", () => callbacks.onTriggerBgUpload());
      btnsRow.appendChild(btnUpload);

      if (s.bgImageSource !== "none") {
        const btnRemove = document.createElement("button");
        btnRemove.type = "button";
        btnRemove.className = "btn btn-danger";
        btnRemove.textContent = w.s3BtnRemove;
        btnRemove.addEventListener("click", async () => {
          await callbacks.onRemoveBg();
          animateHeightChange(() => renderStep(false));
        });
        btnsRow.appendChild(btnRemove);
      }

      const urlRow = document.createElement("div");
      urlRow.className = "inline-actions-row";
      const urlInput = document.createElement("input");
      urlInput.type = "text";
      urlInput.className = "form-input";
      urlInput.style.flex = "1";
      urlInput.placeholder = w.s3UrlPlaceholder;
      urlInput.value = s.bgImageSource === "url" ? (s.bgImageUrl || "") : "";

      const btnApplyUrl = document.createElement("button");
      btnApplyUrl.type = "button";
      btnApplyUrl.className = "btn";
      btnApplyUrl.textContent = w.s3ApplyUrl;
      btnApplyUrl.addEventListener("click", async () => {
        const safe = normalizeUrl(urlInput.value);
        if (!safe) {
          callbacks.onToast?.(t.errUrlInvalid);
          urlInput.focus();
          return;
        }
        await callbacks.onSetBgUrl(safe);
        animateHeightChange(() => renderStep(false));
      });
      urlRow.append(urlInput, btnApplyUrl);

      content.append(lead, bgStatus, btnsRow, makeField(t.lblBgUrl, urlRow));

      if (s.bgImageSource !== "none") {
        const makeSlider = (label, min, max, stepVal, curVal, fmt, onLive, key) => {
          const valEl = document.createElement("span");
          valEl.style.color = "var(--accent-primary)";
          valEl.textContent = fmt(curVal);

          const sl = document.createElement("input");
          sl.type = "range";
          sl.min = String(min);
          sl.max = String(max);
          sl.step = String(stepVal);
          sl.value = String(curVal);
          sl.style.width = "100%";
          sl.style.accentColor = "var(--accent-primary)";

          sl.addEventListener("input", () => {
            const v = Number(sl.value);
            valEl.textContent = fmt(v);
            onLive(v);
          });
          sl.addEventListener("change", () => {
            callbacks.onPatchSettings({ [key]: Number(sl.value) });
          });

          const f = makeField(label, sl);
          f.querySelector(".form-label").append(" — ", valEl);
          return f;
        };

        const slOp = makeSlider(
          w.s3Opacity, 0.08, 1.0, 0.02, s.bgImageOpacity ?? 0.78,
          (v) => `${Math.round(v * 100)}%`,
          (v) => document.documentElement.style.setProperty("--bg-image-opacity", String(v)),
          "bgImageOpacity"
        );
        const slDim = makeSlider(
          w.s3Dim, 0.0, 0.88, 0.02, s.bgImageDim ?? 0.36,
          (v) => `${Math.round(v * 100)}%`,
          (v) => document.documentElement.style.setProperty("--bg-image-dim", String(v)),
          "bgImageDim"
        );
        const slBlur = makeSlider(
          w.s3Blur, 0, 24, 1, s.bgImageBlur ?? 0,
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

        const r1 = document.createElement("div");
        r1.className = "form-row";
        r1.append(slOp, slDim);

        content.append(r1, slBlur);
      }
    } else if (step === 4) {
      // Step 4: Living Space Grid covering full modal body + per-card 3D tilt + live slider wave
      titleEl.textContent = w.s4Title;

      step4Canvas = document.createElement("canvas");
      step4Canvas.className = "wizard-space-backdrop-canvas";

      const lead = document.createElement("p");
      lead.className = "wizard-lead";
      lead.textContent = w.s4Lead;

      const curShock = s.clickShockMode || "elastic";
      let gridSel = null;
      let shockSel = null;

      gridSel = createCustomSelect({
        options: [
          { value: "dots", label: t.gridDots },
          { value: "square", label: t.gridSquare },
          { value: "hex", label: t.gridHex },
          { value: "triangle", label: t.gridTriangle },
          { value: "polar", label: t.gridPolar },
          { value: "none", label: t.gridNone }
        ],
        value: s.gridStyle || "dots",
        onChange: (val) => {
          callbacks.onPatchSettings({ gridStyle: val });
          if (step4Canvas) {
            startSpaceStepCanvas(step4Canvas, val, shockSel.value, Number(shockSlider.value), s.gridOpacity);
          }
        }
      });

      const orbSel = createCustomSelect({
        options: [
          { value: "orbital-atoms", label: t.curOrbitalAtoms },
          { value: "singularity", label: t.curSingularity },
          { value: "planet-ring", label: t.curPlanetRing },
          { value: "pulsar", label: t.curPulsar },
          { value: "prism-crystal", label: t.curPrismCrystal },
          { value: "comet-flare", label: t.curCometFlare },
          { value: "aurora-veil", label: t.curAuroraVeil }
        ],
        value: s.cursorStyle || "orbital-atoms",
        onChange: (val) => callbacks.onPatchSettings({ cursorStyle: val })
      });

      shockSel = createCustomSelect({
        options: [
          { value: "elastic", label: t.shockElastic },
          { value: "ripple", label: t.shockRipple },
          { value: "tremor", label: t.shockTremor },
          { value: "pulse-wave", label: t.shockPulse },
          { value: "off", label: t.shockOff }
        ],
        value: curShock,
        onChange: (mode) => {
          const str = Number(shockSlider.value);
          callbacks.onPatchSettings({
            clickShockMode: mode,
            clickShockStrength: str,
            typeShockMode: mode,
            typeShockStrength: str
          });
          if (step4Canvas) {
            startSpaceStepCanvas(step4Canvas, gridSel.value, mode, str, s.gridOpacity);
          }
        }
      });

      const shockValSpan = document.createElement("span");
      shockValSpan.style.color = "var(--accent-primary)";
      shockValSpan.textContent = `${Math.round((s.clickShockStrength ?? 0.5) * 100)}%`;

      const shockSlider = document.createElement("input");
      shockSlider.type = "range";
      shockSlider.min = "0.1";
      shockSlider.max = "2.0";
      shockSlider.step = "0.1";
      shockSlider.value = String(s.clickShockStrength ?? 0.5);
      shockSlider.style.width = "100%";
      shockSlider.style.accentColor = "var(--accent-primary)";

      let lastSliderPtrX = null;
      let lastSliderPtrY = null;
      const recordSliderPointer = (ev) => {
        lastSliderPtrX = ev.clientX;
        lastSliderPtrY = ev.clientY;
      };
      shockSlider.addEventListener("pointerdown", recordSliderPointer);
      shockSlider.addEventListener("pointermove", recordSliderPointer);

      // Trigger test wave directly under pointer/thumb while moving slider
      shockSlider.addEventListener("input", () => {
        const v = Number(shockSlider.value);
        shockValSpan.textContent = `${Math.round(v * 100)}%`;
        if (!step4Canvas) return;
        const cRect = step4Canvas.getBoundingClientRect();
        const sRect = shockSlider.getBoundingClientRect();
        const frac = (v - 0.1) / 1.9;
        const fallbackX = sRect.left + 8 + frac * Math.max(0, sRect.width - 16);
        const fallbackY = sRect.top + sRect.height * 0.5;
        const px = (lastSliderPtrX ?? fallbackX) - cRect.left;
        const py = (lastSliderPtrY ?? fallbackY) - cRect.top;
        triggerSpaceShock(step4Canvas, px, py, shockSel.value, v);
      });

      shockSlider.addEventListener("change", () => {
        lastSliderPtrX = null;
        lastSliderPtrY = null;
        const v = Number(shockSlider.value);
        callbacks.onPatchSettings({ clickShockStrength: v, typeShockStrength: v });
      });

      // (gridSel & shockSel onChange handled directly in createCustomSelect)

      const gridField = makeField(w.s4GridLbl, gridSel);
      gridField.classList.add("wizard-tilt-target", "wizard-tilt-card");

      const orbField = makeField(w.s4OrbLbl, orbSel);
      orbField.classList.add("wizard-tilt-target", "wizard-tilt-card");

      const shockField = makeField(w.s4ShockType, shockSel);
      shockField.classList.add("wizard-tilt-target", "wizard-tilt-card");

      const shockWrap = makeField(w.s4ShockStrength, shockSlider);
      shockWrap.querySelector(".form-label").append(" — ", shockValSpan);
      shockWrap.classList.add("wizard-tilt-target", "wizard-tilt-card");

      const rowSelects = document.createElement("div");
      rowSelects.className = "form-row";
      rowSelects.append(gridField, orbField);

      const rowShocks = document.createElement("div");
      rowShocks.className = "form-row";
      rowShocks.append(shockField, shockWrap);

      const tiltToggle = makeToggle(
        w.s4TiltToggle,
        s.cardTiltEnabled !== false,
        (v) => {
          callbacks.onPatchSettings({ cardTiltEnabled: v });
          bind3DTiltPreview(card, v, s.cardTiltStrength ?? 1.0);
        }
      );
      tiltToggle.classList.add("wizard-tilt-target", "wizard-tilt-card");

      content.append(lead, rowSelects, rowShocks, tiltToggle);

      // Clicking anywhere in Step 4 triggers a wave under cursor
      content.addEventListener("pointerdown", (e) => {
        if (e.target.closest("select, input, button, .toggle-switch, .custom-select")) {
          return;
        }
        const rect = step4Canvas.getBoundingClientRect();
        triggerSpaceShock(
          step4Canvas,
          e.clientX - rect.left,
          e.clientY - rect.top,
          shockSel.value,
          Number(shockSlider.value)
        );
      });

      bind3DTiltPreview(card, s.cardTiltEnabled !== false, s.cardTiltStrength ?? 1.0);

      requestAnimationFrame(() => {
        if (isOpen && step === 4 && step4Canvas?.isConnected) {
          startSpaceStepCanvas(step4Canvas, gridSel.value, shockSel.value, Number(shockSlider.value), s.gridOpacity);
        }
      });
    } else if (step === 5) {
      // Step 5: Clock, Search & Widgets
      titleEl.textContent = w.s5Title;
      stopTiltPreview();

      const lead = document.createElement("p");
      lead.className = "wizard-lead";
      lead.textContent = w.s5Lead;

      const customUrlInput = document.createElement("input");
      customUrlInput.type = "text";
      customUrlInput.className = "form-input";
      customUrlInput.placeholder = "https://search.disroot.org/search?q={q}";
      customUrlInput.value = s.customSearchUrl || "";
      const customUrlWrap = makeField(w.s5CustomUrl, customUrlInput);
      customUrlWrap.classList.toggle("hidden", s.searchEngine !== "custom");

      const engSel = createCustomSelect({
        options: SEARCH_ENGINES.map((eng) => ({
          value: eng.id,
          label: eng.id === "system" ? t.searchEngineSystemName : eng.name
        })),
        value: s.searchEngine || "system",
        onChange: async (val) => {
          customUrlWrap.classList.toggle("hidden", val !== "custom");
          await callbacks.onPatchSettings({ searchEngine: val });
        }
      });

      customUrlInput.addEventListener("change", async () => {
        if (customUrlInput.value.includes("{q}")) {
          await callbacks.onPatchSettings({ customSearchUrl: customUrlInput.value.trim() });
        }
      });

      content.append(
        lead,
        makeToggle(t.lblShowClock, s.showClock !== false, (v) => callbacks.onPatchSettings({ showClock: v })),
        makeToggle(t.lblShowSeconds, s.showSeconds !== false, (v) => callbacks.onPatchSettings({ showSeconds: v })),
        makeToggle(t.lblShowSearch, s.showSearch !== false, (v) => callbacks.onPatchSettings({ showSearch: v })),
        makeField(t.lblSearchEngine, engSel),
        customUrlWrap,
        makeToggle(w.s5Scratchpad, ws?.showScratchpad !== false, (v) =>
          callbacks.onToggleWsCard(ws.id, "showScratchpad", v)
        ),
        makeToggle(w.s5Calculator, ws?.showCalculator !== false, (v) =>
          callbacks.onToggleWsCard(ws.id, "showCalculator", v)
        )
      );
    } else if (step === 6) {
      // Step 6: Layout & Icons
      titleEl.textContent = w.s6Title;
      stopTiltPreview();

      const lead = document.createElement("p");
      lead.className = "wizard-lead";
      lead.textContent = w.s6Lead;

      const curEdge = s.workspaceDockPosition || "right";
      const edgeSel = createCustomSelect({
        options: [
          { value: "right", label: t.edgeRight },
          { value: "bottom", label: t.edgeBottom },
          { value: "top", label: t.edgeTop },
          { value: "left", label: t.edgeLeft }
        ],
        value: curEdge,
        onChange: (val) =>
          callbacks.onPatchSettings({
            workspaceDockPosition: val,
            controlDockPosition: val
          })
      });

      const colsSel = createCustomSelect({
        options: [
          { value: "auto", label: t.colAuto },
          { value: "3", label: "3" },
          { value: "4", label: "4" },
          { value: "6", label: "6" },
          { value: "8", label: "8" },
          { value: "10", label: "10" },
          { value: "12", label: "12" }
        ],
        value: String(s.columns || "6"),
        onChange: (val) => callbacks.onPatchSettings({ columns: val })
      });

      const iconSel = createCustomSelect({
        options: [
          { value: "browser", label: t.iconBrowser },
          { value: "themed", label: t.iconThemed },
          { value: "brand", label: t.iconBrand },
          { value: "ddg", label: t.iconDdg },
          { value: "monogram", label: t.iconMonogram }
        ],
        value: s.iconMode || "browser",
        onChange: (val) => callbacks.onPatchSettings({ iconMode: val })
      });

      const row = document.createElement("div");
      row.className = "form-row";
      row.append(makeField(w.s6DocksEdge, edgeSel), makeField(w.s6ColsLbl, colsSel));

      content.append(
        lead,
        row,
        makeField(w.s6IconsLbl, iconSel),
        makeToggle(w.s6IconBgLbl, s.showIconBackdrop !== false, (v) =>
          callbacks.onPatchSettings({ showIconBackdrop: v })
        )
      );
    } else {
      // Step 7: Tips & Ready
      titleEl.textContent = w.s7Title;
      stopTiltPreview();

      const lead = document.createElement("p");
      lead.className = "wizard-lead";
      lead.textContent = w.s7Lead;

      const ul = document.createElement("ul");
      ul.className = "wizard-tips-list";
      [w.s7Tip1, w.s7Tip2, w.s7Tip3].forEach((txt) => {
        const li = document.createElement("li");
        li.textContent = txt;
        ul.appendChild(li);
      });
      content.append(lead, ul);
    }

    if (step4Canvas) {
      bodyEl.replaceChildren(step4Canvas, content);
    } else {
      bodyEl.replaceChildren(content);
    }

    if (prevScrollTop > 0) {
      content.scrollTop = prevScrollTop;
    }

    const foot = document.createElement("div");
    foot.className = "wizard-footer";

    const btnSkip = document.createElement("button");
    btnSkip.type = "button";
    btnSkip.className = "btn";
    btnSkip.textContent = isFirstRunMode ? w.skipAll : w.applyDefaults;
    btnSkip.addEventListener("click", async () => {
      await callbacks.onApplyDefaultsOnly();
      await closeSmoothly(callbacks.onComplete);
    });

    const navRight = document.createElement("div");
    navRight.className = "wizard-footer-nav";

    if (step > 1) {
      const btnBack = document.createElement("button");
      btnBack.type = "button";
      btnBack.className = "btn";
      btnBack.textContent = w.back;
      btnBack.addEventListener("click", () => goToStep(step - 1));
      navRight.appendChild(btnBack);
    }

    const btnPrimary = document.createElement("button");
    btnPrimary.type = "button";
    btnPrimary.className = "btn btn-primary";
    btnPrimary.textContent = step === 1 ? w.start : step === TOTAL_STEPS ? w.finish : w.next;
    btnPrimary.addEventListener("click", async () => {
      if (step < TOTAL_STEPS) {
        goToStep(step + 1);
      } else {
        await closeSmoothly(callbacks.onComplete);
      }
    });
    navRight.appendChild(btnPrimary);

    foot.append(btnSkip, navRight);
    footerEl.replaceChildren(foot);
  };

  closeBtn.addEventListener("click", () => {
    if (isOpen) {
      closeSmoothly(callbacks.onComplete);
    }
  });

  const openInternal = (initialStep = 1, resetState = true) => {
    step = Math.max(1, Math.min(TOTAL_STEPS, initialStep));
    prevStep = step;
    isOpen = true;
    if (resetState) {
      advancedThemeOpen = false;
      justOpenedAdv = false;
    }
    backdropLayer?.classList.remove("hidden");
    backdropLayer?.classList.add("is-wizard");
    overlay.classList.remove("hidden", "is-wizard-closing");
    overlay.classList.add("is-wizard-overlay");
    animateHeightChange(() => renderStep(false));
    callbacks.onWizardOrbit(true, getCardRect);
  };

  return {
    open(firstRun = false, initialStep = 1) {
      isFirstRunMode = Boolean(firstRun);
      openInternal(initialStep, true);
    },
    resume(targetStep = step) {
      openInternal(targetStep, false);
    },
    refresh() {
      if (isOpen) {
        animateHeightChange(() => renderStep(false));
      }
    },
    isOpen: () => isOpen,
    close: () => closeSmoothly(callbacks.onComplete)
  };
}
