const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  allowed,
  normalize,
  parseWebVtt,
  Cache,
  Latest,
  PlaybackLease,
  RollingCaptions,
} = require('../core.js');
const turn = () => new Promise((resolve) => setImmediate(resolve));
test('captions are normalized and bounded without interpreting HTML', () => {
  assert.equal(normalize('  <script>x</script>\n hello  '), '<script>x</script> hello');
  assert.equal(normalize('x'.repeat(4000)).length, 2000);
});

test('WebVTT preserves fractional lesson times and ignores non-cue blocks', () => {
  const vtt = [
    '\uFEFFWEBVTT example',
    'NOTE sample\n00:00.000 --> 00:01.000\nIgnore',
    'STYLE\n::cue { color: red; }',
    '00:00.520 --> 00:08.720\n<v Instructor>First line\nwith &lt;code&gt;.',
    'cue-2\n00:08.720 --> 00:13.680 align:start\nSecond line.',
    '00:75.000 --> 00:76.000\nInvalid',
    '01:00:00.001 --> 01:00:02.100\nLong lesson.',
  ]
    .join('\n\n')
    .replace(/\n/g, '\r\n');
  assert.deepEqual(parseWebVtt(vtt), [
    { start: 0.52, end: 8.72, text: 'First line with <code>.' },
    { start: 8.72, end: 13.68, text: 'Second line.' },
    { start: 3600.001, end: 3602.1, text: 'Long lesson.' },
  ]);
  assert.deepEqual(parseWebVtt('<html>'), []);
});

test('WebVTT retains literal opening brackets in malformed caption text', () => {
  const malformed = '<'.repeat(10_000);
  const cues = parseWebVtt('WEBVTT\n\n00:00.000 --> 00:01.000\n' + malformed);
  assert.equal(cues[0].text, '<'.repeat(2000));
});

test('LRU cache is bounded and refreshes recently used entries', () => {
  const cache = new Cache(2);
  cache.set('a', 'A');
  cache.set('b', 'B');
  cache.get('a');
  cache.set('c', 'C');
  assert.equal(cache.get('b'), undefined);
  assert.equal(cache.get('a'), 'A');
  assert.equal(cache.items.size, 2);
});

test('a late translation never replaces a newer cue and intermediate cues are skipped', async () => {
  let finish;
  const delivered = [],
    calls = [];
  const pipe = new Latest(
    (text) => {
      calls.push(text);
      if (text === 'old') return new Promise((resolve) => (finish = resolve));
      return Promise.resolve('ru:' + text);
    },
    (cue) => delivered.push(cue.translated),
    assert.fail,
  );
  pipe.push({ text: 'old', seq: 1 });
  pipe.push({ text: 'middle', seq: 2 });
  pipe.push({ text: 'new', seq: 3 });
  finish('stale');
  await turn();
  assert.deepEqual(calls, ['old', 'new']);
  assert.deepEqual(delivered, ['ru:new']);
});

test('seek or stop invalidates in-flight translation', async () => {
  let finish;
  const result = [];
  const pipe = new Latest(
    () => new Promise((resolve) => (finish = resolve)),
    (cue) => result.push(cue),
    assert.fail,
  );
  pipe.push({ text: 'hello', seq: 1 });
  pipe.clear();
  finish('привет');
  await turn();
  assert.equal(result.length, 0);
});

test('repeated captions use cached translation', async () => {
  let calls = 0;
  const pipe = new Latest(
    async () => {
      calls++;
      return 'перевод';
    },
    () => {},
    assert.fail,
  );
  pipe.push({ text: 'hello' });
  await turn();
  pipe.push({ text: 'hello' });
  await turn();
  assert.equal(calls, 1);
});

test('translation errors are surfaced for the current cue only', async () => {
  const errors = [];
  const pipe = new Latest(
    async () => {
      throw new Error('unavailable');
    },
    assert.fail,
    (error) => errors.push(error.message),
  );
  pipe.push({ text: 'hello' });
  await turn();
  assert.deepEqual(errors, ['unavailable']);
});
function video(paused = false) {
  return {
    paused,
    ended: false,
    currentTime: 10,
    plays: 0,
    pauses: 0,
    pause() {
      this.paused = true;
      this.pauses++;
    },
    play() {
      this.paused = false;
      this.plays++;
      return Promise.resolve();
    },
  };
}

test('voice mode pauses playing video and resumes only its own pause', () => {
  const v = video(),
    lease = new PlaybackLease(v);
  assert.equal(lease.pause(), true);
  assert.equal(v.pauses, 1);
  assert.equal(lease.release(), true);
  assert.equal(v.plays, 1);
  assert.equal(lease.release(), false);
});

test('an already paused lesson never gets auto-played', () => {
  const v = video(true),
    lease = new PlaybackLease(v);
  assert.equal(lease.pause(), false);
  assert.equal(lease.release(), false);
  assert.equal(v.plays, 0);
});

test('seeking and explicit cancellation cannot resume the old video position', () => {
  const v = video(),
    lease = new PlaybackLease(v);
  lease.pause();
  v.currentTime = 45;
  assert.equal(lease.release(), false);
  v.paused = false;
  lease.pause();
  assert.equal(lease.release(false), false);
  assert.equal(v.plays, 0);
});

test('voice mode restores only its own audio mute', () => {
  const { AudioLease } = require('../core.js');
  const playing = { muted: false },
    audio = new AudioLease(playing);
  audio.mute();
  assert.equal(playing.muted, true);
  assert.equal(audio.release(), true);
  assert.equal(playing.muted, false);
  const silent = { muted: true },
    untouched = new AudioLease(silent);
  untouched.mute();
  assert.equal(untouched.release(), false);
  assert.equal(silent.muted, true);
});

test('manual audio override is preserved when the extension stops', () => {
  const { AudioLease } = require('../core.js');
  const video = { muted: false },
    audio = new AudioLease(video);
  audio.mute();
  video.muted = false;
  audio.changed();
  video.muted = true;
  assert.equal(audio.release(), false);
  assert.equal(video.muted, true);
});

test('speech speed is bounded and invalid preferences fall back to normal', () => {
  const { speechRate } = require('../core.js');
  assert.equal(speechRate('1.25'), 1.25);
  assert.equal(speechRate(99), 1.5);
  assert.equal(speechRate(-3), 0.75);
  assert.equal(speechRate(undefined), 1);
  assert.equal(speechRate('oops'), 1);
});

test('caption settings accept only supported styles and tolerate missing storage data', () => {
  const { captionSettings } = require('../core.js');
  const defaults = {
    size: 18,
    font: 'plex',
    color: 0,
    transparency: 0,
    original: true,
    overlay: true,
    position: null,
  };
  assert.deepEqual(captionSettings(null), defaults);
  assert.deepEqual(
    captionSettings({
      size: 'huge',
      font: 'url(evil)',
      color: '#ffff00',
      background: 'url(evil)',
      original: 0,
      position: { x: Infinity, y: 0 },
    }),
    defaults,
  );
  assert.deepEqual(
    captionSettings({
      size: 'large',
      background: 'soft',
      original: false,
      overlay: false,
      position: { x: -1, y: 2 },
    }),
    { ...defaults, size: 24, transparency: 25, original: false, overlay: false, position: { x: 0, y: 1 } },
  );
  assert.deepEqual(captionSettings({ size: 53, font: 'serif', color: 3, transparency: -2 }), {
    ...defaults,
    size: 40,
    font: 'serif',
    color: 3,
  });
});

test('a cancelled translator cannot block or drain the next lesson queue', async () => {
  const pending = new Map(),
    delivered = [];
  const pipe = new Latest(
    (text) => new Promise((resolve) => pending.set(text, resolve)),
    (cue) => delivered.push(cue.translated),
    assert.fail,
  );
  pipe.push({ text: 'old' });
  pipe.clear(true);
  pipe.push({ text: 'new' });
  assert.ok(pending.has('new'));
  pipe.push({ text: 'latest' });
  pending.get('old')('stale');
  await turn();
  assert.equal(pending.has('latest'), false);
  pending.get('new')('superseded');
  await turn();
  pending.get('latest')('current');
  await turn();
  assert.deepEqual(delivered, ['current']);
});

test('YouTube and Udemy need a video page, other sites need HTTPS', () => {
  assert.equal(allowed('https://www.youtube.com/watch?v=abcdefghijk&list=PL1&t=5'), true);
  assert.equal(allowed('https://www.udemy.com/course/a/learn/lecture/12#notes'), true);
  assert.equal(allowed('https://example.org/lesson'), true);
  for (const url of [
    'https://www.udemy.com/course/a',
    'http://www.udemy.com/course/a/learn/lecture/12',
    'http://example.org/lesson',
    'https://u:p@example.org/lesson',
    'https://www.youtube.com/',
    'https://www.youtube.com/watch?v=x',
    'http://www.youtube.com/watch?v=abcdefghijk',
    'https://u:p@www.youtube.com/watch?v=abcdefghijk',
    'not a url',
  ])
    assert.equal(allowed(url), false);
});

// Reproduces YouTube's two-line window. The first line disappears when the second is full.
function automatic(words, width = 6) {
  const states = [];
  let lines = [[]];
  for (const word of words) {
    if (lines.at(-1).length === width) lines = [lines.at(-1), []];
    lines.at(-1).push(word);
    states.push(lines.flat().join(' '));
  }
  return states;
}
test('automatic captions release every spoken word exactly once', () => {
  const words =
    'today we are going to set up our first project and then open the editor to check that the application works. after that we deploy it to the cloud and look at the logs, which is the part that most people skip'.split(
      ' ',
    );
  const captions = new RollingCaptions(),
    phrases = [];
  let time = 0;
  for (const text of automatic(words)) {
    captions.push(text, time);
    captions.push(text, time);
    const phrase = captions.take(time);
    if (phrase) phrases.push(phrase);
    time += 0.3;
  }
  const rest = captions.take(time + 2);
  if (rest) phrases.push(rest);
  assert.equal(phrases.join(' '), words.join(' '));
  assert.ok(phrases.length <= 5, phrases.join(' | '));
  assert.ok(phrases.some((phrase) => phrase.endsWith('works.')));
});
test('automatic captions ignore sound labels, corrections and text left over after a seek', () => {
  const captions = new RollingCaptions();
  captions.push('[Music]', 0);
  assert.equal(captions.take(5), '');
  captions.push('we open the edit', 5);
  captions.push('we open the editor now', 5.2);
  assert.equal(captions.take(7), 'we open the editor now');
  captions.clear('we open the editor now');
  captions.push('we open the editor now', 60);
  assert.equal(captions.take(65), '');
  captions.push('a new place in the video', 65);
  assert.equal(captions.take(65.5), '');
  assert.equal(captions.take(66.1), 'a new place in the video');
});
