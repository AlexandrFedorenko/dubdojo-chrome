const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const turn = () => new Promise((resolve) => setImmediate(resolve));
function harness({
  uiLanguage = 'en-US',
  create,
  translate,
  saved = {},
  sessionVoices,
  detect,
  downloaded = [],
} = {}) {
  const nodes = {},
    sent = [],
    stored = [],
    channels = [];
  let destroyed = 0;
  class Node {
    constructor() {
      this.value = '';
      this.options = [];
      this.textContent = '';
      this.disabled = false;
      this.hidden = false;
      this.events = {};
      this.attributes = {};
      this.classList = { toggle() {} };
      this.style = { setProperty() {}, removeProperty() {} };
    }
    setAttribute(name, value) {
      this.attributes[name] = value;
    }
    focus() {
      this.focused = true;
    }
    addEventListener(name, fn) {
      this.events[name] = fn;
    }
    append(n) {
      this.options.push(n);
      if (!this.value) this.value = n.value;
    }
    replaceChildren() {
      this.options = [];
      this.value = '';
    }
  }
  const get = (id) => (nodes[id] ??= new Node());
  for (const [id, value] of Object.entries({
    mode: 'text',
    rate: '1',
    'caption-size': '18',
    'caption-font': 'plex',
    'caption-color': '0',
    'caption-transparency': '0',
    'caption-original': 'both',
  }))
    get(id).value = value;
  get('rate').options = ['0.75', '0.9', '1', '1.25', '1.5'].map((value) => ({ value }));
  const translator = {
    translate: translate ?? (async (text) => 'RU ' + text),
    destroy() {
      destroyed++;
    },
  };
  let voicesChanged;
  const chrome = {
    runtime: {
      connect() {
        const channel = {
          postMessage(message) {
            sent.push(message);
            if (message.type === 'HELLO') channel.receive({ type: 'CHANNEL_READY' });
          },
          onMessage: {
            addListener(fn) {
              channel.receive = fn;
            },
          },
          onDisconnect: {
            addListener(fn) {
              channel.drop = fn;
            },
          },
          disconnect() {},
        };
        channels.push(channel);
        return channel;
      },
    },
    i18n: {
      getUILanguage: () => uiLanguage,
      detectLanguage:
        detect ?? (async () => ({ isReliable: true, languages: [{ language: 'en', percentage: 99 }] })),
    },
    tts: {
      getVoices: sessionVoices ?? (async () => [{ voiceName: 'Local', lang: 'ru-RU' }]),
      onVoicesChanged: {
        addListener(fn) {
          voicesChanged = fn;
        },
      },
    },
    storage: {
      local: {
        get: async () => ({ uiLanguage: 'ru', voice: 'Local', ...saved }),
        set: async (value) => stored.push(value),
      },
    },
  };
  const documentEvents = {},
    windowEvents = {};
  const document = {
    getElementById: get,
    createElement: () => new Node(),
    hidden: false,
    addEventListener: (name, fn) => {
      documentEvents[name] = fn;
    },
  };
  const lessonPorts = [];
  const connectLesson = (id, options) => {
    let lost;
    const port = {
      id,
      options,
      disconnected: false,
      onDisconnect: {
        addListener(fn) {
          lost = fn;
        },
      },
      drop() {
        lost();
      },
      disconnect() {
        this.disconnected = true;
      },
    };
    lessonPorts.push(port);
    return port;
  };
  const badges = [];
  chrome.action = {
    setBadgeText: async ({ text }) => badges.push(text),
    setBadgeBackgroundColor: async () => {},
  };
  chrome.tabs = {
    connect: connectLesson,
    query: async () => [{ id: 7, url: 'https://www.youtube.com/watch?v=abcdefghijk' }],
  };
  const context = vm.createContext({
    chrome,
    document,
    window: {
      addEventListener(name, fn) {
        windowEvents[name] = fn;
      },
    },
    URL,
    AbortController,
    DOMException,
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval,
    Translator: { availability: async () => 'available', create: create ?? (async () => translator) },
  });
  context.self = context;
  context.caches = {
    open: async () => ({
      match: async (url) => (downloaded.some((name) => url.includes(name)) ? {} : undefined),
    }),
  };
  context.AudioContext = class {
    resume() {
      return Promise.resolve();
    }
    close() {
      return Promise.resolve();
    }
  };
  for (const file of [
    'core.js',
    'voice-models.js',
    'piper.js',
    'lesson-core.js',
    'transcript-panel.js',
    'locale.js',
    'translation.js',
    'lesson-preparation.js',
    'panel-channel.js',
    'speech-samples.js',
    'panel.js',
  ])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
  return {
    context,
    windowEvents,
    get,
    sent,
    stored,
    badges,
    translator,
    channels,
    voicesChanged: () => voicesChanged(),
    lessonPorts,
    hide() {
      document.hidden = true;
      documentEvents.visibilitychange();
    },
    get destroyed() {
      return destroyed;
    },
    click: (id) => get(id).events.click(),
    change: (id) => get(id).events.change(),
    receive: (msg) => channels.at(-1).receive({ requestId: 1, ...msg }),
    disconnect: () => channels.at(-1).drop(),
  };
}
async function start(h) {
  await turn();
  h.get('mode').value = 'voice';
  await h.click('start');
  h.receive({ type: 'CONNECTED', session: 'lesson', title: 'Test lesson' });
}
test('voice settings explain the active lesson lock and unlock after stopping it', async () => {
  const h = harness();
  await start(h);
  assert.equal(h.get('test-voice').disabled, true);
  assert.equal(h.get('refresh-voices').disabled, true);
  assert.match(h.get('voice-availability').textContent, /остановки текущего урока/);
  assert.equal(h.get('stop-lesson-for-voice').hidden, false);
  h.click('stop-lesson-for-voice');
  assert.equal(h.sent.at(-1).type, 'STOP');
  assert.equal(h.get('test-voice').disabled, false);
  assert.equal(h.get('refresh-voices').disabled, false);
  assert.equal(h.get('voice-availability').hidden, true);
  assert.match(h.get('voice-info').textContent, /Послушайте пример/);
  await h.click('refresh-voices');
  assert.match(h.get('voice-test-status').textContent, /Список голосов обновлён/);
  await h.click('test-voice');
  assert.equal(h.sent.at(-1).type, 'TEST_VOICE');
  assert.equal(h.sent.at(-1).voiceName, 'Local');
});

test('panel restores caption preferences and sends live appearance changes', async () => {
  const h = harness({ saved: { captions: { size: 'large', background: 'soft', original: false } } });
  await start(h);
  assert.equal(h.sent.find((m) => m.type === 'CONNECT').settings.size, 24);
  assert.equal(h.get('caption-transparency').value, '25');
  assert.equal(h.get('caption-original').value, 'translation');
  h.get('caption-size').value = '21';
  const writes = h.stored.length;
  h.get('caption-size').events.input();
  assert.equal(h.sent.at(-1).settings.size, 21);
  assert.equal(h.stored.length, writes);
  h.change('caption-size');
  assert.equal(h.sent.at(-1).type, 'SETTINGS');
  assert.equal(h.stored.at(-1).captions.size, 21);
  h.get('caption-color').value = '2';
  h.change('caption-color');
  h.get('caption-font').value = 'system';
  h.change('caption-font');
  assert.equal(h.get('caption-color').attributes['aria-valuetext'], 'Жёлтый');
  assert.equal(h.stored.at(-1).captions.color, 2);
  assert.equal(h.stored.at(-1).captions.font, 'system');
});

test('panel saves a dragged position and keeps its text while the overlay is disabled', async () => {
  const h = harness();
  await start(h);
  h.receive({ type: 'CAPTION_POSITION', session: 'lesson', position: { x: 0.75, y: 0.2 } });
  h.get('caption-overlay').checked = false;
  h.change('caption-overlay');
  assert.equal(h.sent.at(-1).settings.overlay, false);
  assert.equal(h.stored.at(-1).captions.position.x, 0.75);
  h.receive({ type: 'CUE', session: 'lesson', seq: 1, text: 'Hello' });
  await turn();
  assert.equal(h.get('translated').textContent, 'RU Hello');
  h.click('caption-reset-position');
  assert.equal(h.sent.at(-1).settings.position, null);
  assert.equal(h.stored.at(-1).captions.overlay, false);
});

test('panel translates current cue, allows repeat, and clears repeat on seek', async () => {
  const h = harness();
  await start(h);
  assert.equal(h.get('repeat').disabled, true);
  h.receive({ type: 'CUE', session: 'lesson', seq: 4, text: 'Hello' });
  await turn();
  assert.equal(h.get('translated').textContent, 'RU Hello');
  assert.equal(h.get('repeat').disabled, false);
  h.click('repeat');
  assert.equal(h.sent.at(-1).replay, true);
  assert.equal(h.sent.at(-1).cue.seq, 4);
  h.receive({ type: 'RESET' });
  assert.equal(h.get('repeat').disabled, true);
  const count = h.sent.length;
  h.click('repeat');
  assert.equal(h.sent.length, count);
});

test('stopping during translator creation destroys late translator without connecting', async () => {
  let resolve;
  const h = harness({ create: () => new Promise((r) => (resolve = r)) });
  await turn();
  const starting = h.click('start');
  h.click('stop');
  resolve(h.translator);
  await starting;
  assert.equal(h.destroyed, 1);
  assert.equal(
    h.sent.some((m) => m.type === 'CONNECT'),
    false,
  );
});

test('a late translation after stop never enables repeat or sends a result', async () => {
  let resolve;
  const h = harness({ translate: () => new Promise((r) => (resolve = r)) });
  await start(h);
  h.receive({ type: 'CUE', session: 'lesson', seq: 1, text: 'Old' });
  await turn();
  h.click('stop');
  resolve('Late');
  await turn();
  assert.equal(h.get('repeat').disabled, true);
  assert.equal(
    h.sent.some((m) => m.type === 'RESULT'),
    false,
  );
});

test('disconnect resets playback, reconnects and ignores the old channel', async () => {
  const h = harness();
  await start(h);
  h.receive({ type: 'DIAGNOSTICS', session: 'lesson', player: true, captions: 'waiting' });
  assert.equal(h.get('player-state').textContent, 'Найдено');
  assert.match(h.get('captions-state').textContent, /Ждём/);
  h.receive({ type: 'DIAGNOSTICS', session: 'old', player: false, captions: 'received' });
  assert.equal(h.get('player-state').textContent, 'Найдено');
  h.disconnect();
  assert.equal(h.get('start').disabled, true);
  assert.equal(h.get('repeat').disabled, true);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(h.channels.length, 2);
  assert.equal(h.get('start').disabled, false);
  assert.match(h.get('status').textContent, /Связь восстановлена/);
  h.channels[0].receive({ type: 'ERROR', requestId: 1, message: 'Old connection' });
  assert.match(h.get('status').textContent, /Связь восстановлена/);
  assert.equal(h.sent.filter((message) => message.type === 'CONNECT').length, 1);
});

test('idle worker can go away and the next translation opens a new port', async () => {
  const h = harness();
  await turn();
  await h.click('start');
  await h.click('stop');
  h.disconnect();
  assert.equal(h.get('start').disabled, false);
  assert.equal(h.channels.length, 1);
  await h.click('start');
  assert.equal(h.channels.length, 2);
  assert.equal(h.sent.at(-1).type, 'CONNECT');
});

test('a new cue disables repeat until its translation is ready', async () => {
  let resolve;
  const h = harness({
    translate: (text) => (text === 'First' ? Promise.resolve('Первый') : new Promise((r) => (resolve = r))),
  });
  await start(h);
  h.receive({ type: 'CUE', session: 'lesson', seq: 1, text: 'First' });
  await turn();
  assert.equal(h.get('repeat').disabled, false);
  h.receive({ type: 'CUE', session: 'lesson', seq: 2, text: 'Second' });
  assert.equal(h.get('repeat').disabled, true);
  await turn();
  resolve('Второй');
  await turn();
  h.click('repeat');
  assert.equal(h.sent.at(-1).cue.seq, 2);
});

test('settings navigation and keyboard switching leave the lesson action on its tab', async () => {
  const h = harness();
  await turn();
  h.click('settings-tab');
  assert.equal(h.get('lesson-panel').hidden, true);
  assert.equal(h.get('settings-panel').hidden, false);
  h.get('settings-tab').events.keydown({ key: 'ArrowLeft', preventDefault() {} });
  assert.equal(h.get('lesson-panel').hidden, false);
  assert.equal(h.get('lesson-tab').attributes['aria-selected'], 'true');
  assert.equal(h.get('lesson-tab').focused, true);
});

test('panel restores the Ukrainian locale and switches its actions to English', async () => {
  const h = harness({ saved: { uiLanguage: 'uk' } });
  await turn();
  assert.equal(h.get('start').textContent, 'Почати переклад');
  h.get('ui-language').value = 'en';
  h.change('ui-language');
  assert.equal(h.get('start').textContent, 'Start translating');
  assert.equal(h.stored.at(-1).uiLanguage, 'en');
});

test('Chrome glossary preserves code and applies a defined term before displaying the line', async () => {
  const inputs = [];
  const h = harness({
    saved: { translationGlossary: 'S3 bucket = бакет S3' },
    translate: async (text) => {
      inputs.push(text);
      return text;
    },
  });
  await turn();
  await h.click('start');
  h.receive({ type: 'CONNECTED', session: 'lesson', title: 'Lesson' });
  h.receive({
    type: 'CUE',
    session: 'lesson',
    seq: 1,
    text: 'Check the S3 bucket using useEffect and API_TIMEOUT_MS.',
  });
  await turn();
  assert.equal(inputs[0], 'Check the DUBDOJOTERM0END using DUBDOJOTERM1END and DUBDOJOTERM2END.');
  assert.equal(
    h.sent.find((m) => m.type === 'RESULT').cue.translated,
    'Check the бакет S3 using useEffect and API_TIMEOUT_MS.',
  );
});

test('Chrome glossary retries the original if a model drops a protected term', async () => {
  const original = 'Run useEffect.';
  const inputs = [];
  const h = harness({
    translate: async (text) => {
      inputs.push(text);
      return text === original ? 'Запустите useEffect.' : 'Запустите.';
    },
  });
  await turn();
  await h.click('start');
  h.receive({ type: 'CONNECTED', session: 'lesson', title: 'Lesson' });
  h.receive({ type: 'CUE', session: 'lesson', seq: 1, text: original });
  await turn();
  assert.deepEqual(inputs, ['Run DUBDOJOTERM0END.', original]);
  assert.equal(h.sent.find((m) => m.type === 'RESULT').cue.translated, 'Запустите useEffect.');
});

test('a voice that cannot be downloaded offers instant use of subtitle mode', async () => {
  const h = harness({ saved: { targetLanguage: 'uk', mode: 'voice' } });
  await turn();
  assert.equal(h.get('voice').value, 'dubdojo:piper-lada');
  vm.runInContext('piper', h.context).download = async () => {
    throw new Error('offline');
  };
  await h.click('start');
  assert.equal(h.get('recover-voice').hidden, false);
  await h.click('recover-voice');
  assert.equal(h.stored.at(-1).mode, 'text');
  assert.equal(h.sent.find((message) => message.type === 'CONNECT').mode, 'text');
});

test('preparation resumes the same track from its last completed fragment after reconnecting', async () => {
  const calls = [];
  let finishInterrupted;
  const h = harness({
    translate: (text) => {
      calls.push(text);
      if (calls.length === 2)
        return new Promise((resolve) => {
          finishInterrupted = resolve;
        });
      return Promise.resolve('RU ' + text);
    },
  });
  const lesson = { id: 'https://www.youtube.com/watch?v=abcdefghijk' };
  const cues = [
    { text: 'First.', start: 1, end: 4 },
    { text: 'Second.', start: 5, end: 8 },
  ];
  await turn();
  h.get('mode').value = 'text-synchronized';
  await h.click('start');
  h.receive({ type: 'CONNECTED', session: 'old', lesson });
  h.receive({ type: 'TRACK', session: 'old', duration: 9, cues });
  await turn();
  assert.deepEqual(calls, ['First.', 'Second.']);
  h.disconnect();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(h.get('start').textContent, 'Продолжить подготовку');
  finishInterrupted('Stale response');
  await h.click('start');
  h.receive({ type: 'CONNECTED', requestId: 2, session: 'new', lesson });
  h.receive({ type: 'TRACK', requestId: 2, session: 'new', duration: 9, cues });
  await turn();
  assert.deepEqual(calls, ['First.', 'Second.', 'Second.']);
  const result = h.sent.find((m) => m.type === 'PREPARED' && m.session === 'new');
  assert.deepEqual(Array.from(result.translations), ['RU First.', 'RU Second.']);
  assert.equal(
    h.sent.some((m) => m.type === 'PREPARED' && m.session === 'old'),
    false,
  );
});

test('the waiting state guides the user and offers live subtitles if a full track is missing', async () => {
  const h = harness();
  await turn();
  h.get('mode').value = 'text-synchronized';
  await h.click('start');
  h.receive({ type: 'CONNECTED', session: 'waiting' });
  h.receive({ type: 'DIAGNOSTICS', session: 'waiting', player: false, captions: 'waiting' });
  assert.match(h.get('status').textContent, /загрузки плеера/);
  assert.equal(h.get('use-live-captions').hidden, true);
  h.receive({ type: 'DIAGNOSTICS', session: 'waiting', player: true, captions: 'waiting-track' });
  assert.match(h.get('status').textContent, /Показать текст видео/);
  assert.equal(h.get('use-live-captions').hidden, false);
  await h.click('use-live-captions');
  assert.equal(h.sent.at(-1).type, 'CONNECT');
  assert.equal(h.sent.at(-1).mode, 'text');
  assert.equal(h.get('use-live-captions').hidden, true);
});

test('new and invalid language settings default to English while explicit Russian is preserved', async () => {
  for (const [uiLanguage, expected] of [
    [undefined, 'en'],
    ['fr', 'en'],
    ['ru', 'ru'],
  ]) {
    const h = harness({ saved: { uiLanguage } });
    await turn();
    assert.equal(h.get('ui-language').value, expected);
    assert.equal(h.get('start').textContent, expected === 'en' ? 'Start translating' : 'Начать перевод');
    assert.equal(h.get('target-language').value, 'ru');
  }
});

test('hiding the panel ends the lesson and disconnects its direct tab port', async () => {
  const h = harness();
  await turn();
  await h.click('start');
  h.receive({ type: 'CONNECTED', session: 'lesson', tabId: 7, title: 'Lesson' });
  assert.equal(h.lessonPorts.length, 0);
  h.receive({ type: 'LESSON_READY', session: 'lesson' });
  assert.equal(h.lessonPorts.length, 1);
  assert.equal(h.lessonPorts[0].options.name, 'dubdojo-lesson:lesson');
  h.hide();
  assert.equal(h.lessonPorts[0].disconnected, true);
  assert.equal(h.sent.at(-1).type, 'STOP');
  assert.equal(h.get('stop').hidden, true);
});

test('panel pins the initial tab and URL for ordinary live captions without a file', async () => {
  const h = harness();
  await turn();
  await h.click('start');
  const connect = h.sent.find((message) => message.type === 'CONNECT');
  assert.equal(connect.expectedTabId, 7);
  assert.equal(connect.expectedUrl, 'https://www.youtube.com/watch?v=abcdefghijk');
});

test('unexpected loss of the active video document stops the panel before the next heartbeat', async () => {
  const h = harness();
  await turn();
  await h.click('start');
  h.receive({ type: 'CONNECTED', session: 'lesson', tabId: 7 });
  h.receive({ type: 'LESSON_READY', session: 'lesson', documentId: 'doc-7' });
  assert.equal(h.lessonPorts[0].options.documentId, 'doc-7');
  h.lessonPorts[0].drop();
  assert.equal(h.sent.at(-1).type, 'STOP');
  assert.equal(h.destroyed, 1);
  assert.equal(h.get('stop').hidden, true);
});

test('a cached panel releases the previous lesson and can start another one after pageshow', async () => {
  const h = harness();
  await start(h);
  const old = h.channels.at(-1);
  h.windowEvents.pagehide();
  assert.equal(h.destroyed, 1);
  h.windowEvents.pageshow();
  await turn();
  await h.click('start');
  assert.notEqual(h.channels.at(-1), old);
  assert.equal(h.sent.at(-1).type, 'CONNECT');
  assert.equal(h.sent.at(-1).requestId, 2);
  old.receive({ type: 'ERROR', requestId: 1, message: 'Old failure' });
  assert.notEqual(h.get('status').textContent, 'Old failure');
});

test('a saved system voice returns once Chrome finishes loading voices', async () => {
  let loaded = false;
  const h = harness({
    sessionVoices: async () =>
      loaded
        ? [
            { voiceName: 'Milena', lang: 'ru-RU' },
            { voiceName: 'Yuri (Premium)', lang: 'ru-RU' },
          ]
        : [],
    saved: { voice: 'Milena' },
  });
  await turn();
  assert.equal(h.get('voice').value, 'dubdojo:piper-denis');
  loaded = true;
  h.voicesChanged();
  await turn();
  assert.equal(h.get('voice').value, 'Milena');
  assert.equal(h.get('test-voice').disabled, false);
});
test('voices are requested again when Chrome first returns an empty list', async () => {
  let calls = 0;
  const h = harness({
    saved: { voice: 'Milena' },
    sessionVoices: async () => (++calls > 1 ? [{ voiceName: 'Milena', lang: 'ru-RU' }] : []),
  });
  await new Promise((resolve) => setTimeout(resolve, 320));
  assert.equal(h.get('voice').value, 'Milena');
});
test('captions in another language stop the lesson with an explanation', async () => {
  const h = harness({
    detect: async () => ({ isReliable: true, languages: [{ language: 'es', percentage: 96 }] }),
  });
  await start(h);
  h.receive({
    type: 'CUE',
    session: 'lesson',
    seq: 1,
    text: 'Hoy vamos a configurar nuestro primer proyecto y despues abriremos el editor para comprobarlo.',
  });
  await turn();
  await turn();
  assert.match(h.get('status').textContent, /другом языке: испанский/);
  assert.equal(h.get('stop').hidden, true);
});
test('prepared subtitles translate repeated lines once and start from the panel', async () => {
  const texts = [];
  const h = harness({
    saved: { mode: 'text-synchronized', targetLanguage: 'uk' },
    translate: async (text) => {
      texts.push(text);
      return 'Переклад';
    },
  });
  await turn();
  await h.click('start');
  assert.equal(h.sent.find((m) => m.type === 'CONNECT').targetLanguage, 'uk');
  h.receive({ type: 'CONNECTED', session: 'lesson', title: 'Lesson' });
  h.receive({
    type: 'TRACK',
    session: 'lesson',
    duration: 9,
    cues: [
      { text: 'Hello', start: 0, end: 2 },
      { text: 'Hello', start: 3, end: 5 },
    ],
  });
  await turn();
  await turn();
  assert.deepEqual(Array.from(h.sent.at(-1).translations), ['Переклад', 'Переклад']);
  assert.deepEqual(texts, ['Hello']);
  h.receive({ type: 'PREPARED', session: 'lesson' });
  assert.equal(h.get('start').disabled, false);
  await h.click('start');
  assert.equal(h.sent.at(-1).type, 'PLAY');
  h.receive({ type: 'CUE', session: 'lesson', seq: 9, text: 'Hello', translated: 'Переклад', start: 0 });
  assert.equal(h.get('translated').textContent, 'Переклад');
  assert.equal(
    h.sent.some((m) => m.type === 'RESULT'),
    false,
  );
});

test('an untimed Udemy transcript is prepared and the waiting message names its transcript', async () => {
  const h = harness({ saved: { mode: 'text-synchronized' }, translate: async () => 'Перевод' });
  await turn();
  await h.click('start');
  h.receive({
    type: 'CONNECTED',
    session: 'lesson',
    title: 'Lesson',
    lesson: { id: 'https://www.udemy.com/course/a/learn/lecture/1' },
  });
  h.receive({ type: 'DIAGNOSTICS', session: 'lesson', player: true, captions: 'waiting-track' });
  assert.match(h.get('status').textContent, /расшифровку рядом/);
  h.receive({ type: 'TRACK', session: 'lesson', cues: [{ text: 'Hello' }, { text: 'World' }] });
  await turn();
  await turn();
  assert.deepEqual(Array.from(h.sent.at(-1).translations), ['Перевод', 'Перевод']);
});

test('an embedded YouTube video opens on its own page only after a click', async () => {
  const h = harness();
  await start(h);
  const opened = [];
  h.context.chrome.tabs.create = async ({ url }) => {
    opened.push(url);
  };
  h.receive({
    type: 'DIAGNOSTICS',
    session: 'lesson',
    player: false,
    captions: 'waiting',
    embed: '_LDR1_Prveo',
  });
  assert.equal(h.get('open-youtube').hidden, false);
  assert.deepEqual(opened, []);
  await h.click('open-youtube');
  assert.deepEqual(opened, ['https://www.youtube.com/watch?v=_LDR1_Prveo']);
  assert.equal(h.get('open-youtube').hidden, true);
  await h.click('open-youtube');
  assert.equal(opened.length, 1);
});

test('a Piper voice is the default and is downloaded before the lesson connects', async () => {
  const h = harness({ saved: { voice: undefined } });
  await turn();
  await turn();
  assert.equal(h.get('voice').value, 'dubdojo:piper-denis');
  assert.equal(h.get('voice-download').hidden, false);
  const steps = [];
  vm.runInContext('piper', h.context).download = async (name, { onProgress }) => {
    steps.push('download ' + name);
    onProgress(0.5);
  };
  vm.runInContext('piper', h.context).load = async (name) => {
    steps.push('load ' + name);
  };
  h.get('mode').value = 'voice';
  await h.click('start');
  assert.deepEqual(steps, ['download dubdojo:piper-denis', 'load dubdojo:piper-denis']);
  assert.equal(h.sent.at(-1).type, 'CONNECT');
  assert.equal(h.sent.at(-1).voiceName, 'dubdojo:piper-denis');
  assert.equal(h.get('voice-download').hidden, true);
});
test('stopping during the voice download never connects the lesson', async () => {
  const h = harness({ saved: { voice: undefined } });
  await turn();
  await turn();
  vm.runInContext('piper', h.context).download = (name, { signal }) =>
    new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
  h.get('mode').value = 'voice';
  const started = h.click('start');
  await turn();
  h.click('stop');
  await started;
  assert.equal(
    h.sent.some((message) => message.type === 'CONNECT'),
    false,
  );
  assert.equal(h.get('download').hidden, true);
});
test('a failed voice preview explains the problem and unlocks the panel', async () => {
  const h = harness({ saved: { voice: undefined } });
  await turn();
  await turn();
  vm.runInContext('piper', h.context).download = async () => {
    throw new Error('Не удалось скачать голос. Проверьте интернет и попробуйте ещё раз.');
  };
  await h.click('download-voice');
  assert.match(h.get('voice-test-status').textContent, /Не удалось скачать/);
  assert.equal(
    h.sent.some((message) => message.type === 'TEST_VOICE'),
    false,
  );
  assert.equal(h.get('download-voice').disabled, false);
});
test('the next phrases are translated and voiced while the current one is spoken', async () => {
  const requested = [];
  const h = harness({
    saved: { voice: undefined },
    downloaded: ['denis'],
    translate: async (text) => {
      requested.push(text);
      return 'RU ' + text;
    },
  });
  await turn();
  await turn();
  const prepared = [],
    piper = vm.runInContext('piper', h.context);
  piper.load = async () => {};
  piper.prepare = async (text) => {
    prepared.push(text);
  };
  await start(h);
  h.receive({ type: 'CUE', session: 'lesson', seq: 1, text: 'One' });
  h.receive({
    type: 'AHEAD',
    session: 'lesson',
    lines: [
      { start: 5, text: 'Two' },
      { start: 9, text: 'Three' },
    ],
  });
  await turn();
  await turn();
  assert.deepEqual(prepared, ['RU Two', 'RU Three']);
  assert.deepEqual(
    h.sent.filter((item) => item.type === 'READY').map(({ start }) => start),
    [5, 9],
  );
  h.receive({ type: 'CUE', session: 'lesson', seq: 2, text: 'Two' });
  await turn();
  await turn();
  assert.deepEqual(requested, ['One', 'Two', 'Three']);
  assert.equal(h.sent.at(-1).type, 'RESULT');
  assert.equal(h.sent.at(-1).cue.translated, 'RU Two');
});

test('a late refresh cannot replace the most recent voice list', async () => {
  let complete;
  let first = true;
  const h = harness({
    saved: { voice: 'Milena' },
    sessionVoices: () => {
      if (first) {
        first = false;
        return new Promise((resolve) => {
          complete = resolve;
        });
      }
      return Promise.resolve([{ voiceName: 'Milena', lang: 'ru-RU' }]);
    },
  });
  await turn();
  h.voicesChanged();
  await turn();
  assert.equal(h.get('voice').value, 'Milena');
  complete([]);
  await turn();
  assert.equal(h.get('voice').value, 'Milena');
});

test('the panel follows the Chrome language until another one is chosen', async () => {
  for (const [uiLanguage, saved, expected] of [
    ['uk', undefined, 'uk'],
    ['ru-RU', undefined, 'ru'],
    ['de', undefined, 'en'],
    ['ru', 'en', 'en'],
  ]) {
    const h = harness({ uiLanguage, saved: { uiLanguage: saved } });
    await turn();
    assert.equal(h.get('ui-language').value, expected);
    // An update must not change the translation language of an existing user.
    assert.equal(h.get('target-language').value, 'ru');
  }
});

test('the guide is open for a new user until the first translated phrase', async () => {
  const existing = harness();
  await turn();
  assert.equal(existing.get('quick-start').open, false);
  const h = harness({ saved: { firstRun: true } });
  await start(h);
  assert.equal(h.get('quick-start').open, true);
  assert.equal(
    h.stored.some((value) => value.firstRun === false),
    false,
  );
  h.receive({ type: 'CUE', session: 'lesson', seq: 1, text: 'Hello' });
  await turn();
  assert.equal(h.stored.filter((value) => value.firstRun === false).length, 1);
});

test('each mode is explained and the voice download is announced once', async () => {
  const h = harness({ saved: { voice: 'dubdojo:piper-denis' } });
  await turn();
  await turn();
  assert.match(h.get('mode-hint').textContent, /по ходу просмотра/);
  h.get('mode').value = 'voice';
  h.change('mode');
  assert.match(h.get('mode-hint').textContent, /не успевает.*63 МБ/);
  const ready = harness({ saved: { mode: 'voice', voice: 'dubdojo:piper-denis' }, downloaded: ['denis'] });
  await turn();
  await turn();
  assert.doesNotMatch(ready.get('mode-hint').textContent, /63 МБ/);
  assert.equal(ready.get('test-voice').hidden, false);
});

test('a voice chosen while the list is loading stays selected', async () => {
  let complete;
  let calls = 0;
  const h = harness({
    saved: { voice: 'dubdojo:piper-denis' },
    sessionVoices: () =>
      ++calls === 1 ? Promise.resolve([]) : new Promise((resolve) => (complete = resolve)),
  });
  await turn();
  await turn();
  h.voicesChanged();
  h.get('voice').value = 'dubdojo:piper-dmitri';
  h.change('voice');
  complete([]);
  await turn();
  await turn();
  assert.equal(h.get('voice').value, 'dubdojo:piper-dmitri');
});

test('a large voice shows its size and asks for a fast computer', async () => {
  const h = harness({ saved: { targetLanguage: 'uk', mode: 'voice', voice: 'dubdojo:piper-mykyta' } });
  await turn();
  await turn();
  assert.equal(h.get('voice').value, 'dubdojo:piper-mykyta');
  assert.match(h.get('mode-hint').textContent, /114 МБ/);
  assert.match(h.get('voice-size').textContent, /114 МБ/);
  assert.match(h.get('voice-info').textContent, /быстрый компьютер/);
});

test('any two languages can be chosen and the same one is never used twice', async () => {
  const h = harness({ saved: { sourceLanguage: 'es', targetLanguage: 'de' } });
  await turn();
  await h.click('start');
  const message = h.sent.find((item) => item.type === 'CONNECT');
  assert.equal(message.sourceLanguage, 'es');
  assert.equal(message.targetLanguage, 'de');
  h.click('stop');
  h.get('target-language').value = 'es';
  h.change('target-language');
  assert.equal(h.get('source-language').value, 'en');
  assert.equal(h.stored.at(-1).sourceLanguage, 'en');
  assert.equal(h.stored.at(-1).targetLanguage, 'es');
});

test('a voice is heard before the download and can be deleted afterwards', async () => {
  const h = harness({ saved: { voice: 'dubdojo:piper-natasha' } });
  await turn();
  await turn();
  const played = [];
  h.context.Audio = class {
    constructor(file) {
      played.push(file);
    }
    play() {
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
  };
  h.click('test-voice');
  assert.deepEqual(played, ['samples/natasha.m4a']);
  assert.equal(
    h.sent.some((item) => item.type === 'TEST_VOICE'),
    false,
  );
  assert.equal(h.get('test-voice').textContent, 'Остановить пробу');
  h.click('test-voice');
  assert.equal(h.get('test-voice').textContent, 'Послушать голос');
  const saved = harness({ saved: { voice: 'dubdojo:piper-denis' }, downloaded: ['denis'] });
  await turn();
  await turn();
  assert.equal(saved.get('delete-voice').hidden, false);
  const removed = [];
  vm.runInContext('piper', saved.context).remove = async (name) => removed.push(name);
  await saved.click('delete-voice');
  assert.deepEqual(removed, ['dubdojo:piper-denis']);
  assert.equal(saved.get('delete-voice').hidden, true);
  assert.equal(saved.get('voice-download').hidden, false);
});

test('every translation language has a voice sample and every text is translated', () => {
  const h = harness();
  const { languages, piperVoices } = h.context.DubDojoCore;
  for (const language of languages) assert.ok(h.context.DubDojoSpeechSamples[language], language);
  for (const { voiceName } of piperVoices)
    assert.ok(
      fs.existsSync(path.join(__dirname, '..', 'samples', voiceName.split('-').at(-1) + '.m4a')),
      voiceName,
    );
  for (const file of ['panel.html', 'welcome.html']) {
    const text = fs.readFileSync(path.join(__dirname, '..', file), 'utf8').replace(/<script.*/s, '');
    const parts = [...text.matchAll(/>([^<>]+)</g)].map((match) => match[1].trim());
    for (const part of parts.filter(
      (value) => /[а-яё]/i.test(value) && !/^(Русский|Українська)$/.test(value),
    ))
      assert.doesNotMatch(h.context.DubDojoLocale.translate('en', part), /[а-яё]/i, file + ': ' + part);
  }
});

test('Start waits for the toolbar icon and then continues without a second click', async () => {
  const h = harness();
  await turn();
  const video = 'https://www.youtube.com/watch?v=abcdefghijk';
  let tab = { id: 7 };
  h.context.chrome.tabs.query = async () => [tab];
  const starting = h.click('start');
  await turn();
  await turn();
  assert.equal(h.get('workflow-title').textContent, 'Нажмите значок DubDojo вверху');
  assert.equal(h.get('access-icon').hidden, false);
  assert.deepEqual(h.badges, ['!']);
  assert.equal(
    h.sent.some((item) => item.type === 'CONNECT'),
    false,
  );
  tab = { id: 7, url: video };
  await starting;
  assert.equal(h.sent.find((item) => item.type === 'CONNECT').expectedUrl, video);
  assert.equal(h.get('access-icon').hidden, true);
  assert.deepEqual(h.badges, ['!', '']);
});

test('waiting for the toolbar icon can be cancelled', async () => {
  const h = harness();
  await turn();
  h.context.chrome.tabs.query = async () => [{ id: 7 }];
  const starting = h.click('start');
  await turn();
  await turn();
  h.click('stop');
  await starting;
  assert.deepEqual(h.badges, ['!', '']);
  assert.equal(h.get('start').disabled, false);
  assert.equal(
    h.sent.some((item) => item.type === 'CONNECT'),
    false,
  );
});

test('the next video continues without another click', async () => {
  const h = harness();
  await start(h);
  h.context.chrome.tabs.query = async () => [{ id: 7, url: 'https://www.youtube.com/watch?v=ABCDEFGHIJK' }];
  vm.runInContext(
    "lastLesson = { id: 'https://www.youtube.com/watch?v=abcdefghijk', tabId: 7 }; stop(false, true)",
    h.context,
  );
  h.context.setTimeout = (run) => setImmediate(run);
  h.receive({ type: 'ERROR', message: 'Открыто другое видео. Запустите перевод ещё раз.', changed: true });
  for (let i = 0; i < 12; i++) await turn();
  const connects = h.sent.filter((item) => item.type === 'CONNECT');
  assert.equal(connects.length, 2);
  assert.match(connects[1].expectedUrl, /ABCDEFGHIJK/);
});

test('a long translation is read a little faster and never above a quarter', () => {
  const h = harness();
  const rate = (text, room) => vm.runInContext(`fittedRate(${JSON.stringify(text)}, ${room})`, h.context);
  const usual = rate('a'.repeat(30), 10);
  assert.ok(rate('b'.repeat(60), 3.5 / usual) > usual);
  assert.ok(rate('c'.repeat(300), 1) <= usual * 1.25 + 1e-9);
  assert.equal(rate('d'.repeat(30), undefined), usual);
  // A phrase prepared ahead keeps its rate, so its sound is reused.
  assert.equal(rate('a'.repeat(30), 0.5), usual);
});
