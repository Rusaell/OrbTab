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

/*
 * Optimized Unified Space Canvas + 3D Floating Entity Layer:
 * - #space-canvas (z-index: 0): Warping grid geometries, click/typing shockwaves, stardust
 * - #entity-canvas (z-index 1 when cursor active / editing, z-index 5 when idle):
 *   On entering idle (no cursor), randomly assigns cards to sit above (z=8) or below (z=2)
 *   the floating entity, while smoothly scaling entity size in 3D space (0.60x .. 1.44x).
 * - Pre-baked offscreen corona & core orb sprites eliminate per-frame radialGradient allocations.
 */
export function initAmbientController(options = {}) {
  const { autoStart = true } = options;
  const spaceCanvas = document.getElementById("space-canvas");
  const ctx = spaceCanvas ? spaceCanvas.getContext("2d", { alpha: true }) : null;

  const entityCanvas = document.getElementById("entity-canvas");
  const eCtx = entityCanvas ? entityCanvas.getContext("2d", { alpha: true }) : null;

  // Offscreen cached glow textures (rebuilt only when theme changes)
  const coronaSprite = document.createElement("canvas");
  coronaSprite.width = 256;
  coronaSprite.height = 256;
  const coronaCtx = coronaSprite.getContext("2d");

  const coreSprite = document.createElement("canvas");
  coreSprite.width = 128;
  coreSprite.height = 128;
  const coreCtx = coreSprite.getContext("2d");

  let enabled = true;
  let lowDpr = false;
  let showParticles = true;
  let gridStyle = "square";
  let cursorStyle = "singularity";
  let gridOpacity = 0.30;
  let rafId = null;
  let width = 0;
  let height = 0;
  let prevTs = 0;
  let simTime = 0;
  let roamTime = 0;
  let idleMotor = 1.0;
  let roamOffsetX = 0;
  let roamOffsetY = 0;
  let roamInitialized = false;

  const core = {
    x: window.innerWidth * 0.54,
    y: window.innerHeight * 0.42,
    vx: 0,
    vy: 0
  };
  let visualScale = 1.0;
  let currentOrbZ = null;
  let wasAttracted = false;
  let wasIdleDepthMode = null;
  let isCameraFlying = false;
  const trail = [];

  let wizardOrbit = false;
  let getWizardRect = null;
  let tiltEnabled = true;
  let tiltStrength = 1.0;
  let activeScrollVp = null;
  let cachedScrollTop = 0;
  const scrollListenersBound = new WeakSet();
  let cardTiltNodes = [];
  let smoothTiltX = core.x;
  let smoothTiltY = core.y;

  let planetSpinAngle = 0;
  let atomSpinAngle = 0;
  let cursorSpinVel = 0;

  let cursorPresent = false;
  let mouseX = core.x;
  let mouseY = core.y;
  let prevMouseX = core.x;
  let prevMouseY = core.y;
  let hasPrevMouse = false;
  let lastPointerMoveTs = 0;
  const CURSOR_IDLE_TIMEOUT_MS = 4200;

  const MAX_SHOCKS = 8;
  const shocks = [];

  let colors = {
    gridRgb: "148, 163, 184",
    warpRgb: "56, 189, 248",
    coreRgb: "56, 189, 248",
    coreSecRgb: "167, 139, 250",
    particleRgb: "165, 216, 255",
    baseGridStroke: "rgba(148, 163, 184, 0.084)",
    particleStyle: "rgba(165, 216, 255, 0.25)"
  };

  let particles = [];
  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  const WARP_R = 250;
  const WARP_STRENGTH = 0.28;
  const SQRT3 = Math.sqrt(3);

  // Reusable scratch tuples to avoid thousands of short-lived array allocations per second
  const _wp = [0, 0];
  const _bandX = [0, 0];
  const _bandY = [0, 0];
  const _bandSlant = [0, 0];
  const _wn = [0, 0];
  let cachedWellGrad = null;
  let cachedPlanetRingGrad = null;
  let cachedPulsarBeamGrad = null;

  function rebuildWellGradient() {
    if (!ctx) return;
    const peakAlpha = Math.min(0.95, 0.16 + gridOpacity * 0.85);
    const midAlpha = Math.min(0.65, 0.06 + gridOpacity * 0.34);
    const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, WARP_R * 0.94);
    grad.addColorStop(0, `rgba(${colors.warpRgb}, ${peakAlpha.toFixed(3)})`);
    grad.addColorStop(0.45, `rgba(${colors.coreSecRgb}, ${midAlpha.toFixed(3)})`);
    grad.addColorStop(1, `rgba(${colors.warpRgb}, 0)`);
    cachedWellGrad = grad;
  }

  function strokeWellOverlay(gx, gy) {
    if (!cachedWellGrad) return;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.strokeStyle = cachedWellGrad;
    ctx.stroke();
    ctx.restore();
  }

  function rebuildOrbSprites() {
    if (coronaCtx) {
      coronaCtx.clearRect(0, 0, 256, 256);
      const g = coronaCtx.createRadialGradient(128, 128, 4, 128, 128, 128);
      g.addColorStop(0, `rgba(${colors.coreRgb}, 0.36)`);
      g.addColorStop(0.28, `rgba(${colors.coreSecRgb}, 0.16)`);
      g.addColorStop(0.65, `rgba(${colors.coreRgb}, 0.04)`);
      g.addColorStop(1, `rgba(${colors.coreRgb}, 0)`);
      coronaCtx.fillStyle = g;
      coronaCtx.fillRect(0, 0, 256, 256);
    }

    if (coreCtx) {
      coreCtx.clearRect(0, 0, 128, 128);
      const g = coreCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, "rgba(255, 255, 255, 0.86)");
      g.addColorStop(0.24, `rgba(${colors.coreRgb}, 0.70)`);
      g.addColorStop(0.62, `rgba(${colors.coreSecRgb}, 0.20)`);
      g.addColorStop(1, `rgba(${colors.coreRgb}, 0)`);
      coreCtx.fillStyle = g;
      coreCtx.fillRect(0, 0, 128, 128);
    }
  }

  function updateCachedGridStroke() {
    const alpha = Math.min(0.85, Math.max(0.01, gridOpacity * 0.28));
    colors.baseGridStroke = `rgba(${colors.gridRgb}, ${alpha.toFixed(3)})`;
    rebuildWellGradient();
  }

  function readThemeColors() {
    const cs = getComputedStyle(document.documentElement);
    const rawGrid = cs.getPropertyValue("--grid-rgba").trim();
    const m = rawGrid.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    colors.gridRgb = m ? `${m[1]}, ${m[2]}, ${m[3]}` : colors.gridRgb;
    colors.warpRgb = cs.getPropertyValue("--grid-warp-rgb").trim() || colors.warpRgb;
    colors.coreRgb = cs.getPropertyValue("--core-rgb").trim() || colors.coreRgb;
    colors.coreSecRgb = cs.getPropertyValue("--core-sec-rgb").trim() || colors.coreSecRgb;
    colors.particleRgb = cs.getPropertyValue("--particle-rgb").trim() || colors.particleRgb;
    colors.particleStyle = `rgba(${colors.particleRgb}, 0.26)`;
    if (eCtx) {
      const rg = eCtx.createLinearGradient(-60, 0, 60, 0);
      rg.addColorStop(0, `rgba(${colors.coreSecRgb}, 0.35)`);
      rg.addColorStop(0.5, "rgba(255, 255, 255, 0.70)");
      rg.addColorStop(1, `rgba(${colors.coreRgb}, 0.45)`);
      cachedPlanetRingGrad = rg;

      const bg = eCtx.createLinearGradient(-110, 0, 110, 0);
      bg.addColorStop(0, `rgba(${colors.coreRgb}, 0)`);
      bg.addColorStop(0.5, `rgba(${colors.coreRgb}, 0.36)`);
      bg.addColorStop(1, `rgba(${colors.coreSecRgb}, 0)`);
      cachedPulsarBeamGrad = bg;
    }

    updateCachedGridStroke();
    rebuildOrbSprites();
  }

  // Assign random above (z=8) or below (z=2) layer to each card when entering idle mode
  function randomizeIdleCardLayers() {
    const cards = Array.from(document.querySelectorAll(".workspace-pane.is-active-pane .group-card"));
    if (cards.length === 0) return;

    const assigned = [];
    let belowCount = 0;
    let aboveCount = 0;

    for (let i = 0; i < cards.length; i += 1) {
      const el = cards[i];
      const rect = el.getBoundingClientRect();
      // Keep any card directly under the orb/cursor safely above (z=8) to prevent abrupt pops.
      const underOrb =
        core.x >= rect.left - 24 &&
        core.x <= rect.right + 24 &&
        core.y >= rect.top - 24 &&
        core.y <= rect.bottom + 24;
      const underCursor =
        cursorPresent &&
        mouseX >= rect.left - 8 &&
        mouseX <= rect.right + 8 &&
        mouseY >= rect.top - 8 &&
        mouseY <= rect.bottom + 8;

      let z;
      if (underOrb || underCursor) {
        z = 8;
      } else {
        z = Math.random() < 0.5 ? 2 : 8;
      }
      assigned.push({ el, z, underOrb: underOrb || underCursor });
      if (z === 2) belowCount += 1;
      else aboveCount += 1;
    }

    // Ensure mix of above & below when >= 2 free cards exist
    if (cards.length >= 2) {
      const freeCards = assigned.filter((a) => !a.underOrb);
      if (belowCount === 0 && freeCards.length > 0) {
        freeCards[Math.floor(Math.random() * freeCards.length)].z = 2;
      } else if (aboveCount === 0 && freeCards.length > 0) {
        freeCards[Math.floor(Math.random() * freeCards.length)].z = 8;
      }
    }

    for (let i = 0; i < assigned.length; i += 1) {
      assigned[i].el.style.zIndex = String(assigned[i].z);
    }
  }

  function refreshCardTiltNodes() {
    const pane = document.querySelector(".workspace-pane.is-active-pane");
    const vp = pane ? pane.querySelector(".cards-scroll-viewport") : null;
    activeScrollVp = vp;
    cachedScrollTop = vp ? vp.scrollTop : 0;

    if (vp && !scrollListenersBound.has(vp)) {
      scrollListenersBound.add(vp);
      vp.addEventListener(
        "scroll",
        () => {
          if (vp === activeScrollVp) {
            cachedScrollTop = vp.scrollTop;
          }
        },
        { passive: true }
      );
    }

    const prevMap = new Map();
    for (let i = 0; i < cardTiltNodes.length; i += 1) {
      prevMap.set(cardTiltNodes[i].el, cardTiltNodes[i]);
    }

    const cards = Array.from(
      document.querySelectorAll(".workspace-pane.is-active-pane .group-card")
    );
    const nextNodes = [];

    for (let i = 0; i < cards.length; i += 1) {
      const el = cards[i];
      const prev = prevMap.get(el);
      if (prev && prev.applied) {
        el.style.transform = "";
      }
      const rect = el.getBoundingClientRect();
      const baseCx = rect.left + rect.width * 0.5;
      const baseCy = rect.top + rect.height * 0.5 + cachedScrollTop;
      const curRx = prev ? prev.curRx : 0;
      const curRy = prev ? prev.curRy : 0;
      const appliedRx = prev ? prev.appliedRx : 0;
      const appliedRy = prev ? prev.appliedRy : 0;
      const revealBlend = prev ? prev.revealBlend : 0;
      if (prev && prev.applied && (Math.abs(appliedRx) > 0.025 || Math.abs(appliedRy) > 0.025)) {
        el.style.transform = `perspective(2000px) rotateX(${appliedRx.toFixed(2)}deg) rotateY(${appliedRy.toFixed(2)}deg)`;
      }
      nextNodes.push({
        el,
        baseCx,
        baseCy,
        curRx,
        curRy,
        appliedRx,
        appliedRy,
        revealBlend,
        applied: prev ? prev.applied : false
      });
    }
    cardTiltNodes = nextNodes;
  }

  function clearCardTilts() {
    for (let i = 0; i < cardTiltNodes.length; i += 1) {
      const item = cardTiltNodes[i];
      if (item.applied) {
        item.el.style.transform = "";
        item.applied = false;
      }
      item.curRx = 0;
      item.curRy = 0;
      item.appliedRx = 0;
      item.appliedRy = 0;
      item.revealBlend = 0;
    }
  }

  function updateCardTilts(dt, isEditing, isFlying) {
    if (cardTiltNodes.length === 0) return;

    const isDragging =
      document.body.classList.contains("is-resizing-card") ||
      document.body.classList.contains("is-reordering-card");

    const globalActive =
      tiltEnabled &&
      tiltStrength > 0.01 &&
      enabled &&
      !reducedMotionQuery.matches &&
      !isEditing &&
      !isFlying &&
      !isDragging;

    const followCursor = cursorPresent && !wizardOrbit;
    const goalX = followCursor ? mouseX : core.x;
    const goalY = followCursor ? mouseY : core.y;
    const targetLerp = followCursor ? Math.min(1, 0.22 * dt) : Math.min(1, 0.045 * dt);
    smoothTiltX += (goalX - smoothTiltX) * targetLerp;
    smoothTiltY += (goalY - smoothTiltY) * targetLerp;

    const maxDeg = 6.0 * tiltStrength;
    const zDist = 540;
    const cardLerp = followCursor ? Math.min(1, 0.11 * dt) : Math.min(1, 0.055 * dt);
    const blendStep = Math.min(1, 0.04 * dt);
    const activeEl = document.activeElement;

    for (let i = 0; i < cardTiltNodes.length; i += 1) {
      const item = cardTiltNodes[i];
      const el = item.el;
      if (!el.isConnected || el.dataset.tiltReady === "0") continue;

      if (item.revealBlend < 1) {
        item.revealBlend = Math.min(1, item.revealBlend + blendStep);
      }

      const isFocusedInput =
        activeEl &&
        (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA") &&
        el.contains(activeEl);

      let tgtRx = 0;
      let tgtRy = 0;

      if (globalActive && !isFocusedInput) {
        const cy = item.baseCy - cachedScrollTop;
        const dx = smoothTiltX - item.baseCx;
        const dy = smoothTiltY - cy;
        const dist3D = Math.hypot(dx, dy, zDist);
        const effDeg = maxDeg * item.revealBlend;
        tgtRy = (dx / dist3D) * effDeg;
        tgtRx = -(dy / dist3D) * effDeg;
      }

      item.curRx += (tgtRx - item.curRx) * cardLerp;
      item.curRy += (tgtRy - item.curRy) * cardLerp;

      if (
        Math.abs(item.curRx) < 0.025 &&
        Math.abs(item.curRy) < 0.025 &&
        Math.abs(tgtRx) < 0.025 &&
        Math.abs(tgtRy) < 0.025
      ) {
        if (item.applied) {
          el.style.transform = "";
          item.applied = false;
        }
        item.curRx = 0;
        item.curRy = 0;
        item.appliedRx = 0;
        item.appliedRy = 0;
        continue;
      }

      if (
        !item.applied ||
        Math.abs(item.curRx - item.appliedRx) >= 0.012 ||
        Math.abs(item.curRy - item.appliedRy) >= 0.012
      ) {
        item.appliedRx = item.curRx;
        item.appliedRy = item.curRy;
        item.applied = true;
        el.style.transform = `perspective(2000px) rotateX(${item.curRx.toFixed(2)}deg) rotateY(${item.curRy.toFixed(2)}deg)`;
      }
    }
  }

  function makeWellGradient() {
    return cachedWellGrad;
  }

  function spawnShock(x, y, mode, strength) {
    if (!enabled || reducedMotionQuery.matches || !mode || mode === "off" || gridStyle === "none") {
      return;
    }
    const maxR = mode === "tremor" ? 310 : mode === "elastic" ? 400 : 420;
    const duration = mode === "tremor" ? 0.55 : mode === "pulse-wave" ? 0.65 : 0.85;
    if (shocks.length >= MAX_SHOCKS) {
      shocks.shift();
    }
    shocks.push({
      x,
      y,
      mode,
      strength: Math.min(2.0, Math.max(0.1, Number(strength) || 1.0)),
      age: 0,
      duration,
      maxR,
      maxR2: maxR * maxR,
      speed: maxR / duration,
      radius: 0
    });
  }

  function resize() {
    if (!spaceCanvas || !ctx) return;
    // Cap fullscreen background canvas DPR at 1.5 (or 1.0 in Low-DPR startup optimization mode)
    const dpr = lowDpr ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    width = window.innerWidth;
    height = window.innerHeight;

    spaceCanvas.width = Math.floor(width * dpr);
    spaceCanvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (entityCanvas && eCtx) {
      entityCanvas.width = Math.floor(width * dpr);
      entityCanvas.height = Math.floor(height * dpr);
      eCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const count = Math.min(28, Math.max(12, Math.floor((width * height) / 60000)));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.25,
      vy: (Math.random() - 0.5) * 0.25,
      r: 0.8 + Math.random() * 1.25
    }));

    if (!enabled || reducedMotionQuery.matches) {
      drawStaticFrame();
    } else {
      refreshCardTiltNodes();
    }
  }

  function warpPoint(px, py, gx, gy, withWell) {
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
        const w = t * t * (3 - 2 * t);
        const pull = WARP_STRENGTH * w;
        wx -= dx * pull;
        wy -= dy * pull;
      }
    }

    for (let i = 0; i < shocks.length; i += 1) {
      const s = shocks[i];
      const dx = px - s.x;
      const dy = py - s.y;
      const distSq = dx * dx + dy * dy;
      if (distSq >= s.maxR2 || distSq < 0.001) continue;

      const dist = Math.sqrt(distSq);
      const decay = 1 - s.age / s.duration;
      const amp = 18 * s.strength * decay * decay;

      if (s.mode === "ripple") {
        const band = 82;
        const diff = dist - s.radius;
        if (Math.abs(diff) < band) {
          const norm = diff / band;
          const wave = Math.cos(norm * Math.PI * 0.5) * Math.sin(norm * Math.PI);
          const disp = wave * amp * 1.25;
          wx += (dx / dist) * disp;
          wy += (dy / dist) * disp;
        }
      } else if (s.mode === "tremor") {
        const falloff = 1 - dist / s.maxR;
        const shakeX = Math.sin(s.age * 54 + dist * 0.08) * falloff * amp * 0.72;
        const shakeY = Math.cos(s.age * 47 - dist * 0.07) * falloff * amp * 0.72;
        wx += shakeX;
        wy += shakeY;
      } else if (s.mode === "pulse-wave") {
        const falloff = 1 - dist / s.maxR;
        const env = falloff * falloff;
        const bounce = Math.sin(s.age * 18) * Math.exp(-s.age * 3.8);
        const push = (0.45 + bounce) * amp * env * 1.4;
        wx += (dx / dist) * push;
        wy += (dy / dist) * push;
      } else if (s.mode === "elastic") {
        const falloff = 1 - dist / s.maxR;
        const ripple = Math.sin(dist * 0.055 - s.age * 24) * falloff * amp * 0.85;
        wx += (dx / dist) * ripple;
        wy += (dy / dist) * ripple;
      }
    }

    _wp[0] = wx;
    _wp[1] = wy;
    return _wp;
  }

  function getDistortionBandForX(x, gx, gy, withWell) {
    let minY = Infinity;
    let maxY = -Infinity;
    if (withWell && Math.abs(x - gx) <= WARP_R) {
      minY = Math.min(minY, gy - WARP_R);
      maxY = Math.max(maxY, gy + WARP_R);
    }
    for (let i = 0; i < shocks.length; i += 1) {
      const s = shocks[i];
      if (Math.abs(x - s.x) <= s.maxR) {
        minY = Math.min(minY, s.y - s.maxR);
        maxY = Math.max(maxY, s.y + s.maxR);
      }
    }
    if (minY > maxY) return null;
    _bandX[0] = minY;
    _bandX[1] = maxY;
    return _bandX;
  }

  function getDistortionBandForY(y, gx, gy, withWell) {
    let minX = Infinity;
    let maxX = -Infinity;
    if (withWell && Math.abs(y - gy) <= WARP_R) {
      minX = Math.min(minX, gx - WARP_R);
      maxX = Math.max(maxX, gx + WARP_R);
    }
    for (let i = 0; i < shocks.length; i += 1) {
      const s = shocks[i];
      if (Math.abs(y - s.y) <= s.maxR) {
        minX = Math.min(minX, s.x - s.maxR);
        maxX = Math.max(maxX, s.x + s.maxR);
      }
    }
    if (minX > maxX) return null;
    _bandY[0] = minX;
    _bandY[1] = maxX;
    return _bandY;
  }

  function isCellNearDistortion(cx, cy, pad, gx, gy, withWell) {
    if (withWell && Math.abs(cx - gx) <= pad && Math.abs(cy - gy) <= pad) return true;
    for (let i = 0; i < shocks.length; i += 1) {
      const s = shocks[i];
      if (Math.abs(cx - s.x) <= s.maxR + 40 && Math.abs(cy - s.y) <= s.maxR + 40) return true;
    }
    return false;
  }

  // --- Grid 1: Square ---
  function drawSquareGrid(gx, gy, withWell) {
    const step = 48;
    const seg = 18;
    const pad = Math.ceil(420 / step) * step + step;
    const xGridStart = -pad;
    const xGridEnd = Math.ceil((width + pad) / step) * step;
    const yGridStart = -pad;
    const yGridEnd = Math.ceil((height + pad) / step) * step;

    ctx.strokeStyle = colors.baseGridStroke;
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let x = xGridStart; x <= xGridEnd; x += step) {
      const band = getDistortionBandForX(x, gx, gy, withWell);
      if (!band) {
        if (x >= -1 && x <= width + 1) {
          ctx.moveTo(x + 0.5, 0);
          ctx.lineTo(x + 0.5, height);
        }
      } else {
        const ySegStart = Math.floor(band[0] / seg) * seg;
        const ySegEnd = Math.ceil(band[1] / seg) * seg;
        const lineTop = Math.min(0, ySegStart);
        const lineBot = Math.max(height, ySegEnd);
        ctx.moveTo(x + 0.5, lineTop);
        if (ySegStart > lineTop) ctx.lineTo(x + 0.5, ySegStart);
        for (let y = ySegStart; y <= ySegEnd; y += seg) {
          const [wx, wy] = warpPoint(x, y, gx, gy, withWell);
          ctx.lineTo(wx, wy);
        }
        if (lineBot > ySegEnd) ctx.lineTo(x + 0.5, lineBot);
      }
    }

    for (let y = yGridStart; y <= yGridEnd; y += step) {
      const band = getDistortionBandForY(y, gx, gy, withWell);
      if (!band) {
        if (y >= -1 && y <= height + 1) {
          ctx.moveTo(0, y + 0.5);
          ctx.lineTo(width, y + 0.5);
        }
      } else {
        const xSegStart = Math.floor(band[0] / seg) * seg;
        const xSegEnd = Math.ceil(band[1] / seg) * seg;
        const lineLeft = Math.min(0, xSegStart);
        const lineRight = Math.max(width, xSegEnd);
        ctx.moveTo(lineLeft, y + 0.5);
        if (xSegStart > lineLeft) ctx.lineTo(xSegStart, y + 0.5);
        for (let x = xSegStart; x <= xSegEnd; x += seg) {
          const [wx, wy] = warpPoint(x, y, gx, gy, withWell);
          ctx.lineTo(wx, wy);
        }
        if (lineRight > xSegEnd) ctx.lineTo(lineRight, y + 0.5);
      }
    }
    ctx.stroke();

    if (!withWell) return;
    ctx.lineWidth = 1.15;
    ctx.beginPath();

    const minCol = Math.floor((gx - WARP_R) / step) * step;
    const maxCol = Math.ceil((gx + WARP_R) / step) * step;
    const minRow = Math.floor((gy - WARP_R) / step) * step;
    const maxRow = Math.ceil((gy + WARP_R) / step) * step;

    for (let x = minCol; x <= maxCol; x += step) {
      let first = true;
      for (let y = minRow; y <= maxRow; y += seg) {
        const [wx, wy] = warpPoint(x, y, gx, gy, true);
        if (first) { ctx.moveTo(wx, wy); first = false; } else { ctx.lineTo(wx, wy); }
      }
    }
    for (let y = minRow; y <= maxRow; y += step) {
      let first = true;
      for (let x = minCol; x <= maxCol; x += seg) {
        const [wx, wy] = warpPoint(x, y, gx, gy, true);
        if (first) { ctx.moveTo(wx, wy); first = false; } else { ctx.lineTo(wx, wy); }
      }
    }
    strokeWellOverlay(gx, gy);
  }

  // --- Grid 2: Hexagonal Honeycomb ---
  function drawHexEdge(x1, y1, x2, y2, gx, gy, near, withWell) {
    if (!near) {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      return;
    }
    const [wx1, wy1] = warpPoint(x1, y1, gx, gy, withWell);
    const [wmx, wmy] = warpPoint((x1 + x2) * 0.5, (y1 + y2) * 0.5, gx, gy, withWell);
    const [wx2, wy2] = warpPoint(x2, y2, gx, gy, withWell);
    ctx.moveTo(wx1, wy1);
    ctx.lineTo(wmx, wmy);
    ctx.lineTo(wx2, wy2);
  }

  function drawHexGrid(gx, gy, withWell) {
    const r = 34;
    const w = SQRT3 * r;
    const rowH = 1.5 * r;

    const minRow = -3;
    const maxRow = Math.ceil(height / rowH) + 3;
    const minCol = -3;
    const maxCol = Math.ceil(width / w) + 3;

    const wellPad = WARP_R + r * 2;
    ctx.strokeStyle = colors.baseGridStroke;
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let row = minRow; row <= maxRow; row += 1) {
      const cy = row * rowH;
      const xOff = (row & 1) ? w * 0.5 : 0;
      for (let col = minCol; col <= maxCol; col += 1) {
        const cx = col * w + xOff;
        const near = isCellNearDistortion(cx, cy, wellPad, gx, gy, withWell);
        const x5 = cx - w * 0.5;
        const y5 = cy - r * 0.5;
        const x0 = cx;
        const y0 = cy - r;
        const x1 = cx + w * 0.5;
        const y1 = cy - r * 0.5;
        const x2 = x1;
        const y2 = cy + r * 0.5;
        drawHexEdge(x5, y5, x0, y0, gx, gy, near, withWell);
        drawHexEdge(x0, y0, x1, y1, gx, gy, near, withWell);
        drawHexEdge(x1, y1, x2, y2, gx, gy, near, withWell);
      }
    }
    ctx.stroke();

    if (!withWell) return;
    ctx.lineWidth = 1.15;
    ctx.beginPath();

    const wMinRow = Math.floor((gy - wellPad) / rowH);
    const wMaxRow = Math.ceil((gy + wellPad) / rowH);
    const wMinCol = Math.floor((gx - wellPad) / w);
    const wMaxCol = Math.ceil((gx + wellPad) / w);
    const wellPadSq = wellPad * wellPad;

    for (let row = wMinRow; row <= wMaxRow; row += 1) {
      const cy = row * rowH;
      const xOff = (row & 1) ? w * 0.5 : 0;
      for (let col = wMinCol; col <= wMaxCol; col += 1) {
        const cx = col * w + xOff;
        const dx = cx - gx;
        const dy = cy - gy;
        if (dx * dx + dy * dy > wellPadSq) continue;
        const x5 = cx - w * 0.5;
        const y5 = cy - r * 0.5;
        const x0 = cx;
        const y0 = cy - r;
        const x1 = cx + w * 0.5;
        const y1 = cy - r * 0.5;
        const x2 = x1;
        const y2 = cy + r * 0.5;
        drawHexEdge(x5, y5, x0, y0, gx, gy, true, true);
        drawHexEdge(x0, y0, x1, y1, gx, gy, true, true);
        drawHexEdge(x1, y1, x2, y2, gx, gy, true, true);
      }
    }
    strokeWellOverlay(gx, gy);
  }

  // --- Grid 3: Equilateral Geodesic Triangles ---
  function drawTriangleGrid(gx, gy, withWell) {
    const side = 52;
    const rowH = side * (SQRT3 * 0.5);
    const seg = 18;
    const pad = Math.ceil(420 / rowH) * rowH + rowH;
    const yMin = -pad;
    const yMax = height + pad;
    const xMin = -pad;
    const xMax = width + pad;

    const kShiftMax = Math.ceil((yMax - yMin) / (side * SQRT3)) + 6;
    const kMin = Math.floor(xMin / side) - kShiftMax;
    const kMax = Math.ceil(xMax / side) + kShiftMax;

    const getSlantDistortionYBand = (k, dir) => {
      let bMin = Infinity;
      let bMax = -Infinity;
      if (withWell) {
        const dWell = Math.abs(gx - dir * (gy / SQRT3) - k * side) * (SQRT3 * 0.5);
        if (dWell <= WARP_R) {
          bMin = Math.min(bMin, gy - WARP_R);
          bMax = Math.max(bMax, gy + WARP_R);
        }
      }
      for (let i = 0; i < shocks.length; i += 1) {
        const s = shocks[i];
        const dS = Math.abs(s.x - dir * (s.y / SQRT3) - k * side) * (SQRT3 * 0.5);
        if (dS <= s.maxR) {
          bMin = Math.min(bMin, s.y - s.maxR);
          bMax = Math.max(bMax, s.y + s.maxR);
        }
      }
      if (bMin > bMax) return null;
      _bandSlant[0] = bMin;
      _bandSlant[1] = bMax;
      return _bandSlant;
    };

    const traceSlant = (k, dir, forceWellOnly) => {
      const xAtY = (y) => k * side + dir * (y / SQRT3);
      if (forceWellOnly) {
        const ys = Math.floor((gy - WARP_R) / seg) * seg;
        const ye = Math.ceil((gy + WARP_R) / seg) * seg;
        ctx.moveTo(xAtY(ys), ys);
        for (let y = ys; y <= ye; y += seg) {
          const [wx, wy] = warpPoint(xAtY(y), y, gx, gy, true);
          ctx.lineTo(wx, wy);
        }
        return;
      }

      const band = getSlantDistortionYBand(k, dir);
      if (!band) {
        const xb = xAtY(0);
        const xt = xAtY(height);
        if (Math.max(xb, xt) < -10 || Math.min(xb, xt) > width + 10) return;
        ctx.moveTo(xb, 0);
        ctx.lineTo(xt, height);
        return;
      }
      const ys = Math.floor(band[0] / seg) * seg;
      const ye = Math.ceil(band[1] / seg) * seg;
      const topY = Math.min(0, ys);
      const botY = Math.max(height, ye);
      ctx.moveTo(xAtY(topY), topY);
      if (ys > topY) ctx.lineTo(xAtY(ys), ys);
      for (let y = ys; y <= ye; y += seg) {
        const [wx, wy] = warpPoint(xAtY(y), y, gx, gy, withWell);
        ctx.lineTo(wx, wy);
      }
      if (botY > ye) ctx.lineTo(xAtY(botY), botY);
    };

    ctx.strokeStyle = colors.baseGridStroke;
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let y = Math.floor(yMin / rowH) * rowH; y <= yMax; y += rowH) {
      const band = getDistortionBandForY(y, gx, gy, withWell);
      if (!band) {
        if (y >= -1 && y <= height + 1) {
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
        }
      } else {
        const xs = Math.floor(band[0] / seg) * seg;
        const xe = Math.ceil(band[1] / seg) * seg;
        const xl = Math.min(0, xs);
        const xr = Math.max(width, xe);
        ctx.moveTo(xl, y);
        if (xs > xl) ctx.lineTo(xs, y);
        for (let x = xs; x <= xe; x += seg) {
          const [wx, wy] = warpPoint(x, y, gx, gy, withWell);
          ctx.lineTo(wx, wy);
        }
        if (xr > xe) ctx.lineTo(xr, y);
      }
    }

    for (let k = kMin; k <= kMax; k += 1) {
      traceSlant(k, 1, false);
      traceSlant(k, -1, false);
    }
    ctx.stroke();

    if (!withWell) return;
    ctx.lineWidth = 1.15;
    ctx.beginPath();

    const minRow = Math.floor((gy - WARP_R) / rowH) * rowH;
    const maxRow = Math.ceil((gy + WARP_R) / rowH) * rowH;
    const wxStart = Math.floor((gx - WARP_R) / seg) * seg;
    const wxEnd = Math.ceil((gx + WARP_R) / seg) * seg;

    for (let y = minRow; y <= maxRow; y += rowH) {
      let first = true;
      for (let x = wxStart; x <= wxEnd; x += seg) {
        const [wx, wy] = warpPoint(x, y, gx, gy, true);
        if (first) { ctx.moveTo(wx, wy); first = false; } else { ctx.lineTo(wx, wy); }
      }
    }
    const kNearMin = Math.floor((gx - WARP_R - Math.abs(gy) / SQRT3 - WARP_R) / side) - 4;
    const kNearMax = Math.ceil((gx + WARP_R + Math.abs(gy) / SQRT3 + WARP_R) / side) + 4;
    for (let k = kNearMin; k <= kNearMax; k += 1) {
      if (Math.abs(gx - (gy / SQRT3) - k * side) * (SQRT3 * 0.5) <= WARP_R) traceSlant(k, 1, true);
      if (Math.abs(gx + (gy / SQRT3) - k * side) * (SQRT3 * 0.5) <= WARP_R) traceSlant(k, -1, true);
    }
    strokeWellOverlay(gx, gy);
  }

  // --- Grid 4: Precision Dot Matrix ---
  function drawDotsGrid(gx, gy, withWell) {
    const step = 36;
    const pad = Math.ceil(420 / step) * step + step;
    const xStart = -pad;
    const yStart = -pad;
    const xEnd = width + pad;
    const yEnd = height + pad;

    const baseAlpha = Math.min(0.85, Math.max(0.02, gridOpacity * 0.36));
    ctx.fillStyle = `rgba(${colors.gridRgb}, ${baseAlpha.toFixed(3)})`;
    ctx.beginPath();

    for (let y = yStart; y <= yEnd; y += step) {
      for (let x = xStart; x <= xEnd; x += step) {
        const nearWell = withWell && (x - gx) ** 2 + (y - gy) ** 2 < WARP_R * WARP_R;
        if (nearWell) continue;
        if (shocks.length > 0 && isCellNearDistortion(x, y, 0, gx, gy, false)) {
          const [wx, wy] = warpPoint(x, y, gx, gy, false);
          if (wx >= -4 && wx <= width + 4 && wy >= -4 && wy <= height + 4) {
            ctx.moveTo(wx + 1.35, wy);
            ctx.arc(wx, wy, 1.35, 0, Math.PI * 2);
          }
          continue;
        }
        if (x < -4 || x > width + 4 || y < -4 || y > height + 4) continue;
        ctx.moveTo(x + 1.35, y);
        ctx.arc(x, y, 1.35, 0, Math.PI * 2);
      }
    }
    ctx.fill();

    if (!withWell) return;
    const minX = Math.floor((gx - WARP_R) / step) * step;
    const maxX = Math.ceil((gx + WARP_R) / step) * step;
    const minY = Math.floor((gy - WARP_R) / step) * step;
    const maxY = Math.ceil((gy + WARP_R) / step) * step;

    ctx.fillStyle = `rgba(${colors.warpRgb}, ${Math.min(0.92, 0.24 + gridOpacity * 0.72).toFixed(3)})`;
    ctx.beginPath();
    for (let y = minY; y <= maxY; y += step) {
      for (let x = minX; x <= maxX; x += step) {
        const d = Math.hypot(x - gx, y - gy);
        if (d >= WARP_R) continue;
        const t = 1 - d / WARP_R;
        const [wx, wy] = warpPoint(x, y, gx, gy, true);
        const rad = 1.35 + t * 1.45;
        ctx.moveTo(wx + rad, wy);
        ctx.arc(wx, wy, rad, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }

  // --- Grid 5: Polar Web ---
  function drawPolarGrid(gx, gy, withWell) {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const maxR = Math.hypot(width, height) * 0.58;
    const ringStep = 58;
    const spokes = 20;

    const wellPadSq = (WARP_R + 24) * (WARP_R + 24);
    const drawPolarPass = (strokeStyle, lineW, onlyNearWell) => {
      ctx.lineWidth = lineW;
      ctx.beginPath();

      for (let r = ringStep; r <= maxR; r += ringStep) {
        const segs = Math.max(48, Math.round((2 * Math.PI * r) / 22));
        let penDown = false;
        for (let i = 0; i <= segs; i += 1) {
          const a = (i / segs) * Math.PI * 2;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (onlyNearWell) {
            const dx = px - gx;
            const dy = py - gy;
            if (dx * dx + dy * dy > wellPadSq) {
              penDown = false;
              continue;
            }
          }
          const [wx, wy] = warpPoint(px, py, gx, gy, withWell);
          if (!penDown) { ctx.moveTo(wx, wy); penDown = true; } else { ctx.lineTo(wx, wy); }
        }
      }

      const spokeSeg = 22;
      for (let s = 0; s < spokes; s += 1) {
        const a = (s / spokes) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        let penDown = false;
        for (let r = ringStep * 0.5; r <= maxR; r += spokeSeg) {
          const px = cx + ca * r;
          const py = cy + sa * r;
          if (onlyNearWell) {
            const dx = px - gx;
            const dy = py - gy;
            if (dx * dx + dy * dy > wellPadSq) {
              penDown = false;
              continue;
            }
          }
          const [wx, wy] = warpPoint(px, py, gx, gy, withWell);
          if (!penDown) { ctx.moveTo(wx, wy); penDown = true; } else { ctx.lineTo(wx, wy); }
        }
      }
      if (onlyNearWell) {
        strokeWellOverlay(gx, gy);
      } else {
        ctx.strokeStyle = strokeStyle;
        ctx.stroke();
      }
    };

    drawPolarPass(colors.baseGridStroke, 1, false);
    if (withWell) {
      drawPolarPass(null, 1.2, true);
    }
  }

  function drawSelectedGrid(gx, gy, withWell) {
    switch (gridStyle) {
      case "none":
        return;
      case "hex":
        drawHexGrid(gx, gy, withWell);
        return;
      case "triangle":
        drawTriangleGrid(gx, gy, withWell);
        return;
      case "dots":
        drawDotsGrid(gx, gy, withWell);
        return;
      case "polar":
        drawPolarGrid(gx, gy, withWell);
        return;
      case "square":
      default:
        drawSquareGrid(gx, gy, withWell);
    }
  }

  function drawShockVisuals() {
    for (let i = 0; i < shocks.length; i += 1) {
      const s = shocks[i];
      const decay = 1 - s.age / s.duration;
      if (decay <= 0.01) continue;
      if (s.mode === "ripple" || s.mode === "pulse-wave" || s.mode === "elastic") {
        const rad = Math.max(8, s.radius);
        const alpha = decay * decay * Math.min(0.45, 0.18 * s.strength);
        ctx.strokeStyle = `rgba(${colors.warpRgb}, ${alpha.toFixed(3)})`;
        ctx.lineWidth = s.mode === "pulse-wave" ? 2.2 : 1.5;
        ctx.beginPath();
        ctx.arc(s.x, s.y, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // Fast texture blitting using pre-baked orb sprites
  function blitCorona(c, gx, gy, radius, alphaScale = 1.0) {
    c.save();
    c.globalAlpha *= alphaScale;
    c.drawImage(coronaSprite, gx - radius, gy - radius, radius * 2, radius * 2);
    c.restore();
  }

  function blitCoreOrb(c, gx, gy, radius = 30) {
    c.drawImage(coreSprite, gx - radius, gy - radius, radius * 2, radius * 2);
  }

  function drawCursorEntity(gx, gy, time, scale, depthAlpha) {
    const targetCtx = eCtx || ctx;
    if (!targetCtx || depthAlpha <= 0.01) return;

    const pulse = 1 + 0.08 * Math.sin(time * 2.2);

    if (cursorStyle === "comet-flare" && trail.length > 1) {
      targetCtx.save();
      targetCtx.globalAlpha = depthAlpha;
      for (let i = 1; i < trail.length; i += 1) {
        const frac = i / trail.length;
        const p0 = trail[i - 1];
        const p1 = trail[i];
        targetCtx.strokeStyle = `rgba(${colors.coreRgb}, ${frac * 0.44})`;
        targetCtx.lineWidth = (1.5 + frac * 11) * scale;
        targetCtx.lineCap = "round";
        targetCtx.beginPath();
        targetCtx.moveTo(p0.x, p0.y);
        targetCtx.lineTo(p1.x, p1.y);
        targetCtx.stroke();
      }
      targetCtx.restore();
    }

    targetCtx.save();
    targetCtx.translate(gx, gy);
    targetCtx.scale(scale, scale);
    targetCtx.globalAlpha = depthAlpha;

    switch (cursorStyle) {
      case "planet-ring": {
        blitCorona(targetCtx, 0, 0, 195 * pulse, 0.92);

        const tilt = -0.38 + 0.22 * Math.sin(time * 0.55) + cursorSpinVel * 0.08;
        const aspect = 0.29 + 0.08 * Math.cos(time * 0.78);
        const rxMain = 46 + 2 * Math.sin(time * 1.4);
        const ryMain = rxMain * aspect;
        const rxOuter = rxMain * 1.25;
        const ryOuter = rxOuter * aspect;
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);

        const drawRingDustArcs = (isFrontPass) => {
          for (let k = 0; k < 5; k += 1) {
            const centerTheta = (planetSpinAngle + (k / 5) * Math.PI * 2) % (Math.PI * 2);
            const inFront = Math.sin(centerTheta) >= 0;
            if (inFront !== isFrontPass) continue;

            const span = 0.36;
            const rX = k % 2 === 0 ? rxMain : rxOuter;
            const rY = k % 2 === 0 ? ryMain : ryOuter;
            targetCtx.strokeStyle = isFrontPass
              ? `rgba(255, 255, 255, ${k % 2 === 0 ? 0.52 : 0.36})`
              : `rgba(${colors.coreRgb}, 0.22)`;
            targetCtx.lineWidth = k % 2 === 0 ? 2.4 : 1.5;
            targetCtx.beginPath();
            targetCtx.ellipse(0, 0, rX, rY, tilt, centerTheta - span * 0.5, centerTheta + span * 0.5);
            targetCtx.stroke();
          }
        };

        targetCtx.strokeStyle = `rgba(${colors.coreSecRgb}, 0.26)`;
        targetCtx.lineWidth = 2.6;
        targetCtx.beginPath();
        targetCtx.ellipse(0, 0, rxMain, ryMain, tilt, Math.PI, Math.PI * 2);
        targetCtx.stroke();

        targetCtx.strokeStyle = `rgba(${colors.coreRgb}, 0.16)`;
        targetCtx.lineWidth = 1.1;
        targetCtx.beginPath();
        targetCtx.ellipse(0, 0, rxOuter, ryOuter, tilt, Math.PI, Math.PI * 2);
        targetCtx.stroke();
        drawRingDustArcs(false);

        blitCoreOrb(targetCtx, 0, 0, 28);

        targetCtx.strokeStyle = cachedPlanetRingGrad || `rgba(${colors.coreRgb}, 0.55)`;
        targetCtx.lineWidth = 2.8;
        targetCtx.beginPath();
        targetCtx.ellipse(0, 0, rxMain, ryMain, tilt, 0, Math.PI);
        targetCtx.stroke();

        targetCtx.strokeStyle = `rgba(${colors.coreRgb}, 0.32)`;
        targetCtx.lineWidth = 1.2;
        targetCtx.beginPath();
        targetCtx.ellipse(0, 0, rxOuter, ryOuter, tilt, 0, Math.PI);
        targetCtx.stroke();

        drawRingDustArcs(true);

        for (let m = 0; m < 2; m += 1) {
          const theta = planetSpinAngle * (m === 0 ? 1.35 : 0.85) + m * Math.PI;
          const rX = m === 0 ? rxMain : rxOuter;
          const rY = m === 0 ? ryMain : ryOuter;
          const lx = Math.cos(theta) * rX;
          const ly = Math.sin(theta) * rY;
          const px = lx * cosT - ly * sinT;
          const py = lx * sinT + ly * cosT;
          targetCtx.fillStyle = "rgba(255, 255, 255, 0.92)";
          targetCtx.beginPath();
          targetCtx.arc(px, py, m === 0 ? 2.2 : 1.6, 0, Math.PI * 2);
          targetCtx.fill();
        }
        break;
      }

      case "pulsar": {
        blitCorona(targetCtx, 0, 0, 185 * pulse, 0.85);

        const beamAngle = time * 0.95;
        targetCtx.save();
        targetCtx.rotate(beamAngle);
        targetCtx.fillStyle = cachedPulsarBeamGrad || `rgba(${colors.coreRgb}, 0.25)`;
        targetCtx.beginPath();
        targetCtx.moveTo(0, 0);
        targetCtx.lineTo(-110, -14);
        targetCtx.lineTo(-110, 14);
        targetCtx.closePath();
        targetCtx.moveTo(0, 0);
        targetCtx.lineTo(110, -14);
        targetCtx.lineTo(110, 14);
        targetCtx.closePath();
        targetCtx.fill();
        targetCtx.restore();

        for (let w = 0; w < 2; w += 1) {
          const phase = (time * 0.45 + w * 0.5) % 1;
          const rad = 14 + phase * 76;
          const alpha = (1 - phase) * 0.38;
          targetCtx.strokeStyle = `rgba(${colors.coreRgb}, ${alpha})`;
          targetCtx.lineWidth = 1.4;
          targetCtx.beginPath();
          targetCtx.arc(0, 0, rad, 0, Math.PI * 2);
          targetCtx.stroke();
        }
        blitCoreOrb(targetCtx, 0, 0, 24);
        break;
      }

      case "orbital-atoms": {
        blitCorona(targetCtx, 0, 0, 180 * pulse, 0.80);
        const baseTilts = [-0.45, 0.6, 1.65];

        baseTilts.forEach((baseTilt, idx) => {
          const tilt =
            baseTilt +
            0.28 * Math.sin(time * (0.48 + idx * 0.23) + idx * 1.7) +
            0.10 * Math.cos(time * (0.81 + idx * 0.17)) +
            cursorSpinVel * 0.04 * (idx % 2 === 0 ? 1 : -1);
          const rx = 42 + 3.5 * Math.cos(time * (0.55 + idx * 0.19) + idx * 1.3);
          const ry = 15 + 7.5 * Math.sin(time * (0.72 + idx * 0.31) + idx * 2.3);

          targetCtx.strokeStyle = `rgba(${idx % 2 === 0 ? colors.coreRgb : colors.coreSecRgb}, 0.24)`;
          targetCtx.lineWidth = 1.1;
          targetCtx.beginPath();
          targetCtx.ellipse(0, 0, rx, ry, tilt, 0, Math.PI * 2);
          targetCtx.stroke();

          const theta = atomSpinAngle * (1.45 + idx * 0.42) + idx * 2.1;
          const lx = Math.cos(theta) * rx;
          const ly = Math.sin(theta) * ry;
          const px = lx * Math.cos(tilt) - ly * Math.sin(tilt);
          const py = lx * Math.sin(tilt) + ly * Math.cos(tilt);

          targetCtx.fillStyle = `rgba(${idx % 2 === 0 ? colors.coreRgb : colors.coreSecRgb}, 0.96)`;
          targetCtx.beginPath();
          targetCtx.arc(px, py, 2.7, 0, Math.PI * 2);
          targetCtx.fill();
        });
        blitCoreOrb(targetCtx, 0, 0, 22);
        break;
      }

      case "prism-crystal": {
        blitCorona(targetCtx, 0, 0, 180 * pulse, 0.80);
        const drawPoly = (sides, rad, rot, rgb, alpha, lw) => {
          targetCtx.strokeStyle = `rgba(${rgb}, ${alpha})`;
          targetCtx.lineWidth = lw;
          targetCtx.beginPath();
          for (let i = 0; i <= sides; i += 1) {
            const a = rot + (i / sides) * Math.PI * 2;
            const px = Math.cos(a) * rad;
            const py = Math.sin(a) * rad;
            if (i === 0) targetCtx.moveTo(px, py);
            else targetCtx.lineTo(px, py);
          }
          targetCtx.stroke();
        };
        drawPoly(4, 34 + 3 * Math.sin(time * 1.5), time * 0.5, colors.coreRgb, 0.48, 1.4);
        drawPoly(4, 24 + 2 * Math.cos(time * 1.8), -time * 0.72 + 0.78, colors.coreSecRgb, 0.42, 1.2);
        drawPoly(6, 48, time * 0.22, colors.coreRgb, 0.18, 1.0);
        blitCoreOrb(targetCtx, 0, 0, 20);
        break;
      }

      case "comet-flare": {
        blitCorona(targetCtx, 0, 0, 175 * pulse, 0.82);
        blitCoreOrb(targetCtx, 0, 0, 28);
        break;
      }

      case "aurora-veil": {
        const shiftX = Math.sin(time * 0.9) * 18;
        const shiftY = Math.cos(time * 0.75) * 14;
        blitCorona(targetCtx, shiftX, shiftY, 210 * pulse, 0.72);
        blitCorona(targetCtx, -shiftX * 0.6, -shiftY * 0.6, 145, 0.52);
        break;
      }

      case "singularity":
      default: {
        blitCorona(targetCtx, 0, 0, 195 * pulse, 0.95);
        const ringR = 46 + 4 * Math.sin(time * 1.9);
        targetCtx.strokeStyle = `rgba(${colors.coreRgb}, 0.22)`;
        targetCtx.lineWidth = 1.1;
        targetCtx.beginPath();
        targetCtx.arc(0, 0, ringR, 0, Math.PI * 2);
        targetCtx.stroke();
        blitCoreOrb(targetCtx, 0, 0, 30);
      }
    }

    targetCtx.restore();
  }

  function updateAndDrawParticles(gx, gy, dt) {
    if (!showParticles) return;
    ctx.fillStyle = colors.particleStyle;
    ctx.beginPath();
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      const dx = gx - p.x;
      const dy = gy - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 52000 && d2 > 400) {
        const inv = 1 / Math.sqrt(d2);
        p.vx += dx * inv * 0.008 * dt;
        p.vy += dy * inv * 0.008 * dt;
      }
      const spd = Math.hypot(p.vx, p.vy);
      if (spd > 1.1) {
        p.vx *= 0.96;
        p.vy *= 0.96;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < -10) p.x = width + 10;
      if (p.x > width + 10) p.x = -10;
      if (p.y < -10) p.y = height + 10;
      if (p.y > height + 10) p.y = -10;

      ctx.moveTo(p.x + p.r, p.y);
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  function drawStaticFrame() {
    if (ctx) {
      ctx.clearRect(0, 0, width, height);
      drawSelectedGrid(-9999, -9999, false);
    }
    if (eCtx) {
      eCtx.clearRect(0, 0, width, height);
    }
  }

  function step(ts) {
    if (!enabled || document.hidden || reducedMotionQuery.matches || !ctx) {
      rafId = null;
      return;
    }

    if (!prevTs) prevTs = ts;
    const rawDtMs = Math.min(48, Math.max(4, ts - prevTs));
    prevTs = ts;
    const dt = rawDtMs / 16.667;
    const dtSec = rawDtMs / 1000;
    simTime += dtSec;

    for (let i = shocks.length - 1; i >= 0; i -= 1) {
      const s = shocks[i];
      s.age += dtSec;
      s.radius = s.age * s.speed;
      if (s.age >= s.duration) {
        shocks.splice(i, 1);
      }
    }

    cursorSpinVel *= Math.pow(0.945, dt);
    planetSpinAngle += (0.52 + cursorSpinVel) * dtSec;
    atomSpinAngle += (1.0 + cursorSpinVel * 0.36) * dtSec;

    const isAttracted = !wizardOrbit && cursorPresent && ts - lastPointerMoveTs < CURSOR_IDLE_TIMEOUT_MS;
    const isEditing = document.body.classList.contains("is-editing");

    const wanderAt = (t) => {
      _wn[0] = width * (0.5 + 0.31 * Math.sin(t * 0.24) + 0.11 * Math.cos(t * 0.51));
      _wn[1] = height * (0.48 + 0.27 * Math.cos(t * 0.19) + 0.09 * Math.sin(t * 0.43));
      return _wn;
    };

    if (!roamInitialized) {
      roamInitialized = true;
      const [wx0, wy0] = wanderAt(roamTime);
      roamOffsetX = core.x - wx0;
      roamOffsetY = core.y - wy0;
    }

    // Smooth anchor handoff when cursor stops/disappears -> zero sudden jump across screen
    if (wasAttracted && !isAttracted) {
      const [wx, wy] = wanderAt(roamTime);
      roamOffsetX = core.x - wx;
      roamOffsetY = core.y - wy;
      idleMotor = 0.08;
    }
    wasAttracted = isAttracted;

    const isIdleDepthMode = !wizardOrbit && !cursorPresent && !isAttracted && !isEditing && !isCameraFlying;
    if (isIdleDepthMode && wasIdleDepthMode === false) {
      randomizeIdleCardLayers();
    }
    wasIdleDepthMode = isIdleDepthMode;

    let targetX;
    let targetY;
    let targetScale;
    let stiffness;
    let damping;

    const wRect = wizardOrbit && getWizardRect ? getWizardRect() : null;
    const cursorOutsideWizard =
      wizardOrbit &&
      cursorPresent &&
      wRect &&
      wRect.width > 0 &&
      (mouseX < wRect.left - 12 ||
        mouseX > wRect.right + 12 ||
        mouseY < wRect.top - 12 ||
        mouseY > wRect.bottom + 12);

    if (cursorOutsideWizard) {
      // Cursor moved outside the wizard card -> orb smoothly breaks orbit and follows cursor
      idleMotor = 1.0;
      targetX = mouseX;
      targetY = mouseY;
      targetScale = 1.0;
      stiffness = 0.028;
      damping = 0.82;
    } else if (wizardOrbit && wRect && wRect.width > 0) {
      // Rectangular rounded-corner trajectory (superellipse n=3.6) matching wizard modal
      // Hovers 15-35px outside the card, with gentle rare harmonic dips grazing 4-8px across the border
      const cx = wRect.left + wRect.width * 0.5;
      const cy = wRect.top + wRect.height * 0.5;
      const hw = wRect.width * 0.5;
      const hh = wRect.height * 0.5;
      const t = simTime;
      const ang = (t * 0.72) % (Math.PI * 2);

      // Superellipse power curve (flattens sides, rounds corners)
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const exp = 2 / 3.6; // ~0.555
      const normX = Math.sign(cosA) * Math.pow(Math.abs(cosA), exp);
      const normY = Math.sign(sinA) * Math.pow(Math.abs(sinA), exp);

      // Multi-harmonic oscillations that only rarely dip slightly (-6px) onto the card edge
      const xOsc = Math.sin(t * 0.38) * 16 + Math.cos(t * 0.89) * 9;
      const yOsc = Math.cos(t * 0.33) * 14 + Math.sin(t * 1.07) * 8;
      const rx = hw + 22 + xOsc;
      const ry = hh + 18 + yOsc;

      targetX = cx + normX * rx;
      targetY = cy + normY * ry;
      targetScale = 1.04 + 0.08 * Math.sin(t * 1.5);
      stiffness = 0.025;
      damping = 0.85;
    } else if (isAttracted) {
      idleMotor = 1.0;
      roamOffsetX = 0;
      roamOffsetY = 0;
      const orbitX = Math.sin(simTime * 1.25) * 15 + Math.cos(simTime * 0.72) * 8;
      const orbitY = Math.cos(simTime * 1.05) * 13 + Math.sin(simTime * 0.61) * 7;
      targetX = mouseX + orbitX;
      targetY = mouseY + orbitY;
      targetScale = 1.0;
      stiffness = 0.028;
      damping = 0.82;
    } else {
      idleMotor += (1.0 - idleMotor) * Math.min(1, 0.025 * dt);
      roamTime += dtSec * idleMotor;
      const offDecay = Math.pow(0.985, dt);
      roamOffsetX *= offDecay;
      roamOffsetY *= offDecay;

      const [wx, wy] = wanderAt(roamTime);
      targetX = wx + roamOffsetX;
      targetY = wy + roamOffsetY;

      const sizeWave = Math.max(-1, Math.min(1, 0.90 * Math.sin(simTime * 0.34) + 0.18 * Math.cos(simTime * 0.77)));
      targetScale = isEditing ? 1.0 : 1.0 + sizeWave * 0.42;
      stiffness = 0.010 * idleMotor;
      damping = 0.89;
    }

    core.vx = (core.vx + (targetX - core.x) * stiffness * dt) * Math.pow(damping, dt);
    core.vy = (core.vy + (targetY - core.y) * stiffness * dt) * Math.pow(damping, dt);
    if (!isAttracted) {
      const spd = Math.hypot(core.vx, core.vy);
      if (spd > 4.2) {
        const k = 4.2 / spd;
        core.vx *= k;
        core.vy *= k;
      }
    }
    core.x += core.vx * dt;
    core.y += core.vy * dt;
    visualScale += (targetScale - visualScale) * Math.min(1, 0.06 * dt);

    // Strictly below all cards (z=1 < card z=2/8) whenever cursor is present, editing, or camera flying;
    // when no cursor (z=5), passes between z=2 (below orb) and z=8 (above orb) cards.
    // In wizard mode, lift entity canvas to z:95 (crisp on top of modal overlay z:80 and backdrop blur)
    const nextOrbZ = wizardOrbit ? 95 : (isIdleDepthMode ? 5 : 1);
    if (entityCanvas && nextOrbZ !== currentOrbZ) {
      currentOrbZ = nextOrbZ;
      entityCanvas.style.zIndex = String(currentOrbZ);
    }

    const depthAlpha = isAttracted
      ? 0.96
      : 0.74 + Math.min(0.24, Math.max(0, (visualScale - 0.6) * 0.28));

    if (cursorStyle === "comet-flare") {
      trail.push({ x: core.x, y: core.y });
      if (trail.length > 15) trail.shift();
    } else if (trail.length > 0) {
      trail.length = 0;
    }

    ctx.clearRect(0, 0, width, height);
    drawSelectedGrid(core.x, core.y, true);
    drawShockVisuals();
    updateAndDrawParticles(core.x, core.y, dt);

    updateCardTilts(dt, isEditing, isCameraFlying);

    if (eCtx) {
      eCtx.clearRect(0, 0, width, height);
    }
    drawCursorEntity(core.x, core.y, simTime, visualScale, depthAlpha);

    rafId = requestAnimationFrame(step);
  }

  function startLoop() {
    if (!rafId && enabled && !document.hidden && !reducedMotionQuery.matches && ctx) {
      readThemeColors();
      prevTs = 0;
      rafId = requestAnimationFrame(step);
    }
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    shocks.length = 0;
    clearCardTilts();
    drawStaticFrame();
  }

  let cardPointerQueued = false;
  let hoveredCardTarget = null;
  window.addEventListener(
    "pointermove",
    (e) => {
      cursorPresent = true;
      mouseX = e.clientX;
      mouseY = e.clientY;
      lastPointerMoveTs = performance.now();
      hoveredCardTarget = e.target?.closest?.(".group-card") || null;

      if (hasPrevMouse) {
        const dvx = Math.max(-55, Math.min(55, mouseX - prevMouseX));
        const dvy = Math.max(-55, Math.min(55, mouseY - prevMouseY));
        const rx = mouseX - core.x;
        const ry = mouseY - core.y;
        const torque = (rx * dvy - ry * dvx) / (rx * rx + ry * ry + 4200);
        const impulse = torque * 5.2 + dvx * 0.0028;
        cursorSpinVel = Math.max(-2.1, Math.min(2.7, cursorSpinVel + impulse));
      }
      prevMouseX = mouseX;
      prevMouseY = mouseY;
      hasPrevMouse = true;

      if (
        document.body.classList.contains("is-resizing-card") ||
        document.body.classList.contains("is-reordering-card")
      ) {
        hoveredCardTarget = null;
        return;
      }
      if (hoveredCardTarget && enabled && !reducedMotionQuery.matches && !cardPointerQueued) {
        cardPointerQueued = true;
        requestAnimationFrame(() => {
          cardPointerQueued = false;
          if (!hoveredCardTarget) return;
          const rect = hoveredCardTarget.getBoundingClientRect();
          hoveredCardTarget.style.setProperty("--px", `${mouseX - rect.left}px`);
          hoveredCardTarget.style.setProperty("--py", `${mouseY - rect.top}px`);
        });
      }
    },
    { passive: true }
  );

  const clearCursorPresence = () => {
    cursorPresent = false;
    hasPrevMouse = false;
    hoveredCardTarget = null;
  };

  window.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType !== "touch") {
        cursorPresent = true;
        mouseX = e.clientX;
        mouseY = e.clientY;
        lastPointerMoveTs = performance.now();
      }
    },
    { passive: true }
  );

  document.documentElement.addEventListener("mouseleave", clearCursorPresence);
  window.addEventListener("mouseout", (e) => {
    if (!e.relatedTarget) {
      clearCursorPresence();
    }
  });
  window.addEventListener("blur", clearCursorPresence);

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 140);
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopLoop();
    } else {
      startLoop();
    }
  });

  reducedMotionQuery.addEventListener("change", () => {
    if (reducedMotionQuery.matches) {
      stopLoop();
    } else {
      startLoop();
    }
  });

  resize();
  if (autoStart) {
    startLoop();
  }

  return {
    renderFrameNow() {
      if (!ctx) return;
      readThemeColors();
      ctx.clearRect(0, 0, width, height);
      drawSelectedGrid(core.x, core.y, enabled && !reducedMotionQuery.matches);
      updateAndDrawParticles(core.x, core.y, 0);
      if (eCtx) {
        eCtx.clearRect(0, 0, width, height);
      }
      if (enabled && !reducedMotionQuery.matches) {
        drawCursorEntity(core.x, core.y, simTime, visualScale, 0.96);
      }
    },
    setLowDpr(flag) {
      const next = Boolean(flag);
      if (next !== lowDpr) {
        lowDpr = next;
        resize();
      }
    },
    setAnimationsEnabled(flag) {
      enabled = Boolean(flag);
      document.documentElement.classList.toggle("no-animations", !enabled);
      if (enabled && !reducedMotionQuery.matches) {
        readThemeColors();
        startLoop();
      } else {
        stopLoop();
      }
    },
    setVisualStyles(opts = {}) {
      if (opts.gridStyle) gridStyle = opts.gridStyle;
      if (opts.cursorStyle) cursorStyle = opts.cursorStyle;
      if (typeof opts.showParticles === "boolean") {
        showParticles = opts.showParticles;
      }
      if (typeof opts.gridOpacity === "number" && Number.isFinite(opts.gridOpacity)) {
        gridOpacity = Math.min(1.0, Math.max(0.05, opts.gridOpacity));
        updateCachedGridStroke();
      }
      if (!enabled || reducedMotionQuery.matches) {
        drawStaticFrame();
      }
    },
    setCameraFlying(flag) {
      isCameraFlying = Boolean(flag);
    },
    setWizardOrbit(flag, rectFn = null) {
      const next = Boolean(flag);
      if (wizardOrbit && !next) {
        const wx = width * (0.5 + 0.31 * Math.sin(roamTime * 0.24) + 0.11 * Math.cos(roamTime * 0.51));
        const wy = height * (0.48 + 0.27 * Math.cos(roamTime * 0.19) + 0.09 * Math.sin(roamTime * 0.43));
        roamOffsetX = core.x - wx;
        roamOffsetY = core.y - wy;
        idleMotor = 0.12;
      }
      wizardOrbit = next;
      getWizardRect = next ? rectFn : null;
    },
    nudgeCameraParallax(dx, dy) {
      if (!enabled || reducedMotionQuery.matches) return;
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        p.x += dx * 0.16;
        p.y += dy * 0.16;
        if (p.x < -10) p.x += width + 20;
        if (p.x > width + 10) p.x -= width + 20;
        if (p.y < -10) p.y += height + 20;
        if (p.y > height + 10) p.y -= height + 20;
      }
    },
    setCardTilt(flag, strength) {
      tiltEnabled = flag !== false;
      if (typeof strength === "number" && Number.isFinite(strength)) {
        tiltStrength = Math.min(2.0, Math.max(0.1, strength));
      }
      if (tiltEnabled && cardTiltNodes.length === 0) {
        refreshCardTiltNodes();
      }
    },
    refreshCardLayout() {
      refreshCardTiltNodes();
      if (!cursorPresent && !document.body.classList.contains("is-editing") && !isCameraFlying) {
        randomizeIdleCardLayers();
      }
    },
    triggerShock(x, y, mode = "ripple", strength = 1.0) {
      const posX = typeof x === "number" && Number.isFinite(x) ? x : core.x;
      const posY = typeof y === "number" && Number.isFinite(y) ? y : core.y;
      spawnShock(posX, posY, mode, strength);
    },
    getCorePosition() {
      return { x: core.x, y: core.y };
    },
    refreshThemeColors() {
      readThemeColors();
      if (!enabled || reducedMotionQuery.matches) {
        drawStaticFrame();
      }
      requestAnimationFrame(() => {
        readThemeColors();
        if (!enabled || reducedMotionQuery.matches) {
          drawStaticFrame();
        }
      });
    }
  };
}
