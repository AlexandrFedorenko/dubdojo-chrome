# How DubDojo works

DubDojo runs in four browser contexts. The page has access to the player, the side panel owns the translator and audio, and the Manifest V3 service worker coordinates them. Expensive neural inference runs in a dedicated worker so the panel can still respond to Stop.

## Follow one caption

```mermaid
sequenceDiagram
    participant Tab as Video tab
    participant SW as Service worker
    participant UI as Side panel
    participant TTS as Piper worker
    UI->>SW: CONNECT
    SW->>Tab: Inject adapter, start session
    Tab->>SW: DD_CUE (session, seq, text)
    SW->>UI: CUE
    UI->>UI: Translate locally
    UI->>SW: RESULT
    SW->>Tab: DD_RESULT
    Tab-->>SW: Accepted for this cue
    opt Piper voice-over
        SW->>UI: SPEAK
        UI->>TTS: Prepare or reuse clip
        TTS-->>UI: PCM samples
        UI->>UI: Play via Web Audio
        UI-->>SW: SPOKEN
        SW->>Tab: DD_FINISH
    end
```

The diagram follows a live caption. System voices use Chrome TTS in the service worker. With a timed track the panel can prepare two upcoming phrases during playback. Prepared subtitles take a separate path through [lesson-preparation.js](../lesson-preparation.js) and reuse translated lines after an interruption.

## Where to change behavior

| Concern | Entry point | Tests |
| --- | --- | --- |
| Tab ownership, injection, speech and message delivery | [background.js](../background.js) | [background](../tests/background.test.cjs) |
| Platform selectors and transcript extraction | [caption-sources.js](../caption-sources.js) | [content](../tests/content.test.cjs) |
| Overlay, seeking and player events | [content.js](../content.js) | [content](../tests/content.test.cjs) |
| Live translation queue, caption grouping, pause and volume restoration | [core.js](../core.js) | [core](../tests/core.test.cjs) |
| Panel commands and controls | [panel.js](../panel.js) | [panel](../tests/panel.test.cjs) |
| Service worker disconnects and reconnects | [panel-channel.js](../panel-channel.js) | [channel](../tests/panel-channel.test.cjs) |
| Subtitle import, validation and export | [lesson-core.js](../lesson-core.js), [transcript-panel.js](../transcript-panel.js) | [lesson](../tests/lesson.test.cjs) |
| Model download, synthesis queue and local inference | [voice-models.js](../voice-models.js), [piper.js](../piper.js), [worker.js](../piper/worker.js) | [Piper](../tests/piper.test.cjs) |

## Invariants worth testing

**A late result belongs to its original operation.** A tab ID survives navigation. The service worker checks document ID and session when receiving player messages. A request ID identifies a panel operation, the generation changes on stop, and a cue revision changes on seek or replacement. Stale successes and failures must both be ignored.

**A disconnect cannot restart playback on its own.** The panel remembers the interrupted session for cleanup, retries the handshake up to three times and waits for a new user action. Tests drive this with a fake clock. The service worker can sleep between lessons.

**Audio work stays bounded.** One worker request runs at a time. At most two wait to be sent, and up to six recent clip promises are cached. Stop terminates the worker and clears pending work. Verified models persist in Cache Storage. A 60-second timeout applies to a stalled transfer and resets when data arrives. These are queue limits, not an upper bound on browser memory.

## Development workflow

Use the [build commands](../README.md#build-and-test). The panel loads ordinary scripts in dependency order in [panel.html](../panel.html). When adding runtime files, update the [package allowlist](../scripts/package_extension.py). Include new tests and development files in [the source archive](../scripts/package_source.py). Never format the upstream ONNX or phonemizer distributions.

For a player bug, reproduce it with a fixture before changing the adapter. Run the corresponding Node test, then the packaged Chrome checks. Document any remaining live-site gaps in [verification](verification.md). Never commit personal transcripts, downloads or browser profiles.
