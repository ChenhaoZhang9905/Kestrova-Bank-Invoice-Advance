"""Build the zip that is sent to the Windows ECS instance.

The bundle contains code and reference data only.  ``.env``, virtual
environments, logs, caches and screenshots are excluded; secrets are delivered
separately.
"""

from __future__ import annotations

import hashlib
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
OUT = DIST / "kestrova-deploy.zip"

INCLUDE_DIRS = ("app", "backend", "case&rule", "deploy")
INCLUDE_FILES = (
    "requirements.txt",
    "run.py",
    "run_backend.py",
    "README.md",
    "ASSUMPTIONS.md",
)
SKIP_DIRS = {"__pycache__", ".pytest_cache", ".mypy_cache", ".ruff_cache"}
SKIP_SUFFIXES = {".pyc", ".pyo", ".log", ".zip"}
SKIP_NAMES = {".env", ".DS_Store", "Thumbs.db"}
# Repository-only tooling that must not run on the server.
SKIP_DEPLOY_FILES = {"build_bundle.py", "remote_deploy.py"}


def wanted(path: Path) -> bool:
    rel = path.relative_to(ROOT)
    if any(part in SKIP_DIRS for part in rel.parts):
        return False
    if path.name in SKIP_NAMES or path.suffix in SKIP_SUFFIXES:
        return False
    if rel.parts[0] == "deploy" and path.name in SKIP_DEPLOY_FILES:
        return False
    return True


def main() -> None:
    DIST.mkdir(exist_ok=True)
    files: list[Path] = []
    for directory in INCLUDE_DIRS:
        base = ROOT / directory
        if not base.exists():
            continue
        files.extend(p for p in base.rglob("*") if p.is_file() and wanted(p))
    for name in INCLUDE_FILES:
        path = ROOT / name
        if path.exists():
            files.append(path)

    files = sorted(set(files), key=lambda p: p.relative_to(ROOT).as_posix())
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path in files:
            archive.write(path, path.relative_to(ROOT).as_posix())

    digest = hashlib.sha256(OUT.read_bytes()).hexdigest()
    (DIST / "kestrova-deploy.sha256").write_text(
        f"{digest}  {OUT.name}\n", encoding="ascii"
    )
    raw = sum(path.stat().st_size for path in files)
    print(
        f"{OUT}  {OUT.stat().st_size:,} bytes zipped / "
        f"{raw:,} bytes raw / {len(files)} files"
    )
    print(f"sha256 {digest}")


if __name__ == "__main__":
    main()
