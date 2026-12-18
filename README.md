# DubDojo for Chrome

[Русский](README.ru.md) · [Architecture](docs/architecture.md) · [Privacy](docs/privacy-en.md) · [License](LICENSE)

Translate English captions into Russian or Ukrainian and listen while you watch. DubDojo is a free, open-source Chrome extension. Translation and speech run on your device. No DubDojo account, subscription or API key is required.

![DubDojo translating English captions over a video](docs/store-assets/01-translated-captions.png)

## Try it locally

1. Use desktop Google Chrome 138 or later with the built-in Translator API available. Extract the manual ZIP or use this source directory.
2. Open `chrome://extensions`, enable Developer mode, choose **Load unpacked** and select the folder containing `manifest.json`.
3. Open a regular YouTube watch page or a Udemy lesson you can access. Enable English captions and click the DubDojo icon.
4. Choose Russian or Ukrainian and start translation. Chrome may download a language pack. A Piper voice downloads about 63 MB on first use. A locally installed system voice is another option.

**Stop** or close the panel to remove the overlay and restore the original audio. After an extension update reload the video tab.

## What to expect

- **Subtitles** translate visible captions. Automatic captions may take a moment to form a sentence.
- **Voice-over** prepares up to two phrases ahead when timestamps are available. Open the YouTube transcript for smoother playback. Without timing information the video pauses for each phrase.
- **Prepared subtitles** let you compare languages. With timestamps you can jump to a phrase and export SRT.
- **No captions?** Import your own English SRT or VTT. DubDojo does not transcribe raw audio.

Other HTTPS sites with standard HTML5 caption tracks are experimental. Embedded players, Shorts and mobile browsers are unsupported. See [test coverage](docs/verification.md) for the limits of automated checks.

## Engineering notes

A player can replace a caption before its translation returns. The extension tags each request with a session and cue revision so a late result or error cannot interrupt a newer phrase. [See the regression test](tests/background.test.cjs) and [follow a caption through the extension](docs/architecture.md#follow-one-caption).

Piper runs in a dedicated worker. The panel keeps at most two pending synthesis jobs and six recent clips. [The queue tests](tests/piper.test.cjs) simulate a stalled worker and 10,800 phrases. They check queue sizes and reuse, not real-time performance on a particular machine.

## Build and test

Use Node.js 22 or 24 and Python 3.10+. No npm dependencies are needed.

```sh
npm test
npm run check
python3 scripts/verify_release.py
```

Run `npm run format:check` to check first-party JavaScript or `npm run format` to format it. These commands use a pinned version of Prettier through npm and require network access on first use. The extension and local tests have no npm dependencies.

The release command runs both checks and creates manual, store and listing ZIPs in `dist/`. Add `--chrome` for isolated browser tests requiring network access, Chrome and voice downloads. Set `CHROME_PATH` if Chrome is outside the standard macOS location. The browser tests use fixtures for some video and caption inputs.

See [source and build notes](docs/licensing.md) for the source archive and third-party code. Report problems with your Chrome version, OS, language, mode and steps to reproduce. Omit private lesson links, account details and course content.

## License

DubDojo is licensed under [GNU GPL version 3 only](LICENSE) and comes without warranty. [Third-party notices](NOTICE.txt) apply to the respective components.
