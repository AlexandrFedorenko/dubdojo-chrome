# DubDojo source and licensing

DubDojo's original code is distributed under [GNU GPL version 3 only](../LICENSE). Source files for the panel, translation, page integration and worker are editable JavaScript, HTML and CSS. No bundler, private build service or account is involved. See [notices](../NOTICE.txt) and the [component list](../piper/NOTICE.txt) for third-party terms.

## Build or modify a release

Unzip the matching Source archive. From its root run `python3 scripts/package_extension.py --store` to build with the supplied runtime files. Run `python3 scripts/verify_release.py` for unit tests, syntax, packaging and listing checks. Use `python3 scripts/package_source.py` to create and verify the source ZIP after those checks. It uses the files in `upstream/` or a local cache in `dist/upstream/`. From a fresh Git checkout pass `--fetch` to retrieve missing source archives by pinned revision and SHA-256. This is a release step only.

The source ZIP includes the original extension code, runtime assets, tests, packaging scripts and the following upstream files. The release tool rebuilds the extension from that ZIP and checks that the Store package matches byte for byte on the same Python/zlib toolchain.

## Rebuilding the phonemizer

The three piper_phonemize files match [@diffusionstudio/piper-wasm 1.0.0](https://registry.npmjs.org/@diffusionstudio%2fpiper-wasm/1.0.0). The [publisher's build recipe](https://github.com/diffusion-studio/piper-wasm/blob/69522c832bd52d7c16389e9a8aee568065027689/README.md) is included as `upstream/piper-wasm-build.md`. Use a disposable Linux environment with Debian 11.3 and Emscripten 3.1.47 as described there. Keep the toolchain patches, flags and intermediate build steps. Replace the two unpinned repository clones with the following source trees.

- Extract `upstream/espeak-ng-8593723f10cfd9befd50de447f14bf0a9d2a14a4.tar.gz` into `/wasm/modules/espeak-ng` with one leading directory stripped. Build the native data before running the phonemizer build.
- Extract `upstream/piper-phonemize.tar.gz` (wide-video commit cfff8e52ebaea37c7e953ae2d06b174acb827ac4) into `/wasm/modules/piper-phonemize` the same way.
- The latter's CMakeLists.txt pins a separate eSpeak NG source for compilation. To use the included archive replace the GitHub ZIP URL there with the absolute path of `upstream/espeak-ng-0f65aa301e0d6bae5e172cc74197d32a6182200f.tar.gz` before configuring CMake.
- Copy the generated piper_phonemize.js, .wasm and .data files together to `piper/`, rebuild the Store ZIP and run the Chrome checks.

The two unpinned revisions are reconstructed from repository history at the time of the June 2024 recipe. The upstream binaries have been compared with npm. A fresh native build of those binaries has not been verified. Confirm the correspondence before external distribution.

## Other dependencies

ONNX Runtime Web 1.31.1 is provided under MIT. The fonts carry their own notices under `assets/`. Voice models are fetched separately from a [fixed catalogue revision](https://huggingface.co/rhasspy/piper-voices/tree/fec14c5593f04daee96577858146fbe02efa85b3) and verified by SHA-256. The catalogue metadata says MIT. The dataset entries for [Denis](https://huggingface.co/rhasspy/piper-voices/blob/fec14c5593f04daee96577858146fbe02efa85b3/ru/ru_RU/denis/medium/MODEL_CARD) and [Dmitri](https://huggingface.co/rhasspy/piper-voices/blob/fec14c5593f04daee96577858146fbe02efa85b3/ru/ru_RU/dmitri/medium/MODEL_CARD) say CC0. [Lada](https://huggingface.co/rhasspy/piper-voices/blob/fec14c5593f04daee96577858146fbe02efa85b3/uk/uk_UA/lada/medium/MODEL_CARD) lists Apache 2.0 for the dataset. Check model-specific terms separately before redistributing any weights.

## Distribution

Provide the matching source package alongside each download or put a direct, free source link next to the download under GPLv3 section 6(d). Keep prior releases available to recipients. Verify links without signing in. Do not publish local profiles, voice caches or private course material.
