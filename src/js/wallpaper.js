/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 * Copyright (C) 2026 OrbTab Contributors
 *
 * Local-only IndexedDB wallpaper store (keeps JSON config compact & fast).
 */

const DB_NAME = "aethertab_media_v1";
const STORE_NAME = "wallpapers";
const BG_KEY = "custom_bg";

function openDb() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
  });
}

export async function loadWallpaperBlob() {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(BG_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveWallpaperBlob(blob) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(blob, BG_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("IndexedDB write failed"));
  });
}

export async function clearWallpaperBlob() {
  try {
    const db = await openDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(BG_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore cleanup errors
  }
}

const MAX_MEDIA_BYTES = 300 * 1024 * 1024;

function verifyVideoPlayable(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.muted = true;
    v.preload = "auto";
    const cleanup = () => {
      v.removeAttribute("src");
      v.load();
      URL.revokeObjectURL(url);
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("VideoUnsupported"));
    }, 6000);
    v.onloadeddata = () => {
      clearTimeout(timer);
      cleanup();
      resolve();
    };
    v.onerror = () => {
      clearTimeout(timer);
      cleanup();
      reject(new Error("VideoUnsupported"));
    };
    v.src = url;
  });
}

export async function prepareWallpaperFile(file) {
  if (!file) throw new Error("InvalidFile");
  if (file.size > MAX_MEDIA_BYTES) throw new Error("FileTooLarge");

  const isVideo =
    file.type.startsWith("video/") ||
    /\.(mp4|webm|ogv|m4v|mov)$/i.test(file.name || "");

  if (isVideo) {
    await verifyVideoPlayable(file);
    return { blob: file, mediaType: "video" };
  }

  const isImage =
    file.type.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif|avif|bmp|svg)$/i.test(file.name || "");

  if (!isImage) throw new Error("InvalidFile");

  if (file.type === "image/gif" || file.type === "image/svg+xml" || file.size <= 1.2 * 1024 * 1024) {
    return { blob: file, mediaType: "image" };
  }

  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("ImageDecode"));
      el.src = objUrl;
    });
    const maxDim = 2560;
    let w = img.naturalWidth || img.width;
    let h = img.naturalHeight || img.height;
    if (w > maxDim || h > maxDim) {
      const ratio = Math.min(maxDim / w, maxDim / h);
      w = Math.max(1, Math.round(w * ratio));
      h = Math.max(1, Math.round(h * ratio));
    }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { blob: file, mediaType: "image" };
    ctx.drawImage(img, 0, 0, w, h);

    const outBlob = await new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b), "image/webp", 0.88);
    });
    return {
      blob: outBlob && outBlob.size < file.size ? outBlob : file,
      mediaType: "image"
    };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

const POSTER_STORAGE_KEY = "orbtab_bg_poster_v1";
const MAX_POSTER_DATA_LEN = 180000;

export function getWallpaperPoster() {
  try {
    return globalThis.localStorage?.getItem(POSTER_STORAGE_KEY) || globalThis.localStorage?.getItem("aethertab_bg_poster_v1") || "";
  } catch {
    return "";
  }
}

export function saveWallpaperPoster(dataUrl) {
  try {
    if (dataUrl) {
      globalThis.localStorage?.setItem(POSTER_STORAGE_KEY, dataUrl);
    } else {
      globalThis.localStorage?.removeItem(POSTER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearWallpaperPoster() {
  try {
    globalThis.localStorage?.removeItem(POSTER_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

function encodeCanvasPoster(sourceEl, srcW, srcH, maxDim = 960, quality = 0.74) {
  if (!srcW || !srcH) return "";
  const ratio = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * ratio));
  const h = Math.max(1, Math.round(srcH * ratio));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.drawImage(sourceEl, 0, 0, w, h);

  let out = canvas.toDataURL("image/webp", quality);
  if (out.length > MAX_POSTER_DATA_LEN) {
    const r2 = Math.min(1, 640 / Math.max(srcW, srcH));
    canvas.width = Math.max(1, Math.round(srcW * r2));
    canvas.height = Math.max(1, Math.round(srcH * r2));
    ctx.drawImage(sourceEl, 0, 0, canvas.width, canvas.height);
    out = canvas.toDataURL("image/webp", 0.58);
  }
  return out.length <= 260000 ? out : "";
}

export async function createWallpaperPoster(blob, mediaType = "image") {
  if (!blob) return "";
  const url = URL.createObjectURL(blob);
  try {
    if (mediaType === "video") {
      return await new Promise((resolve) => {
        const v = document.createElement("video");
        v.muted = true;
        v.preload = "auto";
        let settled = false;
        const finish = (res) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          v.removeAttribute("src");
          v.load();
          resolve(res);
        };
        const timer = setTimeout(() => finish(""), 2500);
        const grab = () => {
          try {
            finish(encodeCanvasPoster(v, v.videoWidth, v.videoHeight, 840, 0.70));
          } catch {
            finish("");
          }
        };
        v.onseeked = grab;
        v.onloadeddata = () => {
          try {
            if (Number.isFinite(v.duration) && v.duration > 0.2) {
              v.currentTime = Math.min(0.12, v.duration * 0.1);
            } else {
              grab();
            }
          } catch {
            grab();
          }
        };
        v.onerror = () => finish("");
        v.src = url;
      });
    }

    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          resolve(encodeCanvasPoster(img, img.naturalWidth || img.width, img.naturalHeight || img.height));
        } catch {
          resolve("");
        }
      };
      img.onerror = () => resolve("");
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
