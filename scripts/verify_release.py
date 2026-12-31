"""Build and verify the release artifacts. The --chrome checks need network access."""
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
import json
import os
from pathlib import Path
from shutil import which
import struct
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
STORE = DIST / "store"


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def run(*args, **kwargs):
    subprocess.run(args, cwd=ROOT, check=True, **kwargs)


class PanelAssets(HTMLParser):
    """Find local resources that must exist in the installed extension."""

    def __init__(self):
        super().__init__()
        self.paths = set()

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "script":
            self.paths.add(attributes.get("src"))
        elif tag == "link" and attributes.get("rel") == "stylesheet":
            self.paths.add(attributes.get("href"))


def verify_entry_points(runtime):
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    panel = manifest["side_panel"]["default_path"]
    required = {panel, manifest["background"]["service_worker"], *manifest["icons"].values()}
    for group in manifest["web_accessible_resources"]:
        required.update(group["resources"])
    parser = PanelAssets()
    parser.feed((ROOT / panel).read_text(encoding="utf-8"))
    required.update(parser.paths)
    require(required <= runtime, f"Missing runtime dependencies: {required - runtime}")


def verify_package(path, prefix):
    with ZipFile(path) as archive:
        names = archive.namelist()
        require(len(names) == len(set(names)) and archive.testzip() is None, f"Invalid ZIP: {path}")
        require(prefix + "manifest.json" in names, f"Missing manifest: {path}")
        for name in names:
            relative = name.removeprefix(prefix)
            require(name.startswith(prefix) and not Path(relative).is_absolute() and
                    ".." not in Path(relative).parts, f"Invalid path: {name}")
            require(archive.read(name) == (ROOT / relative).read_bytes(), f"Stale asset: {name}")
            if not prefix:
                require(not name.endswith((".py", ".md", ".cjs")) and
                        not name.startswith(("tests/", "preview/", "scripts/", "native/")),
                        f"Unexpected store file: {name}")
        return {name.removeprefix(prefix) for name in names}


def materials(version):
    listing = (STORE / "store-release.md").read_text(encoding="utf-8")
    require(f"DubDojo-Chrome-{version}-Store.zip" in listing, "Stale listing version")
    require(version in (STORE / "privacy.html").read_text(encoding="utf-8"), "Stale privacy page")
    files = {name: STORE / name for name in ("store-release.md", "privacy.html", "icon128.png", "tile.png")}
    shots = sorted((STORE / "screenshots").glob("*.png"))
    require(len(shots) == 4, "Expected four listing screenshots")
    for number, shot in enumerate(shots, 1):
        require(shot.name.startswith(f"{number:02}-"), f"Unexpected screenshot: {shot}")
        files[f"screenshots/{shot.name}"] = shot
    for name, path in files.items():
        if path.suffix == ".png":
            expected = {"icon128.png": (128, 128), "tile.png": (440, 280)}.get(name, (1280, 800))
            header = path.read_bytes()[:24]
            require(header.startswith(b"\x89PNG\r\n\x1a\n") and struct.unpack(">II", header[16:]) == expected,
                    f"Wrong image format or dimensions: {name}")
    path = DIST / f"Chrome-Web-Store-Materials-{version}.zip"
    with ZipFile(path, "w", ZIP_DEFLATED) as archive:
        for name, source in files.items():
            archive.write(source, name)
    with ZipFile(path) as archive:
        require(archive.testzip() is None, "Store materials ZIP failed verification")
    print(path)


def main():
    version = json.loads((ROOT / "manifest.json").read_text())["version"]
    package = json.loads((ROOT / "package.json").read_text())
    require(version == package["version"], "Version mismatch")
    require(package.get("license") == "GPL-3.0-only", "Check release license")
    require((ROOT / "LICENSE").read_bytes() == (ROOT / "piper/LICENSE-GPL-3.0.txt").read_bytes(),
            "Missing or inconsistent GPL license")
    npm = which("npm")
    require(npm, "npm is required")
    run(npm, "run", "check")
    run(npm, "test")
    for flags in ([], ["--store"]):
        run(sys.executable, "scripts/package_extension.py", *flags)
    manual = verify_package(DIST / f"DubDojo-Chrome-{version}.zip", "DubDojo-Chrome/")
    store = DIST / f"DubDojo-Chrome-{version}-Store.zip"
    runtime = verify_package(store, "")
    verify_entry_points(runtime)
    required = {"NOTICE.txt", "LICENSE", "piper/NOTICE.txt", "piper/NOTICE-onnxruntime.txt",
                "piper/LICENSE-onnxruntime.txt", "piper/LICENSE-piper-phonemize.txt",
                "piper/LICENSE-uni-algo.txt", "assets/LICENSE-ChakraPetch", "assets/LICENSE-IBMPlex"}
    require(required <= runtime, f"Missing license files: {required - runtime}")
    require('href="NOTICE.txt"' in (ROOT / "panel.html").read_text(), "Missing notices link")
    require(runtime == {name for name in manual if not name.endswith((".py", ".md"))},
            "Store and manual runtimes differ")
    if "--chrome" in sys.argv:
        with TemporaryDirectory(prefix="dubdojo-qa-") as folder:
            with ZipFile(store) as archive:
                archive.extractall(folder)
            env = {k: v for k, v in os.environ.items() if not k.startswith("DUBDOJO_") or k == "DUBDOJO_VOICE_MODELS"}
            env["DUBDOJO_QA_PATH"] = folder
            with ThreadPoolExecutor() as pool:
                list(pool.map(lambda script: run("node", f"scripts/{script}", env=env, timeout=300),
                              ("smoke_panel.cjs", "smoke_sites.cjs", "smoke_youtube.cjs", "smoke_piper.cjs")))
    run(sys.executable, "scripts/store_materials.py")
    materials(version)


if __name__ == "__main__":
    main()
