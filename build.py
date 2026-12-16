#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Build & package OrbTab for Chromium and Firefox-based browsers.

import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
MANIFESTS = ROOT / "manifests"
DIST = ROOT / "dist"


def build_target(target: str, manifest_name: str, archive_ext: str) -> None:
    out_dir = DIST / target
    if out_dir.exists():
        shutil.rmtree(out_dir)
    shutil.copytree(SRC, out_dir)
    shutil.copy2(MANIFESTS / manifest_name, out_dir / "manifest.json")
    if (ROOT / "COPYING").exists():
        shutil.copy2(ROOT / "COPYING", out_dir / "COPYING")

    archive_path = DIST / f"orbtab-{target}.{archive_ext}"
    with zipfile.ZipFile(archive_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in sorted(out_dir.rglob("*")):
            if file_path.is_file():
                zf.write(file_path, file_path.relative_to(out_dir))

    print(f"[build] {target:8s} -> {out_dir} & {archive_path.name}")


def main() -> None:
    DIST.mkdir(parents=True, exist_ok=True)
    build_target("chromium", "chromium.json", "zip")
    build_target("firefox", "firefox.json", "xpi")


if __name__ == "__main__":
    main()
