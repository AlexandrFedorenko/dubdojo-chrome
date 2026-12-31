"""Assemble the open release from verified packages, explicit files and pinned sources."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED
import json

from verify_release import ROOT, DIST, require, verify_package

SOURCES = {
    'espeak-ng-8593723f10cfd9befd50de447f14bf0a9d2a14a4.tar.gz': (
        'https://codeload.github.com/rhasspy/espeak-ng/tar.gz/8593723f10cfd9befd50de447f14bf0a9d2a14a4',
        '41c199da1355deec93eab6065be99d00b938dd452e78f282ab481db91657e4e4'),
    'espeak-ng-0f65aa301e0d6bae5e172cc74197d32a6182200f.tar.gz': (
        'https://codeload.github.com/rhasspy/espeak-ng/tar.gz/0f65aa301e0d6bae5e172cc74197d32a6182200f',
        '37ebbabb010200be8ec26c61b770e93f964f4503a329d7d74c239a1a40051e43'),
    'piper-phonemize.tar.gz': (
        'https://codeload.github.com/wide-video/piper-phonemize/tar.gz/cfff8e52ebaea37c7e953ae2d06b174acb827ac4',
        '7029b52aabc2512d36f4d98c6ede732c48a0e7128d0cd0e62379dfcee770038e'),
    'piper-wasm-build.md': (
        'https://raw.githubusercontent.com/diffusion-studio/piper-wasm/69522c832bd52d7c16389e9a8aee568065027689/README.md',
        'f840820a5733d096abe5ce5e526b1a74aa84ba6f47fbe96faf13606b91e106a3')
}

EXTRA = """
.gitignore .prettierrc.json .github/workflows/check.yml PLAN.md package.json
docs/screenshots/live-translation.png docs/screenshots/prepared-subtitles.png
docs/architecture.md docs/design.md docs/platform-testing.md docs/store-release.md docs/store-tile.html
docs/translation-quality.md docs/verification.md docs/store-assets/tile.png
docs/store-assets/01-translated-captions.png docs/store-assets/02-voice-over.png
docs/store-assets/03-bilingual-transcript.png docs/store-assets/04-caption-style.png
docs/store-assets/ru/01-translated-captions.png
docs/store-assets/ru/02-voice-over.png
docs/store-assets/ru/03-bilingual-transcript.png
docs/store-assets/ru/04-caption-style.png
docs/store-assets/uk/01-translated-captions.png
docs/store-assets/uk/02-voice-over.png
docs/store-assets/uk/03-bilingual-transcript.png
docs/store-assets/uk/04-caption-style.png
preview/caption-fixture.html preview/cases.js preview/index.html preview/preview.js
scripts/check.cjs scripts/chrome.cjs scripts/package_extension.py scripts/package_source.py scripts/probe_sites.cjs
scripts/serve_extension_preview.py scripts/smoke_panel.cjs scripts/smoke_piper.cjs
scripts/smoke_sites.cjs scripts/smoke_youtube.cjs scripts/store_screenshots.cjs scripts/store_materials.py scripts/verify_release.py
tests/panel-channel.test.cjs tests/background.test.cjs tests/content.test.cjs tests/core.test.cjs tests/lesson.test.cjs
tests/panel.test.cjs tests/piper.test.cjs
""".split()


def upstream(name, fetch):
    url, digest = SOURCES[name]
    path = ROOT / 'upstream' / name
    if not path.exists():
        path = DIST / 'upstream' / name
    if not path.exists():
        require(fetch, f'Missing {name}. Use --fetch to download the pinned sources.')
        path.parent.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=path.parent) as folder:
            tmp = Path(folder) / name
            subprocess.run(['curl', '--proto', '=https', '-fsSL', '--max-time', '180', url, '-o', tmp], check=True)
            require(sha256(tmp.read_bytes()).hexdigest() == digest, f'Download mismatch: {name}')
            tmp.replace(path)
    data = path.read_bytes()
    require(sha256(data).hexdigest() == digest, f'Source mismatch: {name}')
    return data


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--fetch', action='store_true', help='Download missing upstream sources')
    args = parser.parse_args()
    version = json.loads((ROOT / 'manifest.json').read_text())['version']
    base = f'DubDojo-Chrome-{version}'
    store = DIST / (base + '-Store.zip')
    verify_package(store, '')
    files = verify_package(DIST / (base + '.zip'), 'DubDojo-Chrome/') | set(EXTRA)
    with TemporaryDirectory(dir=DIST) as tmp:
        folder = Path(tmp)
        package = folder / (base + '-Source.zip')
        with ZipFile(package, 'w') as archive:
            for name in sorted(files):
                path = ROOT / name
                require(path.resolve() == path and path.is_file(), f'Invalid source file: {name}')
                archive.writestr(ZipInfo(base + '/' + name), path.read_bytes(), compress_type=ZIP_DEFLATED)
            for name in SOURCES:
                archive.writestr(ZipInfo(base + '/upstream/' + name), upstream(name, args.fetch),
                                 compress_type=ZIP_STORED)
        with ZipFile(package) as archive:
            require(archive.testzip() is None, 'Source ZIP failed verification')
            archive.extractall(folder)
        subprocess.run([sys.executable, 'scripts/package_extension.py', '--store'], cwd=folder / base, check=True)
        require((folder / base / 'dist' / store.name).read_bytes() == store.read_bytes(), 'Rebuild mismatch')
        package.replace(DIST / package.name)
    print(DIST / package.name)


if __name__ == '__main__':
    main()
