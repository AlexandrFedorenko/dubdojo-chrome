# DubDojo

[![Build and tests](https://github.com/AlexandrFedorenko/dubdojo-chrome/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/AlexandrFedorenko/dubdojo-chrome/actions/workflows/check.yml)
[![Chrome Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)](manifest.json)
[![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)](docs/architecture.md)
[![WebAssembly](https://img.shields.io/badge/WebAssembly-654FF0?logo=webassembly&logoColor=white)](piper/worker.js)
[![ONNX Runtime](https://img.shields.io/badge/ONNX-Runtime-005CED?logo=onnx&logoColor=white)](piper/NOTICE.txt)
[![License GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-22A06B)](LICENSE)

**Watch video lessons with subtitles or voice-over in your language.**

DubDojo is a free Chrome extension for YouTube and Udemy. Chrome translates captions on your device. Piper and installed system voices read them aloud locally. No DubDojo account, subscription or API key is required.

[Install locally](#install-locally) · [Architecture](docs/architecture.md) · [Privacy policy](https://alexandrfedorenko.github.io/dubdojo-chrome/privacy.html) · [Русский](README.ru.md)

## DubDojo in action

<table>
  <thead><tr><th scope="col">Live translation</th><th scope="col">Prepared subtitles</th></tr></thead>
  <tbody>
    <tr>
      <td valign="top"><img src="docs/store-assets/01-translated-captions.png" width="440" alt="A sample lesson with Ukrainian subtitles next to the DubDojo panel"></td>
      <td valign="top"><img src="docs/store-assets/03-bilingual-transcript.png" width="440" alt="The DubDojo panel showing a bilingual transcript with clickable timestamps"></td>
    </tr>
    <tr>
      <td valign="top">A sample lesson with prepared translations.</td>
      <td valign="top">An imported sample SRT with original lines, translations and jump controls.</td>
    </tr>
  </tbody>
</table>

## Features

- **Live subtitles** show the translation over the video and the original next to it when enabled.
- **Local voice-over** uses seven Piper voices for Ukrainian and Russian, or a system voice for any language. Voices can be previewed before the download and deleted later. With subtitle timings available, DubDojo prepares up to eight phrases ahead and slows the video a little when the voice falls behind.
- **Any language pair** of Chrome Translator, more than 30 languages. A new installation translates into the Chrome language, or into Ukrainian when Chrome is in English.
- **Prepared subtitles** let you compare both languages, jump to a line and export a translated SRT when timestamps are available.
- **SRT and VTT import** lets you supply a caption track. A glossary helps keep technical terms consistent across a lesson.

## Install locally

1. Use desktop Chrome 138 or later with Chrome Translator available. Clone the repository or download and extract its source.
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the directory containing `manifest.json`.
3. Open a YouTube watch page or a Udemy lesson with captions. Click DubDojo, choose the video language, the translation language and a mode, then click **Start translating**.
4. Click **Stop** or close the panel to clear DubDojo's subtitles and restore the original audio.

Chrome may download a language pack on first use. Piper downloads 63 or 114 MB per selected voice. Other HTML5 players have experimental support. [Compatibility and test results](docs/verification.md)

## Architecture and development

| Area | Implementation |
| --- | --- |
| Browser integration | Manifest V3 service worker, content scripts and Chrome Side Panel |
| Translation | Chrome Translator API and a translation queue scoped to each lesson |
| Voice-over | Piper and ONNX Runtime Web in a dedicated worker, with Web Audio playback |
| Verification | Node.js tests, isolated Chrome smoke checks and reproducible ZIP packaging |

[Follow a caption through the extension](docs/architecture.md#follow-one-caption) · [Regression tests for the voice queue](tests/piper.test.cjs)

Use Node.js 22 or 24 and Python 3.10+. The extension and local tests have no npm dependencies.

```sh
npm test
npm run check
python3 scripts/verify_release.py
```

Run `npm run format:check` to check first-party JavaScript with the pinned Prettier version. Add `--chrome` to the release verifier for smoke tests in an isolated Chrome profile. This requires Chrome and network access.

[Report a reproducible issue](https://github.com/AlexandrFedorenko/dubdojo-chrome/issues) · [Source and build instructions](docs/licensing.md)

## License

DubDojo is licensed under [GNU GPL version 3 only](LICENSE). See the [third-party notices](NOTICE.txt) for the bundled components.
