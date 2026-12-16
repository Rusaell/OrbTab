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

const ext = globalThis.browser ?? globalThis.chrome ?? null;

export function getRuntimeURL(relPath) {
  if (ext?.runtime?.getURL) {
    return ext.runtime.getURL(relPath);
  }
  return relPath;
}

export function supportsChromiumFavicon() {
  try {
    const base = getRuntimeURL("");
    return typeof base === "string" && base.startsWith("chrome-extension://");
  } catch {
    return false;
  }
}

export async function storageGet(key) {
  if (ext?.storage?.local) {
    try {
      if (globalThis.browser?.storage?.local) {
        const res = await globalThis.browser.storage.local.get(key);
        return res ? res[key] : undefined;
      }
      return await new Promise((resolve, reject) => {
        ext.storage.local.get([key], (res) => {
          const err = ext.runtime?.lastError;
          if (err) {
            reject(new Error(err.message));
            return;
          }
          resolve(res ? res[key] : undefined);
        });
      });
    } catch {
      // Fallback below
    }
  }
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

export async function storageSet(key, value) {
  if (ext?.storage?.local) {
    try {
      if (globalThis.browser?.storage?.local) {
        await globalThis.browser.storage.local.set({ [key]: value });
        return;
      }
      await new Promise((resolve, reject) => {
        ext.storage.local.set({ [key]: value }, () => {
          const err = ext.runtime?.lastError;
          if (err) {
            reject(new Error(err.message));
            return;
          }
          resolve();
        });
      });
      return;
    } catch {
      // Fallback below
    }
  }
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in fallback mode
  }
}

export async function executeBrowserSearch(query, openInNewTab = false) {
  const disposition = openInNewTab ? "NEW_TAB" : "CURRENT_TAB";
  if (ext?.search?.query) {
    try {
      if (globalThis.browser?.search?.query) {
        await globalThis.browser.search.query({ text: query, disposition });
        return true;
      }
      await new Promise((resolve, reject) => {
        ext.search.query({ text: query, disposition }, () => {
          const err = ext.runtime?.lastError;
          if (err) reject(new Error(err.message));
          else resolve();
        });
      });
      return true;
    } catch {
      // Fallback below
    }
  }
  if (ext?.search?.search) {
    try {
      await ext.search.search({ query, disposition });
      return true;
    } catch {
      // Fallback below
    }
  }
  return false;
}
