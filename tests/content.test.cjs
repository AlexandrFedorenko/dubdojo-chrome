const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
function harness({
  udemy = false,
  site = false,
  resources = [],
  fetchCaption,
  transcriptLanguage = 'en',
} = {}) {
  const messages = [],
    handlers = {},
    intervals = [];
  let clock = 0;
  class Node {
    constructor() {
      this.children = [];
      this.hidden = false;
      this.style = {
        setProperty(key, value) {
          this[key] = value;
        },
        removeProperty(key) {
          delete this[key];
        },
      };
      this.textContent = '';
      this.parentNode = null;
      this.attributes = {};
      this.events = {};
      this.offsetHeight = 70;
    }
    append(...nodes) {
      for (const n of nodes) {
        n.parentNode = this;
        this.children.push(n);
      }
    }
    remove() {
      this.parentNode = null;
    }
    attachShadow() {
      this.shadow = new Node();
      return this.shadow;
    }
    removeAttribute(name) {
      delete this.attributes[name];
    }
    setAttribute(key, value) {
      this.attributes[key] = value;
    }
    getClientRects() {
      return [1];
    }
    get offsetWidth() {
      return Number.parseFloat(this.style.width) || 0;
    }
    getBoundingClientRect() {
      return { left: Number.parseFloat(this.style.left), top: Number.parseFloat(this.style.top) };
    }
    addEventListener(name, fn) {
      this.events[name] = fn;
    }
    setPointerCapture(pointer) {
      this.pointer = pointer;
    }
    hasPointerCapture(pointer) {
      return this.pointer === pointer;
    }
    releasePointerCapture() {
      this.pointer = null;
    }
  }
  const video = new Node();
  Object.assign(video, {
    paused: false,
    ended: false,
    duration: 90,
    currentTime: 10,
    muted: false,
    plays: 0,
    playbackRate: 1,
    addEventListener(name, fn) {
      handlers[name] = fn;
    },
    removeEventListener(name) {
      delete handlers[name];
    },
    pause() {
      this.paused = true;
      handlers.pause?.();
    },
    play() {
      this.plays++;
      this.paused = false;
      handlers.play?.();
      return Promise.resolve();
    },
    getBoundingClientRect() {
      return { left: 0, bottom: 500, width: 800 };
    },
  });
  let hasVideo = true,
    ad = false,
    windows = [{ text: 'Hello' }],
    transcript = [],
    rows = [],
    highlighted = null,
    players = [video],
    frames = [];
  const elements = {};
  video.isConnected = true;
  video.getAttribute = () => null;
  const captionWindow = ({ text, rolling = false, lang = null, notice = false }) => ({
    classList: { contains: (name) => rolling && name === 'ytp-caption-window-rollup' },
    getAttribute: (name) => (name === 'lang' ? lang : null),
    querySelector: () => (notice ? {} : null),
    querySelectorAll: () => [{ textContent: text }],
  });
  const body = new Node(),
    document = {
      body,
      fullscreenElement: null,
      createElement: () => new Node(),
      querySelector: (selector) =>
        elements[selector] ??
        (selector === (udemy ? 'video' : '#movie_player video')
          ? hasVideo
            ? video
            : null
          : udemy && selector.includes('captions-cue-text')
            ? windows[0]
              ? { textContent: windows[0].text, getClientRects: () => [1] }
              : null
            : selector.includes('highlight-cue')
              ? highlighted
              : selector.includes('ad-showing')
                ? ad
                  ? {}
                  : null
                : null),
      querySelectorAll: (selector) =>
        selector === 'video'
          ? players
          : selector.startsWith('iframe')
            ? frames
            : selector.includes('.caption-window')
              ? windows.map(captionWindow)
              : selector.includes('transcript-segment-view-model')
                ? transcript
                : selector.includes('[data-purpose="transcript-cue"]')
                  ? rows
                  : [],
      addEventListener() {},
    };
  let listener, onConnect;
  const chrome = {
    i18n: {
      detectLanguage: async () => ({
        isReliable: true,
        languages: [{ language: transcriptLanguage, percentage: 99 }],
      }),
    },
    runtime: {
      id: 'self',
      getURL: (f) => f,
      sendMessage: async (msg) => {
        messages.push(msg);
      },
      onMessage: {
        addListener(fn) {
          listener = fn;
        },
      },
      onConnect: {
        addListener(fn) {
          onConnect = fn;
        },
      },
    },
  };
  const location = site
    ? {
        pathname: '/lesson',
        search: '',
        hostname: 'example.org',
        origin: 'https://example.org',
        href: 'https://example.org/lesson',
      }
    : udemy
      ? {
          hostname: 'www.udemy.com',
          pathname: '/course/test/learn/lecture/1',
          search: '',
          origin: 'https://www.udemy.com',
          href: 'https://www.udemy.com/course/test/learn/lecture/1',
        }
      : {
          hostname: 'www.youtube.com',
          pathname: '/watch',
          search: '?v=abcdefghijk',
          origin: 'https://www.youtube.com',
          href: 'https://www.youtube.com/watch?v=abcdefghijk',
        };
  const window = {
    innerWidth: 1000,
    innerHeight: 700,
    addEventListener(name, fn) {
      this[name] = fn;
    },
  };
  const context = vm.createContext({
    chrome,
    document,
    location,
    URL,
    URLSearchParams,
    AbortController,
    TextDecoder,
    // The overlay font is not needed in these tests.
    fetch: (url, options) => (options ? fetchCaption(url, options) : new Promise(() => {})),
    performance: { getEntriesByType: () => resources.map((name) => ({ name })) },
    Date: { now: () => clock },
    setInterval: (fn) => {
      intervals.push(fn);
      return intervals.length;
    },
    clearInterval() {},
    setTimeout,
    clearTimeout,
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    window,
  });
  for (const file of ['core.js', 'lesson-core.js', 'locale.js', 'caption-sources.js', 'content.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
  const send = (msg) => {
    let reply;
    listener({ session: 'current', ...msg }, { id: 'self' }, (r) => (reply = r));
    return reply;
  };
  const setTimedTranscript = (rows) => {
    transcript = rows.map(([stamp, text]) => ({
      getClientRects: () => [1],
      querySelector: (selector) => ({ textContent: selector.includes('Timestamp') ? stamp : text }),
    }));
  };
  const panelPort = (lesson = 'current', url = 'panel.html') => {
    let disconnected;
    const port = {
      name: 'dubdojo-lesson:' + lesson,
      sender: { id: 'self', url },
      onDisconnect: {
        addListener(fn) {
          disconnected = fn;
        },
      },
      disconnect() {},
    };
    onConnect(port);
    return () => disconnected?.();
  };
  return {
    video,
    body,
    window,
    messages,
    send,
    location,
    elements,
    setTimedTranscript,
    panelPort,
    setPath: (search) => (location.search = search),
    setVideo: (present) => (hasVideo = present),
    setAd: (value) => {
      ad = value;
    },
    setCaption: (text, options) => {
      windows = text ? [{ text, ...options }] : [];
    },
    setWindows: (value) => {
      windows = value;
    },
    setRows: (lines) => {
      rows = lines.map((textContent) => ({ textContent }));
    },
    setFrames: (value) => {
      frames = value.map(([src, width]) => ({ src, getBoundingClientRect: () => ({ width, height: 100 }) }));
    },
    setPlayers: (value) => {
      players = value;
    },
    highlight: (index) => {
      highlighted = rows[index] ?? null;
    },
    event: (name) => handlers[name]?.(),
    scan: () => intervals.at(-1)(),
    advance: (ms) => (clock += ms),
  };
}
test('hiding the overlay still sends cues and accepts translated results', () => {
  const h = harness();
  h.send({ type: 'DD_START' });
  const host = h.body.children.at(-1);
  assert.equal(host.hidden, false);
  h.send({ type: 'DD_SETTINGS', settings: { overlay: false } });
  const { seq } = h.messages.find((message) => message.type === 'DD_CUE');
  assert.equal(h.send({ type: 'DD_RESULT', seq, text: 'Привет' }).accepted, true);
  assert.equal(host.hidden, true);
  h.send({ type: 'DD_SETTINGS', settings: { overlay: true } });
  assert.equal(host.hidden, false);
});

test('dropping the overlay pins it relative to the viewport and publishes its location', () => {
  const h = harness();
  h.send({ type: 'DD_START' });
  const host = h.body.children.at(-1),
    grip = host.shadow.children.at(-1).children.at(-1);
  grip.events.pointerdown({ button: 0, pointerId: 1, clientX: 660, clientY: 400 });
  grip.events.pointermove({ pointerId: 1, clientX: 2000, clientY: 0 });
  assert.equal(
    h.messages.some((message) => message.type === 'DD_CAPTION_POSITION'),
    false,
  );
  grip.events.pointerup({ pointerId: 1 });
  const { position } = h.messages.find((message) => message.type === 'DD_CAPTION_POSITION');
  assert.equal(position.x, 1);
  assert.equal(position.y, 0);
  assert.equal(host.style.left, '432px');
  assert.equal(host.style.top, '8px');
  h.window.innerWidth = 850;
  h.scan();
  assert.equal(host.style.left, '282px');
  h.send({ type: 'DD_START', settings: { position } });
  assert.equal(host.style.left, '282px');
});

test('voice playback, stop and old session messages preserve the original audio', () => {
  const h = harness();
  h.send({ type: 'DD_START', voice: true });
  assert.equal(h.video.muted, true);
  const seq = h.messages.find((m) => m.type === 'DD_CUE').seq;
  assert.equal(h.send({ type: 'DD_RESULT', seq, text: 'Привет' }).accepted, true);
  h.send({ type: 'DD_STOP', session: 'old' });
  assert.equal(h.video.muted, true);
  assert.equal(h.video.plays, 0);
  h.send({ type: 'DD_STOP' });
  assert.equal(h.video.muted, false);
  assert.equal(h.video.paused, false);
});

test('missing heartbeat restores audio and the pause owned by the extension', () => {
  const h = harness();
  h.send({ type: 'DD_START', voice: true });
  h.advance(46000);
  h.scan();
  assert.equal(h.video.muted, false);
  assert.equal(h.video.paused, false);
  assert.equal(h.messages.at(-1).type, 'DD_EXPIRED');
});

test('heartbeat keeps an active lesson connected', () => {
  const h = harness();
  h.send({ type: 'DD_START', voice: true });
  h.advance(30000);
  assert.equal(h.send({ type: 'DD_PING' }).ok, true);
  h.advance(30000);
  h.scan();
  assert.equal(h.video.muted, true);
});

test('a caption gap invalidates a late translation', () => {
  const h = harness();
  h.send({ type: 'DD_START', voice: false });
  const seq = h.messages.find((m) => m.type === 'DD_CUE').seq;
  h.setCaption(null);
  h.scan();
  assert.equal(h.messages.at(-1).type, 'DD_RESET');
  assert.equal(h.send({ type: 'DD_RESULT', seq, text: 'Late' }).accepted, false);
});

test('finish events from an old lesson never change current playback', () => {
  const h = harness();
  h.send({ type: 'DD_START', voice: true });
  const { seq } = h.messages.find((m) => m.type === 'DD_CUE');
  for (const text of ['Second line.', 'Third line.']) {
    h.setCaption(text);
    h.scan();
  }
  assert.equal(frozen(h), true);
  h.send({ type: 'DD_FINISH', session: 'old', seq });
  assert.equal(frozen(h), true);
  h.send({ type: 'DD_FINISH', seq });
  assert.equal(frozen(h), false);
  assert.equal(h.video.plays, 0);
});

test('live lines wait for the voice in order while the video only slows down', () => {
  const h = harness();
  h.send({ type: 'DD_START', voice: true });
  h.setCaption('Second line.');
  h.scan();
  assert.equal(cues(h).length, 1);
  assert.equal(h.video.playbackRate, 0.75);
  h.setCaption('Third line.');
  h.scan();
  assert.equal(frozen(h), true);
  h.send({ type: 'DD_FINISH', seq: cues(h)[0].seq });
  assert.equal(cues(h)[1].text, 'Second line.');
  assert.equal(h.video.playbackRate, 0.75);
  h.send({ type: 'DD_FINISH', seq: cues(h)[1].seq });
  assert.equal(cues(h)[2].text, 'Third line.');
  assert.equal(h.video.playbackRate, 1);
});

test('seeking cancels the old phrase and never presses play for the user', () => {
  const h = harness();
  h.send({ type: 'DD_START', voice: true });
  const { seq } = h.messages.find((m) => m.type === 'DD_CUE');
  h.video.currentTime = 50;
  h.setCaption(null);
  h.video.paused = true;
  h.event('seeking');
  assert.equal(h.send({ type: 'DD_RESULT', seq, text: 'Old' }).accepted, false);
  h.send({ type: 'DD_STOP' });
  assert.equal(h.video.plays, 0);
});

test('diagnostics distinguish received captions and gaps without claiming CC is absent', () => {
  const h = harness();
  h.send({ type: 'DD_START' });
  assert.equal(h.messages.find((m) => m.type === 'DD_DIAGNOSTICS').captions, 'received');
  h.setCaption(null);
  h.scan();
  assert.equal(h.messages.filter((m) => m.type === 'DD_DIAGNOSTICS').at(-1).captions, 'gap');
});

test('caption preferences apply on start and can change without restarting playback', () => {
  const h = harness();
  h.send({ type: 'DD_START', settings: { size: 'large', background: 'soft', original: false } });
  const box = h.body.children.at(-1).shadow.children.at(-1);
  assert.equal(box.style['--caption-size'], '24px');
  assert.equal(box.style['--caption-background-strength'], '75%');
  h.send({ type: 'DD_SETTINGS', settings: { size: 31, font: 'monospace', color: 4, transparency: 60 } });
  assert.equal(box.style['--caption-size'], '31px');
  assert.equal(box.style['--caption-color'], '#82e9ff');
  assert.equal(box.style['--caption-background-strength'], '40%');
  assert.equal(box.attributes['data-font'], 'monospace');
  h.send({ type: 'DD_SETTINGS', settings: { color: 0 } });
  assert.equal(box.style['--caption-color'], undefined);
  assert.equal(h.video.plays, 0);
});

test('repeat holds only the current voice cue and rejects stale or stopped requests', () => {
  const h = harness();
  h.send({ type: 'DD_START', voice: true });
  const seq = h.messages.find((m) => m.type === 'DD_CUE').seq;
  h.send({ type: 'DD_FINISH', seq });
  assert.equal(h.video.paused, false);
  assert.equal(h.send({ type: 'DD_REPLAY', seq }).accepted, true);
  assert.equal(frozen(h), true);
  h.video.currentTime = 20;
  h.setCaption(null);
  h.event('seeking');
  assert.equal(h.send({ type: 'DD_REPLAY', seq }).accepted, false);
  h.send({ type: 'DD_STOP' });
  assert.equal(h.send({ type: 'DD_REPLAY', seq }).accepted, false);
});

test('diagnostics report a missing video and recover when it appears', () => {
  const h = harness();
  h.setVideo(false);
  h.send({ type: 'DD_START' });
  assert.equal(h.messages.filter((m) => m.type === 'DD_DIAGNOSTICS').at(-1).player, false);
  h.setVideo(true);
  h.scan();
  assert.equal(h.messages.filter((m) => m.type === 'DD_DIAGNOSTICS').at(-1).player, true);
});

test('YouTube allows silent intros and outros without accepting a middle-only fragment', () => {
  const h = harness();
  h.video.duration = 600;
  h.video.paused = true;
  h.setTimedTranscript([
    ['3:00', 'First.'],
    ['5:00', 'Last.'],
  ]);
  h.send({ type: 'DD_START', synchronized: true });
  assert.ok(!h.messages.some((m) => m.type === 'DD_TRACK'));
  h.setTimedTranscript([
    ['0:20', 'First.'],
    ['5:00', 'Middle.'],
    ['9:20', 'Last.'],
  ]);
  h.scan();
  const track = h.messages.find((m) => m.type === 'DD_TRACK');
  assert.equal(track.cues[0].start, 20);
  assert.equal(track.cues.at(-1).end, 568);
});

test('closing the lesson port removes translated captions immediately', () => {
  const h = harness();
  h.send({ type: 'DD_START' });
  const host = h.body.children.at(-1);
  const cue = h.messages.find((message) => message.type === 'DD_CUE');
  h.send({ type: 'DD_RESULT', seq: cue.seq, text: 'Перевод' });
  assert.equal(host.hidden, false);
  const close = h.panelPort();
  close();
  assert.equal(host.hidden, true);
  assert.equal(host.parentNode, null);
  assert.equal(h.send({ type: 'DD_PING' }).ok, false);
});

test('a stale or unrelated lesson port cannot end the current voice session', () => {
  const h = harness();
  h.send({ type: 'DD_START', session: 'old', voice: true });
  const old = h.panelPort('old');
  h.send({ type: 'DD_START', voice: true });
  const close = h.panelPort();
  old();
  h.panelPort('current', 'other.html')();
  assert.equal(h.video.muted, true);
  assert.equal(h.send({ type: 'DD_PING' }).ok, true);
  close();
  assert.equal(h.video.muted, false);
  assert.equal(h.video.paused, false);
});

test('navigation during injection rejects the old page before muting or reading captions', () => {
  const h = harness();
  assert.equal(h.send({ type: 'DD_START', voice: true, expectedUrl: 'https://example.org/old' }).ok, false);
  assert.equal(h.video.muted, false);
  assert.equal(h.messages.length, 0);
});

test('stopping clears detached subtitle text before the next session', () => {
  const h = harness();
  h.send({ type: 'DD_START' });
  const host = h.body.children.at(-1);
  const copy = host.shadow.children.at(-1).children[0];
  assert.equal(copy.children[0].textContent, 'Hello');
  h.send({ type: 'DD_STOP' });
  assert.deepEqual(
    copy.children.map((node) => node.textContent),
    ['', ''],
  );
  h.send({ type: 'DD_START', session: 'new' });
  assert.equal(copy.children[0].textContent, 'Hello');
});

test('leaving the page restores audio and clears the overlay before cache suspension', () => {
  const h = harness();
  h.send({ type: 'DD_START', voice: true });
  assert.equal(h.video.muted, true);
  h.window.pagehide();
  assert.equal(h.video.muted, false);
  assert.equal(h.video.plays, 0);
  assert.equal(h.body.children.at(-1).parentNode, null);
  assert.equal(h.send({ type: 'DD_PING' }).ok, false);
});

test('live voice waits for the first readable cue before ducking nonzero original volume', () => {
  const h = harness();
  h.setCaption(null);
  h.video.volume = 0.7;
  h.send({ type: 'DD_START', voice: true, originalLevel: 0.7 });
  h.send({ type: 'DD_ORIGINAL_LEVEL', level: 0.3 });
  assert.equal(h.video.muted, false);
  assert.equal(h.video.volume, 0.7);
  h.setCaption('Hello');
  h.scan();
  assert.equal(h.video.volume, 0.21);
  assert.equal(h.video.paused, false);
  h.send({ type: 'DD_STOP' });
  assert.equal(h.video.volume, 0.7);
  assert.equal(h.video.paused, false);
});

test('explicit zero mutes live playback even before the first caption appears', () => {
  const h = harness();
  h.setCaption(null);
  h.send({ type: 'DD_START', voice: true, originalLevel: 0 });
  assert.equal(h.video.muted, true);
  h.send({ type: 'DD_STOP' });
  assert.equal(h.video.muted, false);
});

test('a live paused video never triggers new speech while scrubbing', () => {
  const h = harness();
  h.video.paused = true;
  h.send({ type: 'DD_START', voice: true });
  h.event('seeking');
  h.event('seeked');
  h.scan();
  assert.equal(
    h.messages.some((m) => m.type === 'DD_CUE'),
    false,
  );
  assert.equal(h.video.plays, 0);
  h.video.paused = false;
  h.advance(400);
  h.event('play');
  h.scan();
  assert.equal(h.messages.filter((m) => m.type === 'DD_CUE').length, 1);
  assert.equal(h.video.paused, false);
});

test('pausing live text keeps a pending translation valid', () => {
  const h = harness();
  h.send({ type: 'DD_START' });
  const { seq } = h.messages.find((m) => m.type === 'DD_CUE');
  h.video.pause();
  assert.equal(h.send({ type: 'DD_RESULT', seq, text: 'Привет' }).accepted, true);
  assert.equal(h.video.paused, true);
});

test('prepared subtitles follow the clock, survive an ad and stop on another video', () => {
  const h = harness();
  h.video.duration = 22;
  h.video.paused = true;
  h.video.currentTime = 0;
  h.video.currentSrc = 'blob:lesson';
  h.setTimedTranscript([
    ['0:00', 'First line.'],
    ['0:10', 'Second line.'],
    ['0:20', 'Last line.'],
  ]);
  h.send({ type: 'DD_START', synchronized: true, voice: true });
  assert.deepEqual(
    Array.from(h.messages.find((m) => m.type === 'DD_TRACK').cues, (cue) => cue.start),
    [0, 10, 20],
  );
  assert.equal(h.send({ type: 'DD_PREPARED', translations: ['Один'] }).ok, false);
  assert.equal(h.send({ type: 'DD_PREPARED', translations: ['Один', 'Два', 'Три'] }).ok, true);
  const cues = () => h.messages.filter((m) => m.type === 'DD_CUE').map((m) => m.translated);
  h.scan();
  assert.deepEqual(cues(), []);
  h.video.paused = false;
  h.scan();
  h.scan();
  assert.deepEqual(cues(), ['Один']);
  h.setAd(true);
  h.video.currentSrc = 'blob:ad';
  h.video.duration = 6;
  h.video.currentTime = 1;
  h.scan();
  assert.equal(h.messages.at(-1).captions, 'ad');
  h.setAd(false);
  h.video.currentSrc = 'blob:lesson-2';
  h.video.duration = 22;
  h.video.currentTime = 11;
  h.scan();
  assert.deepEqual(cues(), ['Один', 'Два']);
  assert.equal(h.video.muted, false);
  assert.equal(h.video.plays, 0);
  h.location.search = '?v=zyxwvutsrqp';
  h.scan();
  assert.equal(h.messages.at(-1).type, 'DD_SYNC_FAILED');
});

test('an imported file drives prepared and live playback without player captions', () => {
  const track = { cues: [{ text: 'Imported caption.', start: 3, end: 8 }] };
  const h = harness();
  h.setCaption(null);
  h.video.duration = 30;
  h.video.currentTime = 0;
  h.video.paused = true;
  h.send({ type: 'DD_START', synchronized: true, track });
  assert.equal(h.messages.find((m) => m.type === 'DD_TRACK').cues[0].text, 'Imported caption.');
  assert.equal(h.send({ type: 'DD_PREPARED', translations: ['Фраза.'] }).ok, true);
  assert.equal(h.send({ type: 'DD_SEEK', position: 3 }).ok, true);
  assert.equal(h.video.currentTime, 3);
  assert.equal(h.video.paused, true);
  assert.equal(h.send({ type: 'DD_SEEK', position: 30 }).ok, false);
  const live = harness();
  live.setCaption('Player text');
  live.video.currentTime = 4;
  live.send({ type: 'DD_START', voice: true, track });
  live.send({ type: 'DD_READY', starts: [3] });
  assert.equal(live.messages.find((m) => m.type === 'DD_CUE').text, 'Imported caption.');
  assert.equal(live.video.paused, false);
});

test('automatic captions are voiced as whole phrases without pauses', () => {
  const h = harness();
  h.setCaption(null);
  h.video.currentTime = 0;
  h.send({ type: 'DD_START', voice: true });
  const words = 'first we open the editor. then we run the build and check that it works.'.split(' ');
  let window = [];
  const spoken = () => h.messages.filter((m) => m.type === 'DD_CUE');
  let finished = 0;
  for (const word of words) {
    if (window.length === 10) window = window.slice(5);
    window.push(word);
    h.setCaption(window.join(' '), { rolling: true, lang: 'en' });
    h.video.currentTime += 0.3;
    h.scan();
    h.scan();
    if (spoken().length > finished) {
      h.scan();
      assert.equal(spoken().length, finished + 1);
      h.send({ type: 'DD_FINISH', seq: spoken().at(-1).seq });
      finished++;
      assert.equal(h.video.paused, false);
    }
  }
  assert.deepEqual(
    spoken().map((m) => m.text),
    ['first we open the editor.', 'then we run the build and check that it works.'],
  );
  assert.equal(h.video.plays, 0);
});

test('a finished automatic phrase stays visible until the next one is complete', () => {
  const h = harness();
  h.video.currentTime = 0;
  h.setCaption('first we open the editor.', { rolling: true, lang: 'en' });
  h.send({ type: 'DD_START' });
  const { seq } = h.messages.find((m) => m.type === 'DD_CUE');
  h.video.currentTime = 1;
  h.setCaption('first we open the editor. then we', { rolling: true, lang: 'en' });
  h.scan();
  assert.equal(h.send({ type: 'DD_RESULT', seq, text: 'Откроем редактор.' }).accepted, true);
  assert.equal(h.body.children.at(-1).hidden, false);
});

test('player notices and captions in another language are never translated', () => {
  const h = harness();
  h.setWindows([{ text: 'English Click for settings', lang: 'en-GB', notice: true }]);
  h.send({ type: 'DD_START', voice: true });
  h.scan();
  assert.equal(
    h.messages.some((m) => m.type === 'DD_CUE'),
    false,
  );
  h.setCaption('сьогодні ми відкриємо редактор і почнемо.', { rolling: true, lang: 'uk' });
  h.scan();
  assert.equal(
    h.messages.some((m) => m.type === 'DD_CUE'),
    false,
  );
  assert.equal(h.messages.at(-1).captions, 'language');
  assert.equal(h.video.paused, false);
});

const settled = () => new Promise((resolve) => setImmediate(resolve));
test('Udemy captions are voiced without pauses and restored audio', () => {
  const h = harness({ udemy: true });
  h.setCaption('Open the console.');
  h.send({ type: 'DD_START', voice: true });
  const first = h.messages.find((m) => m.type === 'DD_CUE');
  assert.equal(first.text, 'Open the console.');
  assert.equal(h.video.paused, false);
  assert.equal(h.video.muted, true);
  h.scan();
  assert.equal(h.messages.filter((m) => m.type === 'DD_CUE').length, 1);
  h.send({ type: 'DD_FINISH', seq: first.seq });
  assert.equal(h.video.paused, false);
  h.setCaption('Create a bucket.');
  h.scan();
  assert.equal(h.messages.filter((m) => m.type === 'DD_CUE').at(-1).text, 'Create a bucket.');
  h.send({ type: 'DD_STOP' });
  assert.equal(h.video.muted, false);
  assert.equal(h.video.paused, false);
});

test('a native Udemy track supplies live lines and refuses another language', () => {
  const h = harness({ udemy: true }),
    track = {
      kind: 'captions',
      language: 'en',
      mode: 'showing',
      activeCues: [{ text: 'From the track', startTime: 10, endTime: 12 }],
    };
  h.video.textTracks = [
    { kind: 'metadata', language: '', activeCues: [{ text: '{}', startTime: 0, endTime: 90 }] },
    track,
  ];
  h.send({ type: 'DD_START' });
  const cue = h.messages.find((m) => m.type === 'DD_CUE');
  assert.equal(cue.text, 'From the track');
  assert.equal(cue.start, 10);
  track.language = 'es';
  h.scan();
  assert.equal(h.messages.at(-1).captions, 'language');
  assert.equal(h.messages.filter((m) => m.type === 'DD_CUE').length, 1);
});

test('an untimed Udemy transcript follows the captions on screen', () => {
  const h = harness({ udemy: true });
  h.video.paused = true;
  h.setCaption('First');
  h.setRows(['First', 'sentence.', 'Okay.', 'Second line.', 'Okay.']);
  h.send({ type: 'DD_START', synchronized: true });
  const track = h.messages.find((m) => m.type === 'DD_TRACK');
  assert.equal(track.duration, undefined);
  assert.deepEqual(
    Array.from(track.cues, (cue) => ({ ...cue })),
    [{ text: 'First sentence.' }, { text: 'Okay.' }, { text: 'Second line.' }, { text: 'Okay.' }],
  );
  assert.equal(h.send({ type: 'DD_PREPARED', translations: ['Один', 'Ладно 1', 'Два', 'Ладно 2'] }).ok, true);
  const cues = () => h.messages.filter((m) => m.type === 'DD_CUE').map((m) => m.translated);
  assert.deepEqual(cues(), []);
  h.video.paused = false;
  h.scan();
  h.setCaption('sentence.');
  h.scan();
  assert.deepEqual(cues(), ['Один']);
  h.setCaption('Okay.');
  h.scan();
  assert.deepEqual(cues(), ['Один']);
  h.highlight(4);
  h.scan();
  assert.deepEqual(cues(), ['Один', 'Ладно 2']);
  h.setCaption('Second line.');
  h.scan();
  assert.deepEqual(cues(), ['Один', 'Ладно 2', 'Два']);
  h.location.pathname = '/course/test/learn/lecture/2';
  h.scan();
  assert.equal(h.messages.at(-1).type, 'DD_SYNC_FAILED');
});

const vtt = 'https://vtt-c.udemycdn.com/';
test('the caption file loaded by Udemy is used only when it matches the open transcript', async () => {
  const requested = [];
  const h = harness({
    udemy: true,
    resources: [
      vtt + 'current.vtt?signature=test',
      vtt + 'previous.vtt',
      vtt + 'thumb-sprites.vtt',
      'https://example.com/other.vtt',
    ],
    fetchCaption: async (url, options) => {
      requested.push(url);
      assert.equal(options.credentials, 'omit');
      assert.equal(options.redirect, 'error');
      return new Response(
        'WEBVTT\n\n00:00.520 --> 00:08.720\n' +
          (url.includes('previous') ? 'Another lesson.' : 'The first line.') +
          '\n\n00:14.000 --> 00:22.960\nThe second line.',
      );
    },
  });
  h.video.duration = 30;
  h.video.paused = true;
  h.setRows(['The first line.', 'The second line.']);
  h.send({ type: 'DD_START', synchronized: true });
  h.scan();
  await settled();
  assert.deepEqual(requested, [vtt + 'previous.vtt', vtt + 'current.vtt?signature=test']);
  const track = h.messages.find((m) => m.type === 'DD_TRACK');
  assert.equal(track.duration, 30);
  assert.equal(track.cues[0].start, 0.52);
  assert.equal(track.cues[1].end, 22.96);
  assert.equal(h.messages.filter((m) => m.type === 'DD_DIAGNOSTICS').at(-1).captions, 'webvtt');
});

test('an unavailable Udemy caption file falls back to the transcript text', async () => {
  const h = harness({
    udemy: true,
    resources: [vtt + 'a.vtt'],
    fetchCaption: async () => {
      throw new TypeError('CORS');
    },
  });
  h.setRows(['The first line.']);
  h.send({ type: 'DD_START', synchronized: true });
  await settled();
  const track = h.messages.find((m) => m.type === 'DD_TRACK');
  assert.equal(track.duration, undefined);
  assert.equal(track.cues[0].text, 'The first line.');
});

test('opening another Udemy lesson discards the caption request', async () => {
  let finish, signal;
  const h = harness({
    udemy: true,
    resources: [vtt + 'a.vtt'],
    fetchCaption: (_, options) => {
      signal = options.signal;
      return new Promise((resolve) => (finish = resolve));
    },
  });
  h.setRows(['The first line.']);
  h.send({ type: 'DD_START', synchronized: true });
  h.location.pathname = '/course/test/learn/lecture/2';
  h.scan();
  assert.equal(signal.aborted, true);
  finish(new Response('WEBVTT\n\n00:00.520 --> 00:08.720\nThe first line.'));
  await settled();
  assert.equal(
    h.messages.some((m) => m.type === 'DD_TRACK'),
    false,
  );
});

const track = (language, options) => ({
  kind: 'captions',
  language,
  mode: 'disabled',
  activeCues: [{ text: 'Native line', startTime: 10, endTime: 12 }],
  cues: [],
  ...options,
});
test('another site uses its English track without showing it and restores the previous mode', () => {
  const h = harness({ site: true }),
    english = track('en-US'),
    spanish = track('es', { mode: 'showing' });
  h.video.textTracks = [spanish, english];
  h.send({ type: 'DD_START' });
  assert.equal(h.messages.find((m) => m.type === 'DD_CUE').text, 'Native line');
  assert.equal(english.mode, 'hidden');
  assert.equal(spanish.mode, 'showing');
  h.send({ type: 'DD_STOP' });
  assert.equal(english.mode, 'disabled');
});

test('another site prepares a complete native track', () => {
  const h = harness({ site: true });
  h.video.duration = 30;
  h.video.paused = true;
  h.video.textTracks = [
    track('en', {
      cues: [
        { text: 'One.', startTime: 1, endTime: 3 },
        { text: 'Two.', startTime: 5, endTime: 99 },
      ],
    }),
  ];
  h.send({ type: 'DD_START', synchronized: true });
  // Without a track element these first seconds may be all that the player has streamed so far.
  assert.equal(
    h.messages.some((m) => m.type === 'DD_TRACK'),
    false,
  );
  assert.equal(h.messages.at(-1).captions, 'waiting-track');
  h.video.querySelectorAll = () => [{ track: h.video.textTracks[0] }];
  h.scan();
  const message = h.messages.find((m) => m.type === 'DD_TRACK');
  assert.deepEqual(
    Array.from(message.cues, (cue) => ({ ...cue })),
    [
      { text: 'One.', start: 1, end: 3 },
      { text: 'Two.', start: 5, end: 30 },
    ],
  );
});

test('with several videos only the chosen one is used, and a changed source stops the lesson', () => {
  const h = harness({ site: true }),
    advert = { isConnected: true, duration: 14, getAttribute: () => null, textTracks: [] };
  h.video.textTracks = [track('en')];
  h.video.currentSrc = 'blob:a';
  h.setPlayers([advert, h.video]);
  h.send({ type: 'DD_START', voice: true });
  h.scan();
  const offers = h.messages.filter((m) => m.type === 'DD_PLAYERS');
  assert.equal(offers.length, 1);
  assert.deepEqual(
    Array.from(offers[0].players, (p) => p.hasSourceCC),
    [false, true],
  );
  assert.equal(h.video.paused, false);
  assert.equal(h.video.muted, false);
  assert.equal(h.send({ type: 'DD_SELECT_PLAYER', index: 1 }).ok, true);
  assert.equal(h.messages.find((m) => m.type === 'DD_CUE').text, 'Native line');
  h.video.currentSrc = 'blob:b';
  h.scan();
  assert.equal(h.messages.at(-1).type, 'DD_SYNC_FAILED');
  assert.equal(h.video.muted, false);
});

test('a track that the player switches off while loading is enabled again', () => {
  const h = harness({ site: true }),
    english = track('en', { activeCues: [] });
  h.video.textTracks = [english];
  h.send({ type: 'DD_START' });
  assert.equal(english.mode, 'hidden');
  english.mode = 'disabled';
  h.scan();
  assert.equal(english.mode, 'hidden');
  english.activeCues = [{ text: 'Loaded', startTime: 10, endTime: 12 }];
  h.scan();
  assert.equal(h.messages.find((m) => m.type === 'DD_CUE').text, 'Loaded');
  h.send({ type: 'DD_STOP' });
  assert.equal(english.mode, 'disabled');
});

test('an embedded YouTube video is offered when the page has no readable player', () => {
  const h = harness({ site: true });
  h.setPlayers([]);
  h.setFrames([
    ['https://www.youtube.com/embed/small-video?rel=0', 100],
    ['https://www.youtube-nocookie.com/embed/_LDR1_Prveo/', 600],
    ['https://www.youtube.com/embed/videoseries?list=PL1', 900],
    ['https://youtube.example.org/embed/aaaaaaaaaaa', 900],
  ]);
  h.send({ type: 'DD_START' });
  assert.equal(h.messages.at(-1).player, false);
  assert.equal(h.messages.at(-1).embed, '_LDR1_Prveo');
  const youtube = harness();
  youtube.setVideo(false);
  youtube.setFrames([['https://www.youtube.com/embed/aaaaaaaaaaa', 600]]);
  youtube.send({ type: 'DD_START' });
  assert.equal(youtube.messages.at(-1).embed, '');
});

const plannedTrack = {
  cues: [
    { start: 10, end: 13, text: 'First line.' },
    { start: 13, end: 16, text: 'Second line.' },
    { start: 16, end: 19, text: 'Third line.' },
    { start: 30, end: 33, text: 'Last line.' },
  ],
};
// The picture stands still while the player keeps playing, so its button does not change.
const frozen = (h) => !h.video.paused && h.video.playbackRate === 0;
const makeReady = (h, ...starts) => h.send({ type: 'DD_READY', starts });
const progressOf = (h) =>
  h.body.children
    .at(-1)
    .shadow.children.at(-1)
    .children.find((node) => node.className === 'progress');
const cues = (h) => h.messages.filter((message) => message.type === 'DD_CUE');
test('voice-over with timestamps keeps the video playing and sends the next lines ahead', () => {
  const h = harness();
  h.setCaption('');
  h.send({ type: 'DD_START', voice: true, track: plannedTrack });
  makeReady(h, 10, 13, 16, 30);
  assert.equal(cues(h).length, 1);
  assert.equal(h.video.paused, false);
  assert.equal(h.video.muted, true);
  assert.equal(
    h.messages
      .filter((m) => m.type === 'DD_AHEAD')
      .at(-1)
      .lines.map(({ text }) => text)
      .join(),
    'Second line.,Third line.,Last line.',
  );
  // The voice finishes in time, so the video never stops.
  h.video.currentTime = 12.5;
  h.send({ type: 'DD_FINISH', seq: cues(h)[0].seq });
  h.scan();
  assert.equal(cues(h).length, 1);
  h.video.currentTime = 13.1;
  h.scan();
  assert.equal(cues(h)[1].text, 'Second line.');
  assert.equal(h.video.paused, false);
  assert.equal(h.video.plays, 0);
});
test('the video waits once for a late voice, not at every line', () => {
  const h = harness();
  h.setCaption('');
  h.send({ type: 'DD_START', voice: true, track: plannedTrack });
  makeReady(h, 10, 13, 16, 30);
  h.video.currentTime = 16;
  h.scan();
  assert.equal(frozen(h), false);
  h.video.currentTime = 18.2;
  h.scan();
  assert.equal(frozen(h), true);
  assert.equal(progressOf(h).children[0].textContent, 'Голос догоняет видео…');
  // The second phrase is read while the picture stands, then both go on together.
  h.send({ type: 'DD_FINISH', seq: cues(h)[0].seq });
  assert.equal(cues(h)[1].text, 'Second line.');
  assert.equal(frozen(h), true);
  h.send({ type: 'DD_FINISH', seq: cues(h)[1].seq });
  assert.equal(cues(h)[2].text, 'Third line.');
  h.send({ type: 'DD_FINISH', seq: cues(h)[2].seq });
  assert.equal(frozen(h), false);
  assert.equal(h.video.plays, 0);
});
test('a pause by the user during a wait stops the voice too', () => {
  const h = harness();
  h.setCaption('');
  h.send({ type: 'DD_START', voice: true, track: plannedTrack });
  makeReady(h, 10, 13, 16, 30);
  h.video.currentTime = 18.2;
  h.scan();
  assert.equal(frozen(h), true);
  h.video.pause();
  assert.equal(h.video.playbackRate, 1);
  assert.equal(h.messages.at(-1).type, 'DD_RESET');
  const count = cues(h).length;
  h.scan();
  assert.equal(cues(h).length, count);
  h.video.play();
  assert.equal(cues(h).length, count + 1);
});
test('the original stays silent while the next video connects', () => {
  const h = harness();
  h.send({ type: 'DD_START', voice: true });
  assert.equal(h.video.muted, true);
  h.setPath('?v=ABCDEFGHIJK');
  h.scan();
  assert.equal(h.messages.find((m) => m.type === 'DD_SYNC_FAILED').changed, true);
  h.send({ type: 'DD_STOP', resume: false });
  assert.equal(h.video.muted, true);
  h.send({ type: 'DD_START', voice: true });
  assert.equal(h.video.muted, true);
  h.send({ type: 'DD_STOP' });
  assert.equal(h.video.muted, false);
});
test('seeking drops the spoken line and continues from the new position', () => {
  const h = harness();
  h.setCaption('');
  h.send({ type: 'DD_START', voice: true, track: plannedTrack });
  makeReady(h, 10, 13, 16, 30);
  h.video.currentTime = 30.5;
  const before = cues(h).length;
  // Fast steps through the video stay silent.
  for (const time of [13.5, 16.5, 30.5]) {
    h.video.currentTime = time;
    h.event('seeking');
    h.advance(200);
    h.scan();
  }
  assert.equal(cues(h).length, before);
  h.advance(400);
  h.scan();
  makeReady(h, 30);
  assert.equal(cues(h).at(-1).text, 'Last line.');
  assert.equal(h.video.paused, false);
});
test('the last line is heard to the end before the video finishes', () => {
  const h = harness();
  h.setCaption('');
  h.video.currentTime = 31;
  h.video.duration = 33;
  h.send({ type: 'DD_START', voice: true, track: plannedTrack });
  makeReady(h, 30);
  h.video.currentTime = 32.6;
  h.scan();
  assert.equal(frozen(h), true);
  h.send({ type: 'DD_FINISH', seq: cues(h)[0].seq });
  assert.equal(frozen(h), false);
});
test('opening the YouTube transcript during voice-over switches to phrases prepared ahead', async () => {
  const h = harness();
  h.send({ type: 'DD_START', voice: true });
  h.setTimedTranscript([
    ['0:05', 'Hello'],
    ['0:20', 'Next line.'],
    ['1:10', 'The end.'],
  ]);
  h.advance(3000);
  h.send({ type: 'DD_PING' });
  h.send({ type: 'DD_FINISH', seq: cues(h)[0].seq });
  h.scan();
  await settled();
  h.scan();
  assert.equal(cues(h).length, 1);
  makeReady(h, 20);
  h.video.currentTime = 20.2;
  h.scan();
  assert.equal(cues(h)[1].text, 'Next line.');
  assert.equal(h.video.paused, false);
});

test('replay survives a timed transcript arriving after a live caption', async () => {
  const h = harness();
  h.send({ type: 'DD_START', voice: true });
  const { seq } = h.messages.find((m) => m.type === 'DD_CUE');
  h.send({ type: 'DD_FINISH', seq });
  h.setTimedTranscript([
    ['0:00', 'First.'],
    ['0:10', 'Second.'],
    ['1:28', 'Last.'],
  ]);
  h.advance(2500);
  h.scan();
  await settled();
  assert.equal(h.send({ type: 'DD_REPLAY', seq }).accepted, true);
  h.scan();
  assert.equal(frozen(h), true);
  h.send({ type: 'DD_FINISH', seq });
  assert.equal(frozen(h), false);
  makeReady(h, 0, 10, 88);
  h.video.currentTime = 88;
  h.scan();
  assert.equal(h.messages.filter((m) => m.type === 'DD_CUE').at(-1).text, 'Last.');
});

test('the original stays silent when the player reloads and turns the sound on without an event', () => {
  const h = harness();
  h.setCaption('');
  h.send({ type: 'DD_START', voice: true, track: plannedTrack });
  h.video.muted = false;
  h.event('playing');
  assert.equal(h.video.muted, true);
  h.video.muted = false;
  h.event('timeupdate');
  assert.equal(h.video.muted, true);
  h.video.muted = false;
  h.scan();
  assert.equal(h.video.muted, true);
  h.send({ type: 'DD_STOP' });
  assert.equal(h.video.muted, false);
});

test('a reloaded player gets the chosen original volume again', () => {
  const h = harness();
  h.setCaption('');
  h.video.volume = 0.8;
  h.send({ type: 'DD_START', voice: true, originalLevel: 0.5, track: plannedTrack });
  makeReady(h, 10, 13, 16, 30);
  assert.equal(h.video.volume, 0.4);
  h.video.volume = 0.8;
  h.event('loadedmetadata');
  assert.equal(h.video.volume, 0.4);
  h.send({ type: 'DD_STOP' });
  assert.equal(h.video.volume, 0.8);
});

const transcriptButton = 'ytd-video-description-transcript-section-renderer button';
const captionsButton = (h) => {
  const attributes = { 'aria-pressed': 'false' };
  h.elements['#movie_player .ytp-subtitles-button'] = {
    getAttribute: (name) => attributes[name],
    getClientRects: () => [1],
    click: () => (attributes['aria-pressed'] = String(attributes['aria-pressed'] !== 'true')),
  };
  return attributes;
};
const shownLines = [
  ['0:05', 'Hello there.'],
  ['0:20', 'Next line.'],
  ['1:10', 'The end.'],
];
test('voice-over opens the YouTube transcript itself and never stops on the first phrase', async () => {
  const h = harness();
  let opened = 0;
  h.elements[transcriptButton] = { click: () => opened++ };
  const captions = captionsButton(h);
  h.send({ type: 'DD_START', voice: true });
  // Captions on screen wait while the transcript is loading.
  assert.equal(opened, 1);
  assert.equal(cues(h).length, 0);
  h.setTimedTranscript(shownLines);
  h.advance(300);
  h.scan();
  await settled();
  makeReady(h, ...h.messages.find((m) => m.type === 'DD_AHEAD').lines.map(({ start }) => start));
  assert.equal(cues(h)[0].text, 'Hello there.');
  assert.equal(h.video.paused, false);
  assert.equal(opened, 1);
  assert.equal(captions['aria-pressed'], 'false');
});
test('without a transcript the captions are turned on and restored afterwards', () => {
  const h = harness();
  h.elements[transcriptButton] = { click() {} };
  const captions = captionsButton(h);
  h.send({ type: 'DD_START', voice: true });
  assert.equal(cues(h).length, 0);
  h.advance(5100);
  h.scan();
  assert.equal(captions['aria-pressed'], 'true');
  assert.equal(cues(h)[0].text, 'Hello');
  h.send({ type: 'DD_STOP' });
  assert.equal(captions['aria-pressed'], 'false');
});
test('a transcript in another language is ignored in favour of the captions on screen', async () => {
  const h = harness({ transcriptLanguage: 'uk' });
  h.elements[transcriptButton] = { click() {} };
  h.setTimedTranscript(shownLines);
  h.send({ type: 'DD_START', voice: true });
  await settled();
  h.scan();
  assert.equal(cues(h)[0].text, 'Hello');
  assert.equal(cues(h)[0].ahead, undefined);
});

test('the start waits once for several phrases and shows progress', () => {
  const h = harness();
  h.setCaption('');
  h.send({ type: 'DD_START', voice: true, track: plannedTrack });
  assert.equal(cues(h).length, 0);
  const { lines } = h.messages.find((m) => m.type === 'DD_AHEAD');
  assert.equal(lines.map(({ text }) => text).join(), 'First line.,Second line.,Third line.,Last line.');
  h.advance(400);
  h.scan();
  const progress = progressOf(h);
  assert.equal(frozen(h), true);
  assert.equal(h.video.plays, 0);
  assert.equal(progress.hidden, false);
  const first = Number(progress.attributes['aria-valuenow']);
  makeReady(h, 10);
  const second = Number(progress.attributes['aria-valuenow']);
  assert.ok(second > first && second < 100);
  assert.equal(frozen(h), true);
  makeReady(h, 13, 16);
  assert.equal(frozen(h), false);
  assert.equal(h.video.playbackRate, 1);
  assert.equal(progress.hidden, true);
  assert.equal(cues(h).length, 1);
});

test('a pause by the user does not stop the preparation of the next phrases', () => {
  const h = harness();
  h.setCaption('');
  h.send({ type: 'DD_START', voice: true, track: plannedTrack });
  makeReady(h, 10, 13, 16);
  h.video.pause();
  const lists = () => h.messages.filter((m) => m.type === 'DD_AHEAD').length;
  const before = lists();
  h.video.play();
  h.scan();
  assert.equal(lists(), before + 1);
});

test('a slow computer starts with the first phrase after six seconds', () => {
  const h = harness();
  h.setCaption('');
  h.send({ type: 'DD_START', voice: true, track: plannedTrack });
  h.advance(6100);
  h.scan();
  assert.equal(frozen(h), true);
  makeReady(h, 10);
  assert.equal(frozen(h), false);
  assert.equal(cues(h).length, 1);
});
test('seeking while the video waits prepares the new place', () => {
  const h = harness();
  h.setCaption('');
  h.send({ type: 'DD_START', voice: true, track: plannedTrack });
  h.advance(400);
  h.scan();
  assert.equal(frozen(h), true);
  h.video.currentTime = 30.5;
  h.event('seeking');
  // The picture stops at once, so no phrase passes before its translation.
  assert.equal(frozen(h), true);
  assert.equal(progressOf(h).hidden, true);
  h.advance(400);
  h.scan();
  h.advance(400);
  h.scan();
  assert.equal(frozen(h), true);
  assert.equal(
    h.messages
      .filter((m) => m.type === 'DD_AHEAD')
      .at(-1)
      .lines.map(({ text }) => text)
      .join(),
    'Last line.',
  );
  makeReady(h, 30);
  assert.equal(frozen(h), false);
  assert.equal(cues(h).at(-1).text, 'Last line.');
});
test('a speed chosen by the user is kept through waits', () => {
  const h = harness();
  h.setCaption('');
  h.video.playbackRate = 1.5;
  h.send({ type: 'DD_START', voice: true, track: plannedTrack });
  h.advance(400);
  h.scan();
  assert.equal(frozen(h), true);
  h.video.playbackRate = 1.25;
  h.event('ratechange');
  assert.equal(frozen(h), true);
  makeReady(h, 10, 13, 16);
  assert.equal(h.video.playbackRate, 1.25);
  h.send({ type: 'DD_STOP' });
  assert.equal(h.video.playbackRate, 1.25);
});

test('a late voice slows the picture instead of stopping it', () => {
  const h = harness();
  h.setCaption('');
  h.send({ type: 'DD_START', voice: true, track: plannedTrack });
  makeReady(h, 10, 13, 16, 30);
  h.send({ type: 'DD_SPEAKING', seq: cues(h)[0].seq, seconds: 3.5 });
  h.scan();
  assert.equal(h.video.playbackRate, 0.85);
  h.send({ type: 'DD_FINISH', seq: cues(h)[0].seq });
  h.scan();
  assert.equal(h.video.playbackRate, 1);
});

test('a waiting video goes on when the voice reaches the same place in the phrase', () => {
  const h = harness();
  h.setCaption('');
  const track = {
    cues: [
      { start: 10, end: 12, text: 'First line.' },
      { start: 12, end: 27, text: 'Second line.' },
      { start: 27, end: 35, text: 'Third line.' },
    ],
  };
  h.send({ type: 'DD_START', voice: true, track });
  makeReady(h, 10, 12, 27);
  h.send({ type: 'DD_SPEAKING', seq: cues(h)[0].seq, seconds: 7 });
  h.video.currentTime = 17.2;
  h.scan();
  assert.equal(frozen(h), true);
  h.send({ type: 'DD_FINISH', seq: cues(h)[0].seq });
  h.send({ type: 'DD_SPEAKING', seq: cues(h)[1].seq, seconds: 15 });
  h.advance(3000);
  h.scan();
  assert.equal(frozen(h), true);
  h.advance(2400);
  h.scan();
  assert.equal(frozen(h), false);
});

test('seeking to a silent place does not hold the video', () => {
  const h = harness();
  h.setCaption('');
  h.send({ type: 'DD_START', voice: true, track: plannedTrack });
  h.video.currentTime = 25;
  h.event('seeking');
  assert.equal(frozen(h), true);
  h.advance(400);
  h.scan();
  assert.equal(frozen(h), false);
});

test('the next video waits for the panel and starts by itself after six seconds', () => {
  const h = harness();
  h.setCaption('');
  h.send({ type: 'DD_START', voice: true });
  h.setPath('?v=ABCDEFGHIJK');
  h.scan();
  assert.equal(h.messages.at(-1).changed, true);
  h.scan();
  assert.equal(frozen(h), true);
  h.setAd(true);
  h.scan();
  assert.equal(frozen(h), false);
  h.setAd(false);
  h.scan();
  assert.equal(frozen(h), true);
  h.advance(6100);
  h.scan();
  assert.equal(frozen(h), false);
});

test('sound labels are neither translated nor spoken in voice-over', () => {
  const h = harness();
  h.setCaption('');
  const track = {
    cues: [
      { start: 10, end: 12, text: '[laughter]' },
      { start: 12, end: 15, text: '[Music] Open items[0].' },
    ],
  };
  h.send({ type: 'DD_START', voice: true, track });
  assert.deepEqual(
    Array.from(h.messages.find((m) => m.type === 'DD_AHEAD').lines, ({ text }) => text),
    ['Open items[0].'],
  );
  const live = harness({ udemy: true });
  live.setCaption('[laughter]');
  live.send({ type: 'DD_START', voice: true });
  assert.equal(cues(live).length, 0);
});
