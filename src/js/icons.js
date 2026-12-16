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

import { getRuntimeURL, supportsChromiumFavicon } from "./platform.js";

const SVG_NS = "http://www.w3.org/2000/svg";

export function svgEl(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) {
      node.setAttribute(k, String(v));
    }
  }
  for (const child of children) {
    if (typeof child === "string") {
      node.appendChild(document.createTextNode(child));
    } else if (child) {
      node.appendChild(child);
    }
  }
  return node;
}

function makeIconSvg(children, viewBox = "0 0 24 24", size = 18, extraAttrs = {}) {
  return svgEl(
    "svg",
    {
      viewBox,
      width: size,
      height: size,
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.9",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
      ...extraAttrs
    },
    children
  );
}

export function createUiIcon(name, size = 18) {
  switch (name) {
    case "settings":
      return makeIconSvg([
        svgEl("circle", { cx: 12, cy: 12, r: 3.2 }),
        svgEl("path", {
          d: "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
        })
      ], "0 0 24 24", size);
    case "check":
      return makeIconSvg([svgEl("polyline", { points: "20 6 9 17 4 12" })], "0 0 24 24", size);
    case "close":
      return makeIconSvg([
        svgEl("line", { x1: 18, y1: 6, x2: 6, y2: 18 }),
        svgEl("line", { x1: 6, y1: 6, x2: 18, y2: 18 })
      ], "0 0 24 24", size);
    case "plus":
      return makeIconSvg([
        svgEl("line", { x1: 12, y1: 5, x2: 12, y2: 19 }),
        svgEl("line", { x1: 5, y1: 12, x2: 19, y2: 12 })
      ], "0 0 24 24", size);
    case "edit":
      return makeIconSvg([
        svgEl("path", { d: "M12 20h9" }),
        svgEl("path", { d: "M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" })
      ], "0 0 24 24", size);
    case "trash":
      return makeIconSvg([
        svgEl("polyline", { points: "3 6 5 6 21 6" }),
        svgEl("path", { d: "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" })
      ], "0 0 24 24", size);
    case "search":
      return makeIconSvg([
        svgEl("circle", { cx: 11, cy: 11, r: 7 }),
        svgEl("line", { x1: 20, y1: 20, x2: 16.2, y2: 16.2 })
      ], "0 0 24 24", size);
    case "download":
      return makeIconSvg([
        svgEl("path", { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" }),
        svgEl("polyline", { points: "7 10 12 15 17 10" }),
        svgEl("line", { x1: 12, y1: 15, x2: 12, y2: 3 })
      ], "0 0 24 24", size);
    case "upload":
      return makeIconSvg([
        svgEl("path", { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" }),
        svgEl("polyline", { points: "17 8 12 3 7 8" }),
        svgEl("line", { x1: 12, y1: 3, x2: 12, y2: 15 })
      ], "0 0 24 24", size);
    case "code":
      return makeIconSvg([
        svgEl("polyline", { points: "16 18 22 12 16 6" }),
        svgEl("polyline", { points: "8 6 2 12 8 18" })
      ], "0 0 24 24", size);
    case "sliders":
      return makeIconSvg([
        svgEl("line", { x1: 4, y1: 21, x2: 4, y2: 14 }),
        svgEl("line", { x1: 4, y1: 10, x2: 4, y2: 3 }),
        svgEl("line", { x1: 12, y1: 21, x2: 12, y2: 12 }),
        svgEl("line", { x1: 12, y1: 8, x2: 12, y2: 3 }),
        svgEl("line", { x1: 20, y1: 21, x2: 20, y2: 16 }),
        svgEl("line", { x1: 20, y1: 12, x2: 20, y2: 3 }),
        svgEl("line", { x1: 1, y1: 14, x2: 7, y2: 14 }),
        svgEl("line", { x1: 9, y1: 8, x2: 15, y2: 8 }),
        svgEl("line", { x1: 17, y1: 16, x2: 23, y2: 16 })
      ], "0 0 24 24", size);
    case "arrow-left":
      return makeIconSvg([svgEl("polyline", { points: "15 18 9 12 15 6" })], "0 0 24 24", size);
    case "arrow-right":
      return makeIconSvg([svgEl("polyline", { points: "9 18 15 12 9 6" })], "0 0 24 24", size);
    case "sun":
      return makeIconSvg([
        svgEl("circle", { cx: 12, cy: 12, r: 4 }),
        svgEl("path", { d: "M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" })
      ], "0 0 24 24", size);
    case "moon":
      return makeIconSvg([
        svgEl("path", { d: "M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" })
      ], "0 0 24 24", size);
    case "note":
      return makeIconSvg([
        svgEl("path", { d: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" }),
        svgEl("polyline", { points: "14 2 14 8 20 8" }),
        svgEl("line", { x1: 8, y1: 13, x2: 16, y2: 13 }),
        svgEl("line", { x1: 8, y1: 17, x2: 13, y2: 17 })
      ], "0 0 24 24", size);
    case "paste":
      return makeIconSvg([
        svgEl("path", { d: "M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" }),
        svgEl("rect", { x: 8, y: 2, width: 8, height: 4, rx: 1 })
      ], "0 0 24 24", size);
    case "copy":
      return makeIconSvg([
        svgEl("rect", { x: 9, y: 9, width: 13, height: 13, rx: 2 }),
        svgEl("path", { d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" })
      ], "0 0 24 24", size);
    case "external":
      return makeIconSvg([
        svgEl("path", { d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" }),
        svgEl("polyline", { points: "15 3 21 3 21 9" }),
        svgEl("line", { x1: 10, y1: 14, x2: 21, y2: 3 })
      ], "0 0 24 24", size);
    case "eye":
      return makeIconSvg([
        svgEl("path", { d: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" }),
        svgEl("circle", { cx: 12, cy: 12, r: 3 })
      ], "0 0 24 24", size);
    case "eye-off":
      return makeIconSvg([
        svgEl("path", { d: "M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" }),
        svgEl("line", { x1: 1, y1: 1, x2: 23, y2: 23 })
      ], "0 0 24 24", size);
    case "grip":
      return makeIconSvg(
        [
          svgEl("circle", { cx: 9, cy: 5.5, r: 1.35, fill: "currentColor", stroke: "none" }),
          svgEl("circle", { cx: 15, cy: 5.5, r: 1.35, fill: "currentColor", stroke: "none" }),
          svgEl("circle", { cx: 9, cy: 12, r: 1.35, fill: "currentColor", stroke: "none" }),
          svgEl("circle", { cx: 15, cy: 12, r: 1.35, fill: "currentColor", stroke: "none" }),
          svgEl("circle", { cx: 9, cy: 18.5, r: 1.35, fill: "currentColor", stroke: "none" }),
          svgEl("circle", { cx: 15, cy: 18.5, r: 1.35, fill: "currentColor", stroke: "none" })
        ],
        "0 0 24 24",
        size
      );
    case "arrow-up-right":
      return makeIconSvg([
        svgEl("line", { x1: 7, y1: 17, x2: 17, y2: 7 }),
        svgEl("polyline", { points: "7 7 17 7 17 17" })
      ], "0 0 24 24", size);
    default:
      return makeIconSvg([svgEl("circle", { cx: 12, cy: 12, r: 8 })], "0 0 24 24", size);
  }
}

export const GROUP_ICON_NAMES = [
  "play",
  "film",
  "music",
  "headphones",
  "tv",
  "camera",
  "gamepad",
  "shopping",
  "wallet",
  "tag",
  "package",
  "car",
  "mail",
  "message",
  "send",
  "users",
  "bell",
  "sparkles",
  "lightbulb",
  "book",
  "compass",
  "search",
  "wrench",
  "terminal",
  "code",
  "cpu",
  "server",
  "database",
  "cloud",
  "wifi",
  "globe",
  "bookmark",
  "folder",
  "calendar",
  "shield",
  "lock",
  "star",
  "heart",
  "home",
  "zap"
];

export function createGroupIcon(name, size = 16) {
  switch (name) {
    case "play":
      return makeIconSvg([svgEl("polygon", { points: "6 4 20 12 6 20 6 4" })], "0 0 24 24", size);
    case "film":
      return makeIconSvg([
        svgEl("rect", { x: 2, y: 4, width: 20, height: 16, rx: 2 }),
        svgEl("path", { d: "M7 4v16M17 4v16M2 9h5M17 9h5M2 15h5M17 15h5" })
      ], "0 0 24 24", size);
    case "music":
      return makeIconSvg([
        svgEl("path", { d: "M9 18V5l12-2v13" }),
        svgEl("circle", { cx: 6, cy: 18, r: 3 }),
        svgEl("circle", { cx: 18, cy: 16, r: 3 })
      ], "0 0 24 24", size);
    case "headphones":
      return makeIconSvg([
        svgEl("path", { d: "M3 14v-3a9 9 0 0 1 18 0v3" }),
        svgEl("path", { d: "M21 15a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2h3Z" }),
        svgEl("path", { d: "M3 15a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2H3Z" })
      ], "0 0 24 24", size);
    case "tv":
      return makeIconSvg([
        svgEl("rect", { x: 2, y: 7, width: 20, height: 14, rx: 2 }),
        svgEl("polyline", { points: "17 2 12 7 7 2" })
      ], "0 0 24 24", size);
    case "camera":
      return makeIconSvg([
        svgEl("path", { d: "M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2Z" }),
        svgEl("circle", { cx: 12, cy: 13, r: 4 })
      ], "0 0 24 24", size);
    case "gamepad":
      return makeIconSvg([
        svgEl("rect", { x: 2, y: 6, width: 20, height: 12, rx: 4 }),
        svgEl("line", { x1: 6, y1: 12, x2: 10, y2: 12 }),
        svgEl("line", { x1: 8, y1: 10, x2: 8, y2: 14 }),
        svgEl("circle", { cx: 15.5, cy: 11, r: 0.8 }),
        svgEl("circle", { cx: 17.5, cy: 13, r: 0.8 })
      ], "0 0 24 24", size);
    case "shopping":
      return makeIconSvg([
        svgEl("path", { d: "M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" }),
        svgEl("line", { x1: 3, y1: 6, x2: 21, y2: 6 }),
        svgEl("path", { d: "M16 10a4 4 0 0 1-8 0" })
      ], "0 0 24 24", size);
    case "wallet":
      return makeIconSvg([
        svgEl("path", { d: "M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" }),
        svgEl("path", { d: "M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" })
      ], "0 0 24 24", size);
    case "tag":
      return makeIconSvg([
        svgEl("path", { d: "M12 2H2v10l9.29 9.29a2 2 0 0 0 2.83 0l6.17-6.17a2 2 0 0 0 0-2.83Z" }),
        svgEl("circle", { cx: 7, cy: 7, r: 1.2 })
      ], "0 0 24 24", size);
    case "package":
      return makeIconSvg([
        svgEl("path", { d: "M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" }),
        svgEl("polyline", { points: "3.27 6.96 12 12.01 20.73 6.96" }),
        svgEl("line", { x1: 12, y1: 22.08, x2: 12, y2: 12 })
      ], "0 0 24 24", size);
    case "car":
      return makeIconSvg([
        svgEl("path", { d: "M14 16H9m10 0h3v-3.15a1 1 0 0 0-.84-.99L16 11l-2.7-3.6a1 1 0 0 0-.8-.4H5.24a2 2 0 0 0-1.8 1.1l-.8 1.63A6 6 0 0 0 2 12.42V16h2" }),
        svgEl("circle", { cx: 6.5, cy: 16.5, r: 2.5 }),
        svgEl("circle", { cx: 16.5, cy: 16.5, r: 2.5 })
      ], "0 0 24 24", size);
    case "mail":
      return makeIconSvg([
        svgEl("rect", { x: 2, y: 4, width: 20, height: 16, rx: 3 }),
        svgEl("polyline", { points: "22,6 12,13 2,6" })
      ], "0 0 24 24", size);
    case "message":
      return makeIconSvg([
        svgEl("path", { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" })
      ], "0 0 24 24", size);
    case "send":
      return makeIconSvg([
        svgEl("line", { x1: 22, y1: 2, x2: 11, y2: 13 }),
        svgEl("polygon", { points: "22 2 15 22 11 13 2 9 22 2" })
      ], "0 0 24 24", size);
    case "users":
      return makeIconSvg([
        svgEl("path", { d: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" }),
        svgEl("circle", { cx: 9, cy: 7, r: 4 }),
        svgEl("path", { d: "M23 21v-2a4 4 0 0 0-3-3.87" }),
        svgEl("path", { d: "M16 3.13a4 4 0 0 1 0 7.75" })
      ], "0 0 24 24", size);
    case "bell":
      return makeIconSvg([
        svgEl("path", { d: "M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" }),
        svgEl("path", { d: "M13.73 21a2 2 0 0 1-3.46 0" })
      ], "0 0 24 24", size);
    case "sparkles":
      return makeIconSvg([
        svgEl("path", { d: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" }),
        svgEl("path", { d: "M19 3v3M20.5 4.5h-3" })
      ], "0 0 24 24", size);
    case "lightbulb":
      return makeIconSvg([
        svgEl("path", { d: "M9 18h6M10 22h4" }),
        svgEl("path", { d: "M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14" })
      ], "0 0 24 24", size);
    case "book":
      return makeIconSvg([
        svgEl("path", { d: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20" }),
        svgEl("path", { d: "M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" })
      ], "0 0 24 24", size);
    case "compass":
      return makeIconSvg([
        svgEl("circle", { cx: 12, cy: 12, r: 9 }),
        svgEl("polygon", { points: "16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" })
      ], "0 0 24 24", size);
    case "search":
      return makeIconSvg([
        svgEl("circle", { cx: 11, cy: 11, r: 7 }),
        svgEl("line", { x1: 20, y1: 20, x2: 16.2, y2: 16.2 })
      ], "0 0 24 24", size);
    case "wrench":
      return makeIconSvg([
        svgEl("path", { d: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z" })
      ], "0 0 24 24", size);
    case "terminal":
      return makeIconSvg([
        svgEl("polyline", { points: "4 17 10 11 4 5" }),
        svgEl("line", { x1: 12, y1: 19, x2: 20, y2: 19 })
      ], "0 0 24 24", size);
    case "code":
      return makeIconSvg([
        svgEl("polyline", { points: "16 18 22 12 16 6" }),
        svgEl("polyline", { points: "8 6 2 12 8 18" })
      ], "0 0 24 24", size);
    case "cpu":
      return makeIconSvg([
        svgEl("rect", { x: 6, y: 6, width: 12, height: 12, rx: 2 }),
        svgEl("rect", { x: 9, y: 9, width: 6, height: 6 }),
        svgEl("path", { d: "M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" })
      ], "0 0 24 24", size);
    case "server":
      return makeIconSvg([
        svgEl("rect", { x: 2, y: 3, width: 20, height: 7, rx: 2 }),
        svgEl("rect", { x: 2, y: 14, width: 20, height: 7, rx: 2 }),
        svgEl("line", { x1: 6, y1: 6.5, x2: 6.01, y2: 6.5 }),
        svgEl("line", { x1: 6, y1: 17.5, x2: 6.01, y2: 17.5 })
      ], "0 0 24 24", size);
    case "database":
      return makeIconSvg([
        svgEl("ellipse", { cx: 12, cy: 5, rx: 9, ry: 3 }),
        svgEl("path", { d: "M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" }),
        svgEl("path", { d: "M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" })
      ], "0 0 24 24", size);
    case "cloud":
      return makeIconSvg([
        svgEl("path", { d: "M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10Z" })
      ], "0 0 24 24", size);
    case "wifi":
      return makeIconSvg([
        svgEl("path", { d: "M5 12.55a11 11 0 0 1 14.08 0" }),
        svgEl("path", { d: "M1.42 9a16 16 0 0 1 21.16 0" }),
        svgEl("path", { d: "M8.53 16.11a6 6 0 0 1 6.95 0" }),
        svgEl("line", { x1: 12, y1: 20, x2: 12.01, y2: 20 })
      ], "0 0 24 24", size);
    case "globe":
      return makeIconSvg([
        svgEl("circle", { cx: 12, cy: 12, r: 9 }),
        svgEl("line", { x1: 3, y1: 12, x2: 21, y2: 12 }),
        svgEl("path", { d: "M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18Z" })
      ], "0 0 24 24", size);
    case "bookmark":
      return makeIconSvg([svgEl("path", { d: "M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2Z" })], "0 0 24 24", size);
    case "folder":
      return makeIconSvg([
        svgEl("path", { d: "M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2Z" })
      ], "0 0 24 24", size);
    case "calendar":
      return makeIconSvg([
        svgEl("rect", { x: 3, y: 4, width: 18, height: 18, rx: 2 }),
        svgEl("line", { x1: 16, y1: 2, x2: 16, y2: 6 }),
        svgEl("line", { x1: 8, y1: 2, x2: 8, y2: 6 }),
        svgEl("line", { x1: 3, y1: 10, x2: 21, y2: 10 })
      ], "0 0 24 24", size);
    case "shield":
      return makeIconSvg([svgEl("path", { d: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" })], "0 0 24 24", size);
    case "lock":
      return makeIconSvg([
        svgEl("rect", { x: 3, y: 11, width: 18, height: 11, rx: 2 }),
        svgEl("path", { d: "M7 11V7a5 5 0 0 1 10 0v4" })
      ], "0 0 24 24", size);
    case "star":
      return makeIconSvg([
        svgEl("polygon", { points: "12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" })
      ], "0 0 24 24", size);
    case "heart":
      return makeIconSvg([
        svgEl("path", { d: "M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78Z" })
      ], "0 0 24 24", size);
    case "home":
      return makeIconSvg([
        svgEl("path", { d: "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" }),
        svgEl("polyline", { points: "9 22 9 12 15 12 15 22" })
      ], "0 0 24 24", size);
    case "zap":
      return makeIconSvg([svgEl("polygon", { points: "13 2 3 14 12 14 11 22 21 10 12 10 13 2" })], "0 0 24 24", size);
    default:
      return makeIconSvg([svgEl("circle", { cx: 12, cy: 12, r: 8 })], "0 0 24 24", size);
  }
}

const SERVICE_MATCHERS = [
  {
    test: (h) => h.includes("youtube.com") || h === "youtu.be",
    bg: "#dc2626",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "currentColor" }, [
        svgEl("polygon", { points: "9 7 18 12 9 17" })
      ])
  },
  {
    test: (h) => h.includes("rutube.ru"),
    bg: "#0f172a",
    fg: "#38bdf8",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2.4, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: "M6 18V6h6.5a3.5 3.5 0 0 1 0 7H6" }),
        svgEl("path", { d: "M12 13l5 5" }),
        svgEl("circle", { cx: 18, cy: 6, r: 2, fill: "currentColor", stroke: "none" })
      ])
  },
  {
    test: (h) => h.includes("animelib.org"),
    bg: "#ea580c",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2.2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: "M6 19L12 5l6 14" }),
        svgEl("path", { d: "M8.5 14h7" })
      ])
  },
  {
    test: (h) => h.includes("rutracker"),
    bg: "#1e3a8a",
    fg: "#93c5fd",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2.1, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: "M12 4v12" }),
        svgEl("polyline", { points: "7 11 12 16 17 11" }),
        svgEl("path", { d: "M5 20h14" })
      ])
  },
  {
    test: (h) => h.includes("ozon.ru"),
    bg: "#005bff",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2.6 }, [
        svgEl("circle", { cx: 12, cy: 12, r: 6.2 })
      ])
  },
  {
    test: (h) => h.includes("wildberries.ru"),
    bg: "#a81897",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2.2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("polyline", { points: "4 7 7.5 17 12 9 16.5 17 20 7" })
      ])
  },
  {
    test: (h) => h.includes("market.yandex"),
    bg: "#eab308",
    fg: "#18181b",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2.1, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: "M6 8h12l-1 11H7L6 8Z" }),
        svgEl("path", { d: "M9 8V6a3 3 0 0 1 6 0v2" })
      ])
  },
  {
    test: (h) => h.includes("emex.ru"),
    bg: "#0f766e",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("circle", { cx: 12, cy: 12, r: 3.5 }),
        svgEl("path", { d: "M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" })
      ])
  },
  {
    test: (h) => h.includes("avito.ru"),
    bg: "#1e293b",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "currentColor" }, [
        svgEl("circle", { cx: 8, cy: 8.5, r: 3.8, opacity: "0.95" }),
        svgEl("circle", { cx: 16.5, cy: 8, r: 2.6, opacity: "0.75" }),
        svgEl("circle", { cx: 8.5, cy: 16.5, r: 2.4, opacity: "0.6" }),
        svgEl("circle", { cx: 16, cy: 16, r: 3.4, opacity: "0.85" })
      ])
  },
  {
    test: (h) => h.includes("mail.google.com"),
    bg: "#1f2937",
    fg: "#f87171",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2.2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("rect", { x: 3, y: 5, width: 18, height: 14, rx: 2.5 }),
        svgEl("polyline", { points: "3 7 12 13.5 21 7" })
      ])
  },
  {
    test: (h) => h.includes("mail.yandex"),
    bg: "#dc2626",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2.2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("rect", { x: 3, y: 5, width: 18, height: 14, rx: 2.5 }),
        svgEl("polyline", { points: "3 7 12 13 21 7" })
      ])
  },
  {
    test: (h) => h.includes("mail.ru"),
    bg: "#005ff9",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2.1, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("circle", { cx: 12, cy: 12, r: 3.5 }),
        svgEl("path", { d: "M15.5 8.5v4a2.5 2.5 0 0 0 5 0V12a8.5 8.5 0 1 0-4.2 7.3" })
      ])
  },
  {
    test: (h) => h.includes("disroot.org"),
    bg: "#1f2937",
    fg: "#34d399",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2.1, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("circle", { cx: 12, cy: 12, r: 8 }),
        svgEl("path", { d: "M9 9h3.5a3.5 3.5 0 0 1 0 7H9Z" })
      ])
  },
  {
    test: (h) => h.includes("proton.me") || h.includes("protonmail"),
    bg: "#6d4aff",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2.1, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: "M12 3L4 7v5c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V7Z" }),
        svgEl("polyline", { points: "8 10 12 13 16 10" })
      ])
  },
  {
    test: (h) => h.includes("deepseek.com"),
    bg: "#3b82f6",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: "M4 13c2-4 6-6 10-5 2.5.6 4.5 2.5 5 5-2 4-6 6-10 5-2.4-.6-4.4-2.5-5-5Z" }),
        svgEl("circle", { cx: 14.5, cy: 11.5, r: 1.2, fill: "currentColor", stroke: "none" })
      ])
  },
  {
    test: (h) => h.includes("aistudio.google.com"),
    bg: "#1e1b4b",
    fg: "#a5b4fc",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "currentColor" }, [
        svgEl("path", { d: "M12 2L14.6 9.4 22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6Z" })
      ])
  },
  {
    test: (h) => h.includes("qwen"),
    bg: "#4f46e5",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2.2, "stroke-linecap": "round" }, [
        svgEl("circle", { cx: 11.5, cy: 11.5, r: 6.2 }),
        svgEl("line", { x1: 15, y1: 15, x2: 20, y2: 20 })
      ])
  },
  {
    test: (h) => h.includes("translate.google"),
    bg: "#2563eb",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: "M4 6h10M9 4v2c0 4.5-2.5 8-5 9.5" }),
        svgEl("path", { d: "M6 9.5c1.5 2.5 3.5 4.2 6 5.2" }),
        svgEl("path", { d: "M13 20l3.5-8 3.5 8M14.2 17.5h4.6" })
      ])
  },
  {
    test: (h) => h.includes("translate.yandex"),
    bg: "#d97706",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: "M5 8h7M8.5 5v3" }),
        svgEl("path", { d: "M5 17l3.5-6 3.5 6" }),
        svgEl("path", { d: "M14 9l4 4-4 4" })
      ])
  },
  {
    test: (h) => h.includes("aeza.net"),
    bg: "#0ea5e9",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("rect", { x: 4, y: 4, width: 16, height: 6, rx: 1.5 }),
        svgEl("rect", { x: 4, y: 14, width: 16, height: 6, rx: 1.5 }),
        svgEl("circle", { cx: 8, cy: 7, r: 0.9, fill: "currentColor", stroke: "none" }),
        svgEl("circle", { cx: 8, cy: 17, r: 0.9, fill: "currentColor", stroke: "none" })
      ])
  },
  {
    test: (h) => h.includes("github.com"),
    bg: "#18181b",
    fg: "#f4f4f5",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("circle", { cx: 6, cy: 6, r: 2.2 }),
        svgEl("circle", { cx: 6, cy: 18, r: 2.2 }),
        svgEl("circle", { cx: 18, cy: 8, r: 2.2 }),
        svgEl("path", { d: "M6 8.2v7.6M18 10.2c0 3-3 4.8-12 4.8" })
      ])
  },
  {
    test: (h) => h.includes("archlinux.org") || h.includes("artixlinux.org"),
    bg: "#1793d1",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2.1, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: "M12 3L4 20c2.5-1.5 5.2-2.2 8-2.2s5.5.7 8 2.2L12 3Z" })
      ])
  },
  {
    test: (h) => h.includes("twitch.tv"),
    bg: "#9146ff",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: "M4 3h16v11l-4 4h-4l-3 3v-3H4Z" }),
        svgEl("line", { x1: 11, y1: 8, x2: 11, y2: 12 }),
        svgEl("line", { x1: 15, y1: 8, x2: 15, y2: 12 })
      ])
  },
  {
    test: (h) => h.includes("kinopoisk.ru"),
    bg: "#f97316",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2.2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: "M6 4v16M6 12l9-7M6 12l9 7M12 12l7 0" })
      ])
  },
  {
    test: (h) => h.includes("music.yandex") || h.includes("spotify.com") || h.includes("soundcloud.com"),
    bg: "#10b981",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2.1, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: "M9 18V5l10-2v13" }),
        svgEl("circle", { cx: 6.5, cy: 18, r: 2.5 }),
        svgEl("circle", { cx: 16.5, cy: 16, r: 2.5 })
      ])
  },
  {
    test: (h) => h.includes("t.me") || h.includes("telegram.org"),
    bg: "#0ea5e9",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("line", { x1: 21, y1: 4, x2: 10, y2: 14 }),
        svgEl("polygon", { points: "21 4 14 21 10 14 3 10 21 4" })
      ])
  },
  {
    test: (h) => h.includes("vk.com") || h.includes("discord.com"),
    bg: "#3b82f6",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" })
      ])
  },
  {
    test: (h) => h.includes("reddit.com") || h.includes("habr.com"),
    bg: "#ea580c",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("circle", { cx: 12, cy: 12, r: 8.5 }),
        svgEl("path", { d: "M8 15c1.5 1.3 6.5 1.3 8 0" }),
        svgEl("circle", { cx: 9.5, cy: 10.5, r: 1, fill: "currentColor", stroke: "none" }),
        svgEl("circle", { cx: 14.5, cy: 10.5, r: 1, fill: "currentColor", stroke: "none" })
      ])
  },
  {
    test: (h) => h.includes("wikipedia.org") || h.includes("litres.ru"),
    bg: "#334155",
    fg: "#f8fafc",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20" }),
        svgEl("path", { d: "M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" })
      ])
  },
  {
    test: (h) => h.includes("chatgpt.com") || h.includes("openai.com"),
    bg: "#10a37f",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" })
      ])
  },
  {
    test: (h) => h.includes("deepl.com"),
    bg: "#0f2b46",
    fg: "#38bdf8",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("polygon", { points: "12 3 20 8 20 16 12 21 4 16 4 8" }),
        svgEl("circle", { cx: 12, cy: 12, r: 2.5 })
      ])
  },
  {
    test: (h) => h.includes("docs.google.com") || h.includes("notion.so") || h.includes("trello.com"),
    bg: "#2563eb",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("rect", { x: 4, y: 3, width: 16, height: 18, rx: 2 }),
        svgEl("line", { x1: 8, y1: 8, x2: 16, y2: 8 }),
        svgEl("line", { x1: 8, y1: 12, x2: 16, y2: 12 }),
        svgEl("line", { x1: 8, y1: 16, x2: 13, y2: 16 })
      ])
  },
  {
    test: (h) => h.includes("yandex.ru/maps") || h.includes("2gis") || h.includes("openstreetmap"),
    bg: "#16a34a",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: "M12 21s-6-5.5-6-10a6 6 0 1 1 12 0c0 4.5-6 10-6 10Z" }),
        svgEl("circle", { cx: 12, cy: 11, r: 2 })
      ])
  },
  {
    test: (h) => h.includes("rbc.ru") || h.includes("lenta.ru") || h.includes("bbc."),
    bg: "#0f766e",
    fg: "#ffffff",
    draw: () =>
      svgEl("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("rect", { x: 3, y: 4, width: 18, height: 16, rx: 2 }),
        svgEl("line", { x1: 7, y1: 9, x2: 17, y2: 9 }),
        svgEl("line", { x1: 7, y1: 13, x2: 17, y2: 13 }),
        svgEl("line", { x1: 7, y1: 17, x2: 12, y2: 17 })
      ])
  }
];

function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function getHostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

export function createMonogramElement(title, url, themed = false, groupAccent = "", showBackdrop = true) {
  const host = getHostname(url);
  const base = (host.split(".")[0] || title || "?").replace(/[^a-zA-Zа-яА-ЯёЁ0-9]/g, "");
  const letters = (base.slice(0, 2) || "?").toUpperCase();

  const span = document.createElement("span");
  span.className = "tile-monogram";
  span.textContent = letters;

  if (!showBackdrop) {
    span.style.background = "transparent";
    span.style.color = groupAccent || "var(--accent-primary)";
    return span;
  }

  if (themed) {
    const accent = groupAccent || "var(--accent-primary)";
    span.style.background = `color-mix(in srgb, ${accent} 18%, transparent)`;
    span.style.color = accent;
  } else {
    const hue = hashString(host || title || "aether") % 360;
    span.style.background = `linear-gradient(135deg, hsl(${hue} 68% 48%), hsl(${(hue + 38) % 360} 72% 38%))`;
  }
  return span;
}

const DARK_ICON_BOXES = new Set([
  "#0f172a", "#1e293b", "#1f2937", "#18181b", "#1e1b4b", "#0f2b46", "#334155"
]);

function renderFallbackVectorOrMonogram(wrap, link, host, themed, groupAccent, showBackdrop = true) {
  const matched = SERVICE_MATCHERS.find((m) => m.test(host));
  if (matched) {
    if (!showBackdrop) {
      wrap.style.background = "transparent";
      wrap.style.borderColor = "transparent";
      if (themed) {
        wrap.style.color = groupAccent || "var(--accent-primary)";
      } else if (DARK_ICON_BOXES.has(matched.bg.toLowerCase())) {
        const fgLow = matched.fg.toLowerCase();
        wrap.style.color =
          fgLow === "#ffffff" || fgLow === "#f4f4f5" || fgLow === "#f8fafc"
            ? "var(--text-primary)"
            : matched.fg;
      } else {
        wrap.style.color = matched.bg;
      }
    } else if (themed) {
      const accent = groupAccent || "var(--accent-primary)";
      wrap.classList.add("is-themed");
      wrap.style.background = `color-mix(in srgb, ${accent} 16%, transparent)`;
      wrap.style.color = accent;
      wrap.style.borderColor = `color-mix(in srgb, ${accent} 34%, transparent)`;
    } else {
      wrap.style.background = matched.bg;
      wrap.style.color = matched.fg;
      wrap.style.borderColor = "rgba(255,255,255,0.14)";
    }
    wrap.replaceChildren(matched.draw());
    return;
  }
  wrap.replaceChildren(createMonogramElement(link.title, link.url, themed, groupAccent, showBackdrop));
}

export function createLinkIconElement(link, iconMode = "themed", options = {}) {
  const { groupAccent = "", recolorFavicons = false, showBackdrop = true } = options;
  const wrap = document.createElement("span");
  wrap.className = "tile-icon";

  const customIcon = (link.icon || "").trim();
  if (customIcon) {
    if (/^(https?:\/\/|data:image\/)/i.test(customIcon)) {
      const img = document.createElement("img");
      img.src = customIcon;
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      if (recolorFavicons) {
        wrap.classList.add("is-recolored-img");
      }
      img.addEventListener("error", () => {
        wrap.replaceChildren(createMonogramElement(link.title, link.url, true, groupAccent, showBackdrop));
      });
      wrap.appendChild(img);
      return wrap;
    }
    const emoji = document.createElement("span");
    emoji.className = "tile-emoji";
    emoji.textContent = customIcon.slice(0, 4);
    wrap.appendChild(emoji);
    return wrap;
  }

  const host = getHostname(link.url);
  const mode = iconMode === "auto" ? "themed" : iconMode;

  if (mode === "monogram") {
    wrap.appendChild(createMonogramElement(link.title, link.url, true, groupAccent, showBackdrop));
    return wrap;
  }

  if (mode === "themed") {
    renderFallbackVectorOrMonogram(wrap, link, host, true, groupAccent, showBackdrop);
    return wrap;
  }

  if (mode === "brand") {
    renderFallbackVectorOrMonogram(wrap, link, host, false, groupAccent, showBackdrop);
    return wrap;
  }

  const attachFaviconImg = (srcUrl) => {
    const img = document.createElement("img");
    img.src = srcUrl;
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    if (recolorFavicons) {
      wrap.classList.add("is-recolored-img");
    }
    img.addEventListener("error", () => {
      renderFallbackVectorOrMonogram(wrap, link, host, true, groupAccent, showBackdrop);
    });
    wrap.appendChild(img);
  };

  if (mode === "ddg" && host) {
    attachFaviconImg(`https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.ico`);
    return wrap;
  }

  if (mode === "direct" && host) {
    attachFaviconImg(`https://${host}/favicon.ico`);
    return wrap;
  }

  if (mode === "browser" && supportsChromiumFavicon() && link.url) {
    attachFaviconImg(getRuntimeURL(`_favicon/?pageUrl=${encodeURIComponent(link.url)}&size=64`));
    return wrap;
  }

  renderFallbackVectorOrMonogram(wrap, link, host, true, groupAccent, showBackdrop);
  return wrap;
}
