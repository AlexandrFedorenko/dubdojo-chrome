"""Build a reproducible manual or Chrome Web Store ZIP from an explicit allowlist."""
from argparse import ArgumentParser
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = """
LICENSE NOTICE.txt manifest.json
_locales/en/messages.json _locales/ru/messages.json _locales/uk/messages.json
background.js core.js lesson-core.js caption-sources.js content.js
panel.html panel-channel.js panel.js welcome.html welcome.js speech-samples.js voice-models.js piper.js
transcript-panel.js lesson-preparation.js locale.js translation.js panel-help.js
piper/LICENSE-piper-phonemize.txt piper/LICENSE-uni-algo.txt piper/NOTICE-onnxruntime.txt
piper/worker.js piper/phonemes.json piper/piper_phonemize.js
piper/piper_phonemize.wasm piper/piper_phonemize.data
piper/ort.wasm.min.js piper/ort-wasm-simd-threaded.mjs piper/ort-wasm-simd-threaded.wasm
piper/NOTICE.txt piper/LICENSE-GPL-3.0.txt piper/LICENSE-onnxruntime.txt
assets/ChakraPetch-Bold.ttf assets/IBMPlexSans-Regular.ttf assets/IBMPlexSans-SemiBold.ttf
assets/LICENSE-ChakraPetch assets/LICENSE-IBMPlex assets/icon128.png assets/icon32.png assets/mark.svg
assets/welcome-en.webp assets/welcome-ru.webp assets/welcome-uk.webp
samples/denis.m4a samples/dmitri.m4a samples/natasha.m4a samples/lada.m4a
samples/tetiana.m4a samples/mykyta.m4a samples/oleksa.m4a
styles/overlay-tokens.css styles/overlay.css styles/panel.css styles/tokens.css
""".split()
MANUAL_DOCS = [
    'README.md', 'README.ru.md', 'PRIVACY.md', 'docs/privacy-en.md', 'docs/voices.md', 'docs/licensing.md'
]


def build(store):
    version = json.loads((ROOT / 'manifest.json').read_text(encoding='utf-8'))['version']
    suffix = '-Store' if store else ''
    output = ROOT / 'dist' / f'DubDojo-Chrome-{version}{suffix}.zip'
    output.parent.mkdir(parents=True, exist_ok=True)
    files = RUNTIME if store else RUNTIME + MANUAL_DOCS
    prefix = '' if store else 'DubDojo-Chrome/'
    # A failed read or checksum must leave the last working artifact intact.
    with TemporaryDirectory(dir=output.parent) as folder:
        candidate = Path(folder) / output.name
        with ZipFile(candidate, 'w') as archive:
            for name in files:
                path = ROOT / name
                if not path.is_file() or path.resolve() != path:
                    raise SystemExit(f'Missing or linked extension file: {name}')
                # ZipInfo uses a fixed timestamp independent of local checkout time.
                archive.writestr(ZipInfo(prefix + name), path.read_bytes(), compress_type=ZIP_DEFLATED)
        with ZipFile(candidate) as archive:
            if prefix + 'manifest.json' not in archive.namelist() or archive.testzip() is not None:
                raise SystemExit('Extension ZIP verification failed')
        candidate.replace(output)
    return output


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--store', action='store_true', help='Place manifest.json at the archive root')
    print(build(parser.parse_args().store))
