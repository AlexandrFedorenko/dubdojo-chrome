const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const turn = () => new Promise((resolve) => setImmediate(resolve));
function event() {
  const listeners = [];
  return {
    addListener(fn) {
      listeners.push(fn);
    },
    emit(...args) {
      for (const fn of listeners) fn(...args);
    },
  };
}
function harness({ uiLanguage = 'en-US' } = {}) {
  const stored = [],
    opened = [],
    sent = [],
    spoken = [],
    timers = new Map();
  let timerId = 0,
    stops = 0,
    voiceQuery = async () => [{ voiceName: 'Local', lang: 'ru-RU', remote: false }],
    execute = async () => [{ frameId: 0, documentId: 'main' }],
    query = async () => [{ id: 7, url: 'https://www.youtube.com/watch?v=abcdefghijk', title: 'Lesson' }];
  const chrome = {
    storage: { local: { setAccessLevel: async () => {}, set: async (value) => stored.push(value) } },
    i18n: { getUILanguage: () => uiLanguage },
    runtime: {
      id: 'self',
      getURL: (file) => 'chrome-extension://self/' + file,
      onConnect: event(),
      onMessage: event(),
      onInstalled: event(),
      lastError: null,
    },
    action: { onClicked: event() },
    sidePanel: { open: async () => {} },
    tabs: {
      create: async ({ url }) => opened.push(url),
      query: (...a) => query(...a),
      onRemoved: event(),
      sendMessage: async (id, msg) => {
        sent.push({ id, ...msg });
        return { ok: true, accepted: true };
      },
    },
    scripting: { executeScript: (...a) => execute(...a) },
    tts: {
      getVoices: () => voiceQuery(),
      stop: () => stops++,
      speak: (text, options, callback) => {
        spoken.push({ text, options });
        callback();
      },
    },
  };
  const context = vm.createContext({
    chrome,
    URL,
    crypto: { randomUUID: () => `session-${++timerId}` },
    setTimeout: (fn) => {
      timers.set(++timerId, fn);
      return timerId;
    },
    clearTimeout: (id) => timers.delete(id),
  });
  context.importScripts = (...files) => {
    for (const file of files)
      vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
  };
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'background.js'), 'utf8'), context);
  function panel(sender = { id: 'self', url: chrome.runtime.getURL('panel.html') }) {
    const messages = [],
      port = {
        name: 'dubdojo-panel',
        sender,
        onMessage: event(),
        onDisconnect: event(),
        postMessage: (msg) => messages.push(msg),
      };
    chrome.runtime.onConnect.emit(port);
    return {
      messages,
      send: (msg) => port.onMessage.emit({ requestId: 1, ...msg }),
      disconnect: () => port.onDisconnect.emit(),
    };
  }
  const content = (msg, documentId = 'main') =>
    chrome.runtime.onMessage.emit(msg, { documentId, id: 'self', tab: { id: 7 }, frameId: 0 });
  return {
    chrome,
    stored,
    opened,
    sent,
    spoken,
    timers,
    panel,
    content,
    get stops() {
      return stops;
    },
    voices: (fn) => (voiceQuery = fn),
    execute: (fn) => (execute = fn),
    query: (fn) => (query = fn),
  };
}
async function connect(h, p) {
  p.send({ type: 'CONNECT', mode: 'voice', voiceName: 'Local', rate: 1.25 });
  await turn();
  return p.messages.find((m) => m.type === 'CONNECTED').session;
}
test('a new installation opens the guide and an update changes nothing', async () => {
  const h = harness({ uiLanguage: 'uk' });
  h.chrome.runtime.onInstalled.emit({ reason: 'update', previousVersion: '1.0.3' });
  assert.equal(h.stored.length + h.opened.length, 0);
  h.chrome.runtime.onInstalled.emit({ reason: 'install' });
  assert.deepEqual({ ...h.stored[0] }, { firstRun: true, targetLanguage: 'uk' });
  assert.deepEqual(h.opened, ['chrome-extension://self/welcome.html']);
  const other = harness();
  other.chrome.runtime.onInstalled.emit({ reason: 'install' });
  assert.deepEqual({ ...other.stored[0] }, { firstRun: true, targetLanguage: 'uk' });
});

test('reconnected panel releases only the interrupted tab session before confirming the channel', async () => {
  const h = harness(),
    p = h.panel();
  const session = '7e36a693-1b87-45cf-9b7e-aea77518ba6d';
  p.send({ type: 'HELLO', interrupted: { tabId: 7, session } });
  await turn();
  assert.deepEqual(h.sent, [{ id: 7, type: 'DD_STOP', session }]);
  assert.equal(p.messages[0].type, 'CHANNEL_READY');
});

test('only the extension panel can open a translation session', async () => {
  const h = harness();
  const p = h.panel({ id: 'self', url: 'https://www.youtube.com/watch?v=abcdefghijk' });
  p.send({ type: 'CONNECT', mode: 'text' });
  await turn();
  assert.deepEqual(h.sent, []);
  assert.deepEqual(p.messages, []);
});

test('the tab connection is offered only after the content script has started', async () => {
  const h = harness(),
    p = h.panel();
  const send = h.chrome.tabs.sendMessage;
  let finishStart;
  h.chrome.tabs.sendMessage = (tabId, message) => {
    if (message.type !== 'DD_START') return send(tabId, message);
    return new Promise((resolve) => {
      finishStart = () => resolve({ ok: true });
    });
  };
  p.send({ type: 'CONNECT', mode: 'text' });
  await turn();
  assert.equal(
    p.messages.some((message) => message.type === 'CONNECTED'),
    true,
  );
  assert.equal(
    p.messages.some((message) => message.type === 'LESSON_READY'),
    false,
  );
  finishStart();
  await turn();
  assert.equal(p.messages.at(-1).type, 'LESSON_READY');
  assert.equal(p.messages.at(-1).session, p.messages.find((message) => message.type === 'CONNECTED').session);
});

test('result is spoken locally and finish is scoped to the same lesson session', async () => {
  const h = harness(),
    p = h.panel(),
    session = await connect(h, p);
  h.content({ type: 'DD_CUE', session, seq: 1, text: 'Hello' });
  p.send({ type: 'RESULT', session, cue: { seq: 1, translated: 'Привет' } });
  await turn();
  assert.equal(h.spoken.length, 1);
  assert.equal(h.spoken[0].options.rate, 1.25);
  h.spoken[0].options.onEvent({ type: 'end' });
  assert.equal(h.sent.at(-1).type, 'DD_FINISH');
  assert.equal(h.sent.at(-1).session, session);
});

test('stop while voice lookup is pending cannot start late speech', async () => {
  const h = harness(),
    p = h.panel(),
    session = await connect(h, p);
  let resolve;
  h.voices(() => new Promise((r) => (resolve = r)));
  p.send({ type: 'RESULT', session, cue: { seq: 1, translated: 'Old' } });
  await turn();
  p.send({ type: 'STOP' });
  resolve([{ voiceName: 'Local', lang: 'ru-RU' }]);
  await turn();
  assert.equal(h.spoken.length, 0);
});

test('seek/reset during voice lookup invalidates pending speech', async () => {
  const h = harness(),
    p = h.panel(),
    session = await connect(h, p);
  let resolve;
  h.voices(() => new Promise((r) => (resolve = r)));
  p.send({ type: 'RESULT', session, cue: { seq: 1, translated: 'Old' } });
  await turn();
  h.content({ type: 'DD_RESET', session });
  resolve([{ voiceName: 'Local', lang: 'ru-RU' }]);
  await turn();
  assert.equal(h.spoken.length, 0);
});

test('stop during script injection cannot later connect or start a lesson', async () => {
  const h = harness(),
    p = h.panel();
  let resolve;
  h.execute(() => new Promise((r) => (resolve = r)));
  p.send({ type: 'CONNECT', mode: 'text' });
  await turn();
  p.send({ type: 'STOP' });
  resolve();
  await turn();
  assert.equal(
    p.messages.some((m) => m.type === 'CONNECTED'),
    false,
  );
  assert.equal(
    h.sent.some((m) => m.type === 'DD_START'),
    false,
  );
});

test('late result from a previous connection is ignored even when sequence numbers match', async () => {
  const h = harness(),
    p = h.panel(),
    old = await connect(h, p);
  p.send({ type: 'STOP' });
  await turn();
  p.send({ requestId: 2, type: 'CONNECT', mode: 'voice', voiceName: 'Local' });
  await turn();
  p.send({ requestId: 2, type: 'RESULT', session: old, cue: { seq: 1, translated: 'Old' } });
  await turn();
  assert.equal(h.spoken.length, 0);
});

test('closed panel stops its speech and releases only its lesson session', async () => {
  const h = harness(),
    p = h.panel(),
    session = await connect(h, p);
  p.send({ type: 'RESULT', session, cue: { seq: 1, translated: 'Привет' } });
  await turn();
  p.disconnect();
  await turn();
  assert.equal(h.stops, 1);
  assert.equal(h.sent.at(-1).type, 'DD_STOP');
  assert.equal(h.sent.at(-1).session, session);
});

test('voice preview needs no page access and refuses remote voices', async () => {
  const h = harness(),
    p = h.panel();
  h.query(() => {
    assert.fail('preview must not read tabs');
  });
  p.send({ type: 'TEST_VOICE', voiceName: 'Local' });
  await turn();
  assert.equal(h.spoken.length, 1);
  assert.equal(h.sent.length, 0);
  p.send({ type: 'STOP' });
  await turn();
  h.voices(async () => [{ voiceName: 'Cloud', lang: 'ru', remote: true }]);
  p.send({ requestId: 2, type: 'TEST_VOICE', voiceName: 'Cloud' });
  await turn();
  assert.equal(h.spoken.length, 1);
  assert.equal(p.messages.at(-1).type, 'ERROR');
});

test('heartbeat failure reports a disconnected lesson and releases playback', async () => {
  const h = harness(),
    p = h.panel(),
    session = await connect(h, p);
  h.chrome.tabs.sendMessage = async () => {
    throw new Error('No receiver');
  };
  p.send({ type: 'PING' });
  await turn();
  assert.equal(p.messages.at(-1).type, 'LESSON_DISCONNECTED');
  assert.equal(p.messages.at(-1).session, session);
});

test('new captions cancel current speech and stale content sessions cannot reset it', async () => {
  const h = harness(),
    p = h.panel(),
    session = await connect(h, p);
  p.send({ type: 'RESULT', session, cue: { seq: 1, translated: 'Привет' } });
  await turn();
  h.content({ type: 'DD_RESET', session: 'old' });
  assert.equal(h.stops, 0);
  h.content({ type: 'DD_CUE', session, seq: 2, text: 'Next' });
  assert.equal(h.stops, 1);
});

test('repeat cancels old speech before acquiring a new playback pause', async () => {
  const h = harness(),
    p = h.panel(),
    session = await connect(h, p);
  p.send({ type: 'RESULT', session, cue: { seq: 1, translated: 'Привет' } });
  await turn();
  p.send({ type: 'RESULT', session, replay: true, cue: { seq: 1, translated: 'Привет' } });
  await turn();
  assert.equal(h.stops, 1);
  assert.equal(h.spoken.length, 2);
  assert.ok(h.sent.some((m) => m.type === 'DD_REPLAY' && m.session === session));
  h.spoken[0].options.onEvent({ type: 'end' });
  assert.equal(h.sent.filter((m) => m.type === 'DD_FINISH').length, 0);
  h.spoken[1].options.onEvent({ type: 'end' });
  assert.equal(h.sent.at(-1).type, 'DD_FINISH');
});

test('a rejected stale repeat never starts speech', async () => {
  const h = harness(),
    p = h.panel(),
    session = await connect(h, p);
  h.chrome.tabs.sendMessage = async (id, msg) => {
    h.sent.push({ id, ...msg });
    return { ok: true, accepted: false };
  };
  p.send({ type: 'RESULT', session, replay: true, cue: { seq: 1, translated: 'Old' } });
  await turn();
  assert.equal(h.spoken.length, 0);
  assert.equal(h.sent.at(-1).type, 'DD_REPLAY');
});

test('appearance updates stay scoped to the connected lesson and normalize invalid values', async () => {
  const h = harness(),
    p = h.panel(),
    session = await connect(h, p);
  p.send({ type: 'SETTINGS', settings: { size: 'huge', background: 'soft', original: false } });
  await turn();
  assert.equal(h.sent.at(-1).session, session);
  assert.equal(h.sent.at(-1).settings.size, 18);
  assert.equal(h.sent.at(-1).settings.transparency, 25);
  assert.equal(h.sent.at(-1).settings.original, false);
});

test('switching tabs or navigating during language download prevents script injection', async () => {
  for (const [id, url] of [
    [8, 'https://www.youtube.com/watch?v=aaaaaaaaaaa'],
    [7, 'https://www.youtube.com/watch?v=bbbbbbbbbbb'],
  ]) {
    const h = harness(),
      p = h.panel();
    let injected = false;
    h.execute(async () => {
      injected = true;
    });
    h.query(async () => [{ id, url }]);
    p.send({
      type: 'CONNECT',
      mode: 'text',
      expectedTabId: 7,
      expectedUrl: 'https://www.youtube.com/watch?v=aaaaaaaaaaa',
    });
    await turn();
    assert.equal(injected, false);
    assert.equal(p.messages.at(-1).type, 'ERROR');
  }
});

test('a rejected page handshake never advertises a ready lesson', async () => {
  const h = harness(),
    p = h.panel();
  h.chrome.tabs.sendMessage = async () => ({ ok: false });
  p.send({ type: 'CONNECT', mode: 'text' });
  await turn();
  assert.equal(
    p.messages.some((message) => message.type === 'LESSON_READY'),
    false,
  );
  assert.equal(p.messages.at(-1).type, 'ERROR');
});

test('restrict local preferences before injection and bind messages to the injected document', async () => {
  const h = harness(),
    p = h.panel(),
    order = [],
    targets = [];
  h.chrome.storage.local.setAccessLevel = async (options) => order.push(options.accessLevel);
  h.execute(async () => {
    order.push('inject');
    return [{ frameId: 0, documentId: 'main' }];
  });
  const send = h.chrome.tabs.sendMessage;
  h.chrome.tabs.sendMessage = (id, msg, options) => {
    targets.push(options.documentId);
    return send(id, msg);
  };
  const session = await connect(h, p);
  assert.deepEqual(order, ['TRUSTED_CONTEXTS', 'inject']);
  assert.equal(p.messages.at(-1).documentId, 'main');
  h.content({ type: 'DD_CUE', session, seq: 1, text: 'Other document' }, 'other');
  assert.equal(p.messages.at(-1).type, 'LESSON_READY');
  p.send({ type: 'PING' });
  await turn();
  p.send({ type: 'STOP' });
  await turn();
  assert.deepEqual(targets, ['main', 'main', 'main']);
});

test('invalid or duplicate prepared tracks do not reach a translator', async () => {
  for (const invalid of [true, false]) {
    const h = harness(),
      p = h.panel();
    p.send({ type: 'CONNECT', mode: 'text-synchronized' });
    await turn();
    const session = p.messages.find((m) => m.type === 'CONNECTED').session;
    const msg = {
      type: 'DD_TRACK',
      session,
      cues: [{ start: 0, end: invalid ? -1 : 1, text: 'Test' }],
      duration: 10,
    };
    h.content(msg);
    h.content(msg);
    assert.equal(p.messages.filter((m) => m.type === 'TRACK').length, invalid ? 0 : 1);
    if (invalid) assert.equal(p.messages.at(-1).type, 'ERROR');
  }
});

test('prepared subtitles are confirmed for the active session and never reach the voice', async () => {
  const h = harness(),
    p = h.panel();
  p.send({ type: 'CONNECT', mode: 'text-synchronized' });
  await turn();
  const session = p.messages.find((m) => m.type === 'CONNECTED').session;
  assert.equal(h.sent.at(-1).synchronized, true);
  p.send({ type: 'PREPARED', session, translations: ['Привет'] });
  await turn();
  assert.equal(p.messages.at(-1).type, 'PREPARED');
  h.content({ type: 'DD_CUE', session, seq: 1, text: 'Hello', translated: 'Привет', start: 2 });
  assert.equal(p.messages.at(-1).translated, 'Привет');
  p.send({ type: 'RESULT', session, cue: { seq: 1, translated: 'Привет' } });
  await turn();
  assert.equal(h.spoken.length, 0);
});

test('pages that cannot hold a supported video are refused before any script runs', async () => {
  for (const url of [
    'https://www.udemy.com/course/a/',
    'https://www.youtube.com/',
    'http://example.org/lesson',
    'chrome://settings/',
  ]) {
    const h = harness(),
      p = h.panel();
    let injected = false;
    h.execute(async () => {
      injected = true;
    });
    h.query(async () => [{ id: 7, url }]);
    p.send({ type: 'CONNECT', mode: 'text' });
    await turn();
    assert.equal(injected, false);
    assert.match(p.messages.at(-1).message, /YouTube/);
  }
});

test('Piper phrases are played by the panel and resume the video only for the current phrase', async () => {
  const h = harness(),
    p = h.panel();
  p.send({ type: 'CONNECT', mode: 'voice', voiceName: 'dubdojo:piper-denis', rate: 0.9 });
  await turn();
  const session = p.messages.find((m) => m.type === 'CONNECTED').session;
  h.content({ type: 'DD_CUE', session, seq: 1, text: 'Hello' });
  p.send({ type: 'RESULT', session, cue: { seq: 1, translated: 'Привет' } });
  await turn();
  await turn();
  const speak = p.messages.at(-1);
  assert.equal(speak.type, 'SPEAK');
  assert.equal(speak.text, 'Привет');
  assert.equal(speak.rate, 0.9);
  assert.equal(h.spoken.length, 0);
  p.send({ type: 'SPEAKING', id: 'old' });
  p.send({ type: 'SPOKEN', id: 'old' });
  await turn();
  assert.ok(!h.sent.some((m) => m.type === 'DD_SPEAKING'));
  p.send({ type: 'SPEAKING', id: speak.id });
  await turn();
  assert.equal(h.sent.at(-1).type, 'DD_SPEAKING');
  assert.equal(
    h.sent.some((m) => m.type === 'DD_FINISH'),
    false,
  );
  p.send({ type: 'SPOKEN', id: speak.id });
  await turn();
  assert.equal(h.sent.at(-1).type, 'DD_FINISH');
  h.content({ type: 'DD_CUE', session, seq: 2, text: 'Next' });
  p.send({ type: 'RESULT', session, cue: { seq: 2, translated: 'Дальше' } });
  await turn();
  await turn();
  h.content({ type: 'DD_RESET', session });
  assert.ok(p.messages.some((m) => m.type === 'SPEECH_STOP'));
});
test('a Ukrainian Piper voice cannot be used for Russian', async () => {
  const h = harness(),
    p = h.panel();
  p.send({ type: 'CONNECT', mode: 'voice', voiceName: 'dubdojo:piper-lada', targetLanguage: 'ru' });
  await turn();
  assert.equal(p.messages.at(-1).type, 'ERROR');
});

test('a rejected voice lookup after a seek cannot stop the current lesson', async () => {
  const h = harness();
  const p = h.panel();
  const session = await connect(h, p);
  let fail;
  h.voices(
    () =>
      new Promise((_, reject) => {
        fail = reject;
      }),
  );
  p.send({ type: 'RESULT', session, cue: { seq: 1, translated: 'Old' } });
  await turn();
  h.content({ type: 'DD_RESET', session });
  fail(new Error('Previous voice lookup failed'));
  await turn();
  assert.equal(
    h.sent.some((message) => message.type === 'DD_STOP'),
    false,
  );
  assert.equal(
    p.messages.some((message) => message.type === 'ERROR'),
    false,
  );
  h.voices(async () => [{ voiceName: 'Local', lang: 'ru-RU' }]);
  p.send({ type: 'RESULT', session, cue: { seq: 2, translated: 'Current' } });
  await turn();
  assert.equal(h.spoken[0].text, 'Current');
});
