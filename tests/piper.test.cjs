const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../core.js');
require('../voice-models.js');
require('../piper.js');
const { Piper, spokenText } = globalThis.DubDojoPiper;
const denis = 'dubdojo:piper-denis',
  lada = 'dubdojo:piper-lada';
const turns = async (count = 8) => {
  for (let i = 0; i < count; i++) await new Promise((resolve) => setImmediate(resolve));
};
function harness({ saved = true } = {}) {
  const asked = [],
    sources = [],
    stored = [];
  let workers = 0,
    ended = 0;
  globalThis.caches = {
    open: async () => ({
      match: async () => (saved ? new Response('model') : undefined),
      put: async (url) => {
        stored.push(url);
        saved = true;
      },
    }),
  };
  globalThis.Worker = class {
    constructor() {
      workers++;
      harness.worker = this;
    }
    postMessage(message) {
      asked.push(message);
    }
    terminate() {
      ended++;
    }
  };
  globalThis.AudioContext = class {
    resume() {
      return Promise.resolve();
    }
    close() {
      return Promise.resolve();
    }
    createBuffer(_, length) {
      return { length, copyToChannel() {} };
    }
    createBufferSource() {
      const source = {
        connect() {},
        disconnect() {},
        start() {
          this.started = true;
        },
        stop() {
          this.stopped = true;
        },
      };
      sources.push(source);
      return source;
    }
  };
  const reply = (message, data = { samples: new Float32Array(3), sampleRate: 22050 }) =>
    harness.worker.onmessage({ data: { id: message.id, ...data } });
  return {
    piper: new Piper(),
    asked,
    sources,
    stored,
    reply,
    get workers() {
      return workers;
    },
    get ended() {
      return ended;
    },
  };
}
test('the next phrase is voiced once while the current one plays', async () => {
  const h = harness();
  const first = h.piper.speak('Запустите npm run build', denis, 0.9);
  await turns();
  assert.equal(h.asked[0].type, 'load');
  assert.equal(h.asked[0].lang, 'ru');
  h.reply(h.asked[0], {});
  await turns();
  assert.equal(h.asked[1].text, 'Запустите эн пи эм ран билд');
  assert.equal(h.asked[1].rate, 0.9);
  h.reply(h.asked[1]);
  await turns();
  assert.equal(h.sources[0].started, true);
  void h.piper.prepare('Дальше', denis, 0.9);
  await turns();
  h.reply(h.asked[2]);
  h.sources[0].onended();
  assert.equal(await first, true);
  const second = h.piper.speak('Дальше', denis, 0.9);
  await turns();
  assert.equal(h.asked.length, 3);
  assert.equal(h.sources[1].started, true);
  h.sources[1].onended();
  assert.equal(await second, true);
  assert.equal(spokenText('npm', 'uk'), 'npm');
});
test('a stopped or replaced phrase never plays and never reports completion', async () => {
  const h = harness();
  const first = h.piper.speak('Один', denis, 1);
  await turns();
  h.reply(h.asked[0], {});
  await turns();
  const second = h.piper.speak('Два', denis, 1);
  await turns();
  h.reply(h.asked[1]);
  assert.equal(await first, false);
  assert.equal(h.sources.length, 0);
  h.reply(h.asked[2]);
  await turns();
  h.piper.stop();
  assert.equal(await second, false);
  assert.equal(h.sources[0].stopped, true);
});
test('changing the language loads its own voice, and a failed phrase can be retried', async () => {
  const h = harness();
  const first = h.piper.prepare('Один', denis, 1);
  await turns();
  h.reply(h.asked[0], {});
  await turns();
  h.reply(h.asked[1], { error: 'boom' });
  await assert.rejects(first, /не смог создать аудио/);
  void h.piper.prepare('Один', denis, 1);
  await turns();
  assert.equal(h.asked.length, 3);
  void h.piper.prepare('Добре', lada, 1);
  await turns();
  assert.equal(h.asked[3].type, 'load');
  assert.equal(h.asked[3].lang, 'uk');
  assert.equal(h.workers, 2);
  assert.equal(h.ended, 1);
});
test('a voice that was not downloaded is reported and can be loaded later', async () => {
  const { piper } = harness({ saved: false });
  await assert.rejects(piper.load(denis), /не скачан/);
  assert.equal(await piper.downloaded(denis), false);
  const { asked } = harness();
  void piper.load(denis);
  await turns();
  assert.equal(asked[0].type, 'load');
});
test('a damaged, oversized or failed download is never stored', async () => {
  const body = (size) => new Response(new Uint8Array(size));
  for (const [fetched, error] of [
    [async () => body(10), /с ошибкой/],
    [async () => body(63221984), /с ошибкой/],
    [async () => body(63221985), /с ошибкой/],
    [async () => new Response('', { status: 500 }), /Не удалось скачать/],
    [
      async () => {
        throw new TypeError('offline');
      },
      /Не удалось скачать/,
    ],
  ]) {
    const h = harness({ saved: false });
    globalThis.fetch = fetched;
    await assert.rejects(h.piper.download(denis), error);
    assert.equal(h.stored.length, 0);
  }
});
test('a verified voice comes from the pinned revision without credentials', async () => {
  const h = harness({ saved: false });
  let request;
  // Accept the test file in place of the real model.
  const real = crypto.subtle.digest;
  crypto.subtle.digest = async () =>
    Uint8Array.from(Buffer.from('879bc365cb14d1380e3f5ed6044162ccf54c99f6161871569b7f830aec3ce841', 'hex'))
      .buffer;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(new Uint8Array(63221984));
  };
  try {
    const parts = [];
    await h.piper.download(denis, { onProgress: (part) => parts.push(part) });
    assert.equal(parts.at(-1), 1);
  } finally {
    crypto.subtle.digest = real;
  }
  assert.match(request.url, /^https:\/\/huggingface\.co\/rhasspy\/piper-voices\/resolve\/[0-9a-f]{40}\/ru\//);
  assert.equal(request.options.credentials, 'omit');
  assert.equal(h.stored.length, 1);
});

test('late cache reads cannot replace a new voice or revive a closed worker', async () => {
  for (const action of ['switch', 'close']) {
    const h = harness();
    let finish;
    caches.open = async () => ({
      match: async (url) => ({
        arrayBuffer: () =>
          url.includes('denis')
            ? new Promise((resolve) => {
                finish = resolve;
              })
            : Promise.resolve(new ArrayBuffer(1)),
      }),
    });
    const old = h.piper.load(denis);
    await turns();
    if (action === 'switch') {
      const current = h.piper.load(lada);
      await turns();
      h.reply(h.asked[0], {});
      await current;
    } else h.piper.close();
    finish(new ArrayBuffer(1));
    await assert.rejects(old, { name: 'AbortError' });
    assert.deepEqual(
      h.asked.map((m) => m.lang),
      action === 'switch' ? ['uk'] : [],
    );
    assert.equal(h.workers, action === 'switch' ? 1 : 0);
  }
});

test('a stalled worker receives one job and keeps at most two pending phrases until stop', async () => {
  const h = harness();
  const load = h.piper.load(denis);
  await turns();
  h.reply(h.asked[0], {});
  await load;
  const jobs = [];
  for (let i = 0; i < 100; i++) {
    jobs.push(h.piper.speak(String(i), denis, 1));
    await turns(1);
    assert.ok(h.piper.queue.length <= 2);
    assert.ok(h.piper.clips.size <= 16);
  }
  assert.equal(h.asked.length, 2);
  h.reply(h.asked[1]);
  await turns();
  assert.equal(h.asked[2].text, '98');
  h.piper.stop();
  assert.ok((await Promise.all(jobs)).every((result) => result === false));
  assert.equal(h.ended, 1);
  assert.equal(h.piper.active, null);
  assert.equal(h.piper.queue.length, 0);
  assert.equal(h.piper.clips.size, 0);
});

test('a stale worker error cannot tear down a new voice', async () => {
  const h = harness();
  const old = h.piper.load(denis);
  await turns();
  const stale = harness.worker;
  h.piper.stop();
  await assert.rejects(old, { name: 'AbortError' });
  const current = h.piper.load(lada);
  await turns();
  stale.onerror();
  h.reply(h.asked[1], {});
  await current;
  assert.equal(h.piper.loaded, lada);
  assert.equal(h.ended, 1);
});

test('simulated 15 hours at one phrase per five seconds keeps a bounded clip cache', async () => {
  const h = harness();
  const load = h.piper.load(denis);
  await turns();
  h.reply(h.asked[0], {});
  await load;
  const total = (15 * 60 * 60) / 5;
  let voiced = 0;
  harness.worker.postMessage = (message) => {
    voiced++;
    queueMicrotask(() => h.reply(message));
  };
  for (let i = 0; i < total; i++) {
    const speech = h.piper.speak(String(i), denis, 1);
    for (let j = i + 1; j < Math.min(i + 9, total); j++) await h.piper.prepare(String(j), denis, 1);
    await turns(1);
    h.sources.pop().onended();
    assert.equal(await speech, true);
    assert.ok(h.piper.clips.size <= 16);
    assert.equal(h.piper.queue.length, 0);
    assert.equal(h.piper.active, null);
  }
  assert.equal(voiced, total);
  h.piper.close();
  assert.equal(h.piper.clips.size, 0);
});

test('a broken response stream is reported as a download failure and releases its reader', async () => {
  const h = harness({ saved: false });
  const body = new ReadableStream({
    pull(controller) {
      controller.error(new Error('connection reset'));
    },
  });
  globalThis.fetch = async () => new Response(body);
  await assert.rejects(h.piper.download(denis), /Не удалось скачать/);
  assert.equal(body.locked, false);
  assert.equal(h.stored.length, 0);
});

test('cancelling a stalled voice request preserves the caller cancellation reason', async () => {
  const h = harness({ saved: false });
  const controller = new AbortController();
  globalThis.fetch = (_, { signal }) =>
    new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
  const pending = h.piper.download(denis, { signal: controller.signal });
  controller.abort(new DOMException('Panel closed', 'AbortError'));
  await assert.rejects(pending, (error) => error === controller.signal.reason);
  assert.equal(h.stored.length, 0);
});

test('a voice download with no network progress times out and can be retried', async (t) => {
  const h = harness({ saved: false });
  let expire;
  t.mock.method(globalThis, 'setTimeout', (callback, delay) => {
    assert.equal(delay, 60000);
    expire = callback;
  });
  globalThis.fetch = (_, { signal }) =>
    new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
  const pending = h.piper.download(denis);
  expire();
  await assert.rejects(pending, /Не удалось скачать/);
  globalThis.fetch = async () => new Response('short');
  await assert.rejects(h.piper.download(denis), /с ошибкой/);
  assert.equal(h.stored.length, 0);
});

test('after a seek the loaded voice stays ready and waiting phrases are dropped', async () => {
  const h = harness();
  const first = h.piper.speak('Один', denis, 1);
  await turns();
  h.reply(h.asked[0], {});
  await turns();
  const waiting = h.piper.prepare('Два', denis, 1).catch((error) => error.name);
  await turns();
  h.piper.silence();
  assert.equal(await waiting, 'AbortError');
  h.reply(h.asked[1]);
  assert.equal(await first, false);
  let started = 0;
  const next = h.piper.speak('Три', denis, 1, () => started++);
  await turns();
  assert.equal(h.workers, 1);
  assert.equal(h.asked.filter(({ type }) => type === 'load').length, 1);
  assert.equal(started, 0);
  h.reply(h.asked.at(-1));
  await turns();
  assert.equal(started, 1);
  h.sources.at(-1).onended();
  assert.equal(await next, true);
});
