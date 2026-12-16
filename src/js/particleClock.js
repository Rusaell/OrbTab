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
 * Partitioned Kinetic Particle Clock (Optimized Batched Renderer):
 * - Dedicated particle slice per character slot so unchanged digits never jump
 * - Cached theme gradient (zero per-frame gradient allocation)
 * - Batched arc drawing across alpha buckets (~4 fill calls/frame total)
 */
export function initParticleClock() {
  const canvas = document.getElementById("particle-clock");
  const ctx = canvas ? canvas.getContext("2d", { alpha: true }) : null;
  const srEl = document.getElementById("clock-sr-text");

  const maskCanvas = document.createElement("canvas");
  const maskCtx = maskCanvas.getContext("2d", { willReadFrequently: true });

  const MAX_SLOTS = 8;
  const SLOT_POOL_SIZE = 96;
  const TOTAL_POOL = MAX_SLOTS * SLOT_POOL_SIZE;

  const pool = Array.from({ length: TOTAL_POOL }, (_, idx) => {
    const slot = Math.floor(idx / SLOT_POOL_SIZE);
    return {
      slot,
      x: 24 + slot * 34,
      y: 32,
      vx: 0,
      vy: 0,
      tx: 24 + slot * 34,
      ty: 32,
      alpha: 0,
      targetAlpha: 0,
      phase: Math.random() * Math.PI * 2,
      speedMul: 0.75 + Math.random() * 0.55,
      size: 1.15 + Math.random() * 0.48
    };
  });

  // Reusable scratch buckets to avoid GC allocations inside render loop
  const drawPtsX = new Float32Array(TOTAL_POOL);
  const drawPtsY = new Float32Array(TOTAL_POOL);
  const drawPtsR = new Float32Array(TOTAL_POOL);
  const drawPtsA = new Float32Array(TOTAL_POOL);

  let width = 268;
  let height = 64;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let lastChars = [];
  let activeSlotCount = 5;
  let showSeconds = false;
  let animationsEnabled = true;
  let lowDpr = false;
  let skipBootScatter = false;
  let visible = true;
  const glyphCache = new Map();

  let rafId = null;
  let morphFramesLeft = 0;
  let hoverActive = false;
  let hoverX = -999;
  let hoverY = -999;
  let simTime = 0;
  let prevTs = 0;

  let palette = {
    text: "#f1f5f9",
    primary: "#38bdf8",
    secondary: "#a78bfa"
  };
  let cachedGrad = null;

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  function rebuildCachedGradient() {
    if (!ctx) return;
    const g = ctx.createLinearGradient(0, 0, width, 0);
    g.addColorStop(0, palette.text);
    g.addColorStop(0.55, palette.primary);
    g.addColorStop(1, palette.secondary);
    cachedGrad = g;
  }

  function readPalette() {
    const cs = getComputedStyle(document.documentElement);
    palette = {
      text: cs.getPropertyValue("--text-primary").trim() || palette.text,
      primary: cs.getPropertyValue("--accent-primary").trim() || palette.primary,
      secondary: cs.getPropertyValue("--accent-secondary").trim() || palette.secondary
    };
    rebuildCachedGradient();
  }

  function configureSize(withSeconds) {
    showSeconds = Boolean(withSeconds);
    width = showSeconds ? 348 : 268;
    height = 64;
    dpr = lowDpr ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    if (canvas) {
      canvas.classList.toggle("has-seconds", showSeconds);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    maskCanvas.width = width;
    maskCanvas.height = height;
    rebuildCachedGradient();
  }

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function getGlyphOffsets(ch) {
    if (glyphCache.has(ch)) {
      return glyphCache.get(ch);
    }
    const boxW = 56;
    const cx = 28;
    maskCtx.clearRect(0, 0, boxW, height);
    maskCtx.fillStyle = "#ffffff";
    maskCtx.font = "800 50px Inter, system-ui, -apple-system, sans-serif";
    maskCtx.textBaseline = "middle";
    maskCtx.textAlign = "center";
    maskCtx.fillText(ch, cx, height * 0.52);

    const imgData = maskCtx.getImageData(0, 0, boxW, height).data;
    const offsets = [];
    const step = 3;

    for (let y = 4; y < height - 4; y += step) {
      for (let lx = 0; lx < boxW; lx += step) {
        if (imgData[(y * boxW + lx) * 4 + 3] > 102) {
          offsets.push({ dx: lx - cx, y });
        }
      }
    }

    shuffleArray(offsets);
    const sliced = offsets.slice(0, SLOT_POOL_SIZE);
    glyphCache.set(ch, sliced);
    return sliced;
  }

  function sampleSlotTargets(ch, slotCenterX) {
    const offsets = getGlyphOffsets(ch);
    const out = new Array(offsets.length);
    for (let i = 0; i < offsets.length; i += 1) {
      out[i] = { x: slotCenterX + offsets[i].dx, y: offsets[i].y };
    }
    return out;
  }

  function updateTimeTargets(timeStr) {
    const chars = Array.from(timeStr);
    activeSlotCount = Math.min(MAX_SLOTS, chars.length);
    const instantMode = !animationsEnabled || reducedMotionQuery.matches;
    const isInitialBoot = lastChars.length === 0;
    const layoutChanged = chars.length !== lastChars.length;

    let cursorX = 18;
    let anySlotChanged = false;

    for (let s = 0; s < activeSlotCount; s += 1) {
      const ch = chars[s];
      const slotW = ch === ":" ? 16 : 36;
      const centerX = cursorX + slotW * 0.5;
      cursorX += slotW;

      const changed = layoutChanged || isInitialBoot || lastChars[s] !== ch;
      if (!changed) continue;
      anySlotChanged = true;

      const targets = sampleSlotTargets(ch, centerX);
      const baseIdx = s * SLOT_POOL_SIZE;

      for (let k = 0; k < SLOT_POOL_SIZE; k += 1) {
        const p = pool[baseIdx + k];
        if (k < targets.length) {
          const tgt = targets[k];
          const wasDormant = p.targetAlpha === 0;
          p.tx = tgt.x;
          p.ty = tgt.y;
          p.targetAlpha = 1;

          if (instantMode || isInitialBoot) {
            p.x = tgt.x;
            p.y = tgt.y;
            p.vx = 0;
            p.vy = 0;
            p.alpha = 1;
          } else if (wasDormant) {
            p.x = centerX + (Math.random() - 0.5) * 10;
            p.y = height * 0.5 + (Math.random() - 0.5) * 14;
            p.vx = (tgt.x - p.x) * 0.08 + (Math.random() - 0.5) * 2.4;
            p.vy = (tgt.y - p.y) * 0.08 + (Math.random() - 0.5) * 2.4;
            p.alpha = 0.1;
          } else {
            const dx = p.x - centerX;
            const dy = p.y - height * 0.5;
            const d = Math.max(4, Math.hypot(dx, dy));
            const burst = 1.6 + Math.random() * 2.1;
            const swirl = (Math.random() > 0.5 ? 1 : -1) * (1.2 + Math.random() * 1.4);
            p.vx += (dx / d) * burst + (-dy / d) * swirl;
            p.vy += (dy / d) * burst + (dx / d) * swirl;
          }
        } else {
          if (p.targetAlpha === 1 && !instantMode) {
            const dx = p.x - centerX;
            const dy = p.y - height * 0.5;
            const d = Math.max(4, Math.hypot(dx, dy));
            p.vx += (dx / d) * 1.5;
            p.vy += (dy / d) * 1.5;
          }
          p.targetAlpha = 0;
          if (instantMode) p.alpha = 0;
        }
      }
    }

    for (let s = activeSlotCount; s < MAX_SLOTS; s += 1) {
      const baseIdx = s * SLOT_POOL_SIZE;
      for (let k = 0; k < SLOT_POOL_SIZE; k += 1) {
        pool[baseIdx + k].targetAlpha = 0;
        if (instantMode) pool[baseIdx + k].alpha = 0;
      }
    }

    lastChars = chars;
    if (anySlotChanged) {
      morphFramesLeft = instantMode ? 1 : 120;
    }
  }

  function drawParticles(dt) {
    if (!ctx || !visible) return;
    ctx.clearRect(0, 0, width, height);

    const instant = !animationsEnabled || reducedMotionQuery.matches;
    const limit = activeSlotCount * SLOT_POOL_SIZE;
    const dampPow = Math.pow(0.835, dt);
    const alphaStep = Math.min(1, 0.095 * dt);

    let count = 0;

    for (let i = 0; i < limit; i += 1) {
      const p = pool[i];
      if (p.alpha < 0.02 && p.targetAlpha === 0) continue;

      if (!instant) {
        p.vx = (p.vx + (p.tx - p.x) * 0.058 * dt) * dampPow;
        p.vy = (p.vy + (p.ty - p.y) * 0.058 * dt) * dampPow;

        if (hoverActive) {
          const hdx = p.x - hoverX;
          const hdy = p.y - hoverY;
          const hd2 = hdx * hdx + hdy * hdy;
          if (hd2 < 1450 && hd2 > 1) {
            const hd = Math.sqrt(hd2);
            const force = (1 - hd / 38) * 2.1 * dt;
            p.vx += (hdx / hd) * force;
            p.vy += (hdy / hd) * force;
          }
        }

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.alpha += (p.targetAlpha - p.alpha) * alphaStep;
      }

      if (p.alpha <= 0.03) continue;

      const t = simTime * p.speedMul + p.phase;
      const ox = instant ? 0 : Math.sin(t * 1.45) * 0.72 + Math.cos(t * 0.85) * 0.32;
      const oy = instant ? 0 : Math.cos(t * 1.25) * 0.72 + Math.sin(t * 0.75) * 0.32;

      drawPtsX[count] = p.x + ox;
      drawPtsY[count] = p.y + oy;
      drawPtsR[count] = p.size;
      drawPtsA[count] = p.alpha;
      count += 1;
    }

    if (count === 0) return;

    // Pass 1: Batched soft aura halo (1 draw call for settled dots)
    ctx.fillStyle = palette.primary;
    ctx.globalAlpha = 0.20;
    ctx.beginPath();
    for (let i = 0; i < count; i += 1) {
      if (drawPtsA[i] < 0.5) continue;
      const r = drawPtsR[i] * 2.1;
      ctx.moveTo(drawPtsX[i] + r, drawPtsY[i]);
      ctx.arc(drawPtsX[i], drawPtsY[i], r, 0, Math.PI * 2);
    }
    ctx.fill();

    // Pass 2: Batched crisp gradient cores in 2 alpha bands (steady + fading)
    ctx.fillStyle = cachedGrad || palette.primary;

    ctx.globalAlpha = 0.94;
    ctx.beginPath();
    let hasFade = false;
    for (let i = 0; i < count; i += 1) {
      if (drawPtsA[i] < 0.72) {
        hasFade = true;
        continue;
      }
      const r = drawPtsR[i];
      ctx.moveTo(drawPtsX[i] + r, drawPtsY[i]);
      ctx.arc(drawPtsX[i], drawPtsY[i], r, 0, Math.PI * 2);
    }
    ctx.fill();

    if (hasFade) {
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      for (let i = 0; i < count; i += 1) {
        if (drawPtsA[i] >= 0.72) continue;
        const r = drawPtsR[i];
        ctx.moveTo(drawPtsX[i] + r, drawPtsY[i]);
        ctx.arc(drawPtsX[i], drawPtsY[i], r, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    ctx.globalAlpha = 1;
  }

  function loop(ts) {
    if (!visible || document.hidden) {
      rafId = null;
      return;
    }

    if (!prevTs) prevTs = ts;
    const rawDt = Math.min(48, Math.max(4, ts - prevTs));
    const instant = !animationsEnabled || reducedMotionQuery.matches;

    if (!instant && morphFramesLeft <= 0 && !hoverActive && rawDt < 31) {
      rafId = requestAnimationFrame(loop);
      return;
    }

    prevTs = ts;
    const dt = rawDt / 16.667;
    simTime += rawDt / 1000;

    if (morphFramesLeft > 0) {
      morphFramesLeft -= 1;
    }

    drawParticles(dt);

    if (instant) {
      rafId = null;
      return;
    }
    rafId = requestAnimationFrame(loop);
  }

  function wakeLoop() {
    if (!visible || document.hidden) return;
    if (!rafId) {
      prevTs = 0;
      rafId = requestAnimationFrame(loop);
    }
  }

  if (canvas) {
    canvas.addEventListener("pointermove", (e) => {
      const rect = canvas.getBoundingClientRect();
      hoverX = e.clientX - rect.left;
      hoverY = e.clientY - rect.top;
      hoverActive = true;
      morphFramesLeft = Math.max(morphFramesLeft, 50);
      wakeLoop();
    });
    canvas.addEventListener("pointerleave", () => {
      hoverActive = false;
      morphFramesLeft = Math.max(morphFramesLeft, 50);
      wakeLoop();
    });
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    } else if (visible) {
      wakeLoop();
    }
  });

  configureSize(false);
  readPalette();

  return {
    setLowDpr(flag) {
      const next = Boolean(flag);
      if (next !== lowDpr) {
        lowDpr = next;
        configureSize(showSeconds);
        drawParticles(1);
      }
    },
    update(timeStr, options) {
      const { showClock, showSeconds: withSec, animations, skipScatter } = options;
      visible = Boolean(showClock);
      animationsEnabled = Boolean(animations);
      if (skipScatter !== undefined) {
        skipBootScatter = Boolean(skipScatter);
      }

      if (srEl) {
        srEl.textContent = timeStr;
      }
      if (!visible) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        return;
      }

      if (withSec !== showSeconds) {
        configureSize(withSec);
        lastChars = [];
      }

      if (timeStr !== lastChars.join("")) {
        updateTimeTargets(timeStr);
      }

      if (!animationsEnabled || reducedMotionQuery.matches) {
        drawParticles(1);
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        wakeLoop();
      }
    },
    refreshTheme() {
      readPalette();
      if (!animationsEnabled || reducedMotionQuery.matches) {
        drawParticles(1);
      }
      requestAnimationFrame(() => {
        readPalette();
        if (!animationsEnabled || reducedMotionQuery.matches) {
          drawParticles(1);
        }
      });
    }
  };
}
