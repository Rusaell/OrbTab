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

export function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

export function hexToRgb(hex) {
  const clean = String(hex || "#000000").replace("#", "").padEnd(6, "0").slice(0, 6);
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return [0, 0, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHex(r, g, b) {
  const toHex = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }
  return [h, s * 100, l * 100];
}

export function hslToHex(h, s, l) {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;

  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (hn < 60) { rp = c; gp = x; }
  else if (hn < 120) { rp = x; gp = c; }
  else if (hn < 180) { gp = c; bp = x; }
  else if (hn < 240) { gp = x; bp = c; }
  else if (hn < 300) { rp = x; bp = c; }
  else { rp = c; bp = x; }

  return rgbToHex((rp + m) * 255, (gp + m) * 255, (bp + m) * 255);
}

export function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function inferToneFromHex(hex) {
  return relativeLuminance(hex) > 0.38 ? "light" : "dark";
}

export function generatePaletteFromSeed(seedHex, baseTone = "dark") {
  const [r, g, b] = hexToRgb(seedHex);
  const [h, s, l] = rgbToHsl(r, g, b);
  const isNeutralHue = s < 8;
  const safeSat = isNeutralHue ? 10 : clamp(s, 32, 90);

  if (baseTone === "light") {
    const bgBase = hslToHex(h, isNeutralHue ? 8 : clamp(s * 0.25, 10, 32), 95);
    const surface = hslToHex(h, isNeutralHue ? 4 : clamp(s * 0.14, 4, 20), 99);
    const textPrimary = hslToHex(h, isNeutralHue ? 10 : clamp(s * 0.28, 12, 34), 12);

    // Ensure vivid readable accent against light surface
    const accL = clamp(l < 52 && l > 24 ? l : 44, 34, 52);
    const accentPrimary = isNeutralHue ? hslToHex(215, 72, 46) : hslToHex(h, clamp(s, 58, 92), accL);
    const accentSecondary = isNeutralHue
      ? hslToHex(262, 68, 52)
      : hslToHex((h + 38) % 360, clamp(safeSat * 0.92, 52, 88), clamp(accL + 6, 38, 56));

    return {
      role: "light",
      bgBase,
      surface,
      textPrimary,
      accentPrimary,
      accentSecondary
    };
  }

  // Dark atmospheric palette derived cleanly from seed hue
  const bgL = l < 12 ? clamp(l, 4, 9) : 6;
  const bgBase = hslToHex(h, isNeutralHue ? 8 : clamp(s * 0.45, 16, 46), bgL);
  const surface = hslToHex(h, isNeutralHue ? 10 : clamp(s * 0.36, 14, 38), bgL + 6);
  const textPrimary = hslToHex(h, isNeutralHue ? 8 : clamp(s * 0.24, 10, 28), 95);

  const accL = clamp(l > 48 && l < 76 ? l : 65, 56, 74);
  const accentPrimary = isNeutralHue ? hslToHex(205, 84, 64) : hslToHex(h, clamp(s, 62, 94), accL);
  const accentSecondary = isNeutralHue
    ? hslToHex(265, 78, 70)
    : hslToHex((h + 42) % 360, clamp(safeSat * 0.95, 58, 90), clamp(accL + 4, 60, 78));

  return {
    role: "dark",
    bgBase,
    surface,
    textPrimary,
    accentPrimary,
    accentSecondary
  };
}

function rateMetric(value, thresholds) {
  if (value < thresholds[0]) return "bad";
  if (value < thresholds[1]) return "medium";
  if (value < thresholds[2]) return "good";
  return "great";
}

export function evaluatePalette(palette) {
  const bg = palette.bgBase || "#090d16";
  const surf = palette.surface || "#141b2d";
  const txt = palette.textPrimary || "#f1f5f9";
  const acc1 = palette.accentPrimary || "#38bdf8";
  const acc2 = palette.accentSecondary || "#a78bfa";

  const textBgRatio = contrastRatio(txt, bg);
  const textSurfRatio = contrastRatio(txt, surf);
  const minTextRatio = Math.min(textBgRatio, textSurfRatio);

  const acc1BgRatio = contrastRatio(acc1, bg);
  const acc1SurfRatio = contrastRatio(acc1, surf);
  const minAccentRatio = Math.min(acc1BgRatio, acc1SurfRatio);

  const [h1, s1, l1] = rgbToHsl(...hexToRgb(acc1));
  const [h2, s2, l2] = rgbToHsl(...hexToRgb(acc2));
  const [hb, sb] = rgbToHsl(...hexToRgb(bg));

  let hueDiff = Math.abs(h1 - h2);
  if (hueDiff > 180) hueDiff = 360 - hueDiff;

  // Color harmony score (0..100): rewards analogous (15..60), triadic (105..135), complementary (150..180)
  // and penalizes muddy mid-clashes or invisible low-contrast text/accents.
  let harmonyScore = 82;
  if (s1 > 15 && s2 > 15) {
    if (hueDiff < 12) harmonyScore = 76; // monochromatic
    else if (hueDiff <= 65) harmonyScore = 95; // analogous harmony
    else if (hueDiff >= 105 && hueDiff <= 180) harmonyScore = 90; // triadic / complementary
    else harmonyScore = 66; // awkward off-angle
  }
  if (sb > 20) {
    let bgDiff = Math.abs(h1 - hb);
    if (bgDiff > 180) bgDiff = 360 - bgDiff;
    if (bgDiff > 65 && bgDiff < 110 && s1 > 55) {
      harmonyScore -= 12;
    }
  }
  if (Math.abs(l1 - l2) > 45) {
    harmonyScore -= 10;
  }
  harmonyScore = clamp(Math.round(harmonyScore), 25, 100);

  const textTier = rateMetric(minTextRatio, [3.0, 4.5, 7.0]);
  const accentTier = rateMetric(minAccentRatio, [2.2, 3.4, 5.0]);
  const harmonyTier = rateMetric(harmonyScore, [50, 70, 86]);

  const textPts = clamp((minTextRatio / 7.5) * 100, 10, 100);
  const accPts = clamp((minAccentRatio / 5.5) * 100, 10, 100);
  const overallScore = Math.round(textPts * 0.45 + accPts * 0.30 + harmonyScore * 0.25);
  const overallTier = rateMetric(overallScore, [45, 65, 82]);

  return {
    textRatio: Number(minTextRatio.toFixed(1)),
    accentRatio: Number(minAccentRatio.toFixed(1)),
    harmonyScore,
    overallScore,
    textTier,
    accentTier,
    harmonyTier,
    overallTier
  };
}

export function generateRandomSeed(prevHue = null) {
  let hue = Math.floor(Math.random() * 360);
  if (typeof prevHue === "number" && Number.isFinite(prevHue)) {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      let diff = Math.abs(hue - prevHue);
      if (diff > 180) diff = 360 - diff;
      if (diff >= 48) break;
      hue = Math.floor(Math.random() * 360);
    }
  }
  const sat = 60 + Math.floor(Math.random() * 28);
  const light = 50 + Math.floor(Math.random() * 16);
  return {
    hue,
    seedHex: hslToHex(hue, sat, light)
  };
}
